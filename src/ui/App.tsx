import { useEffect, useMemo, useRef, useState } from 'react';
import { catalog } from '../data/catalog';
import { DEFAULT_PRESET, presets } from '../data/presets';
import { evaluateLink, modulePortMap, NO_EQUIPMENT, resolveLink, suggestFixes, UnknownComponentError, walkSteps, type LinkConfig } from '../engine';
import styles from './App.module.css';
import { Canvas, type Focus } from './Canvas';
import { Builder, pickerForBox, presetFor } from './Builder';
import { linkFibre, setFibre, type PickerTarget } from './choices';
import { StepControls, VerdictStrip } from './Controls';
import { partsColumns } from './describe';
import { linkFileName } from './fileName';
import { pdfContent } from './pdfContent';
import { Footer } from './Footer';
import { layoutLink } from './layout';
import { Logo } from './Logo';
import { PartsCard } from './Parts';
import { readFibre, readTheme, writeFibre, writeTheme, type Theme } from './prefs';
import { savePicture } from './savePicture';
import { asksForLink, decodeLink, encodeLink } from './urlState';
import { useMediaQuery } from './useMediaQuery';

const STEP_MS = 2200;


/** True while the element is at least partly on screen. */
function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

const defaultConfig = () => (presets.find((p) => p.id === DEFAULT_PRESET) ?? presets[0]).config;

/** The first link with no link in the URL: the default, in the fibre type this browser last used. */
function startConfig(): LinkConfig {
  const base = defaultConfig();
  const fibre = readFibre();
  return fibre && fibre !== linkFibre(base) ? setFibre(catalog, base, fibre) : base;
}

export function App() {
  // Lab (dark) mode unless this browser last chose light mode.
  const [theme, setTheme] = useState<Theme>(readTheme);
  // The link comes from the URL when there is a usable one.
  const [config, setConfig] = useState<LinkConfig>(() => decodeLink(window.location.search, catalog, presets) ?? startConfig());
  const [badLink, setBadLink] = useState(
    () => asksForLink(window.location.search) && !decodeLink(window.location.search, catalog, presets),
  );
  const [hover, setHover] = useState<Focus | null>(null);
  const [pinned, setPinned] = useState<Focus | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  // Phones save the tall drawing they show, or the wide one drawn just for the
  // picture. The PDF always uses the wide drawing, in light colours.
  const [saveMenu, setSaveMenu] = useState(false);
  const [exporting, setExporting] = useState<'wide' | 'pdf' | null>(null);

  const vertical = useMediaQuery('(max-width: 760px)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    writeTheme(theme);
  }, [theme]);

  // Remember the fibre type once the user changes the link. Just opening a
  // shared link does not change what this browser remembers.
  const fibre = linkFibre(config);
  const openedFibre = useRef<string | null>(fibre);
  useEffect(() => {
    if (fibre === openedFibre.current) return;
    openedFibre.current = null;
    writeFibre(fibre);
  }, [fibre]);

  // Keep the URL in step with the link, without adding browser history.
  useEffect(() => {
    const url = window.location.pathname + encodeLink(config, presets) + window.location.hash;
    window.history.replaceState(null, '', url);
  }, [config]);

  const preset = presetFor(presets, config);
  const configKey = JSON.stringify(config);
  const result = useMemo(() => evaluateLink(config, catalog), [config]);
  const steps = useMemo(() => walkSteps(config, catalog, result), [config, result]);
  const fixes = useMemo(() => (result.verdict === 'PASS' ? [] : suggestFixes(config, catalog)), [config, result]);
  const geom = useMemo(() => layoutLink(config, result, catalog, vertical ? 'vertical' : 'horizontal'), [config, result, vertical]);
  const portMap = useMemo(() => modulePortMap(config, catalog), [config]);
  const resolved = useMemo(() => resolveLink(config, catalog), [config]);
  const columns = useMemo(() => partsColumns(resolved), [resolved]);
  const fileName = useMemo(() => linkFileName(resolved), [resolved]);
  const stageRef = useRef<HTMLElement>(null);
  const stepperRef = useRef<HTMLElement>(null);
  const stageOnScreen = useOnScreen(stageRef);
  const stepperOnScreen = useOnScreen(stepperRef);
  // While stepping, keep the controls in reach when the step box scrolls away.
  const floating = (playing || step !== null) && stageOnScreen && !stepperOnScreen;
  const bare = (s: 'left' | 'right') => {
    const e = config[s];
    return e.kind === 'cassette' && e.equipment === NO_EQUIPMENT;
  };
  const endNames = { left: bare('left') ? 'Module A' : 'End A', right: bare('right') ? 'Module B' : 'End B' };
  const mapNames = { left: config.left.kind === 'cassette' ? 'Module A' : 'End A', right: config.right.kind === 'cassette' ? 'Module B' : 'End B' };
  const saveSvg = (svg: SVGSVGElement | null | undefined) => {
    const stage = stageRef.current;
    if (!stage || !svg) return;
    void savePicture(svg, getComputedStyle(stage).backgroundColor, `Polarity Trace · ${window.location.href}`, `${fileName}.png`);
  };
  const save = () => saveSvg(stageRef.current?.querySelector('svg'));
  // The wide drawing for a phone picture or a PDF: drawn off screen, saved, then removed.
  const exportRef = useRef<HTMLDivElement>(null);
  const wideGeom = useMemo(() => (exporting ? layoutLink(config, result, catalog, 'horizontal') : null), [exporting, config, result]);
  useEffect(() => {
    if (!exporting) return;
    const svg = exportRef.current?.querySelector('svg');
    if (exporting === 'wide') {
      saveSvg(svg);
      setExporting(null);
      return;
    }
    if (!svg) return setExporting(null);
    const content = pdfContent({
      title: preset?.label ?? 'Custom link',
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      url: window.location.href,
      result,
      fixes,
      columns,
      portMap,
      endNames,
      mapNames,
    });
    import('./savePdf')
      .then(({ savePdf }) => savePdf(svg, content, `${fileName}.pdf`))
      .catch((e) => console.error('PDF export failed', e))
      .finally(() => setExporting(null));
  }, [exporting]); // eslint-disable-line react-hooks/exhaustive-deps
  const pdfButton = (
    <button type="button" className={styles.toolButton} onClick={() => setExporting('pdf')} disabled={exporting === 'pdf'}>
      <span aria-hidden="true">⤓</span> {exporting === 'pdf' ? 'Making PDF…' : 'Save PDF'}
    </button>
  );
  const saveButton = (
    <div className={styles.saveWrap}>
      <button
        type="button"
        className={styles.toolButton}
        onClick={vertical ? () => setSaveMenu((m) => !m) : save}
        aria-expanded={vertical ? saveMenu : undefined}
      >
        <span aria-hidden="true">⤓</span> {vertical ? 'Save' : 'Save picture'}
      </button>
      {vertical && saveMenu && (
        <div className={styles.saveMenu} role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setSaveMenu(false);
              setExporting('wide');
            }}
          >
            <strong>Wide</strong> for email and slides
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setSaveMenu(false);
              save();
            }}
          >
            <strong>Tall</strong> as on this phone
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setSaveMenu(false);
              setExporting('pdf');
            }}
          >
            <strong>PDF</strong> one page, for printing
          </button>
        </div>
      )}
    </div>
  );

  // Play walks the steps on a timer, then returns to the whole link.
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      const next = step === null ? 0 : step + 1;
      if (next >= steps.length) {
        setPlaying(false);
        setStep(null);
      } else {
        setStep(next);
      }
    }, step === null ? 0 : STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, step, steps.length]);

  const change = (c: LinkConfig) => {
    // A part the catalog does not know is refused, never drawn.
    try {
      evaluateLink(c, catalog);
    } catch (e) {
      if (e instanceof UnknownComponentError) return;
      throw e;
    }
    setConfig(c);
    setBadLink(false);
    setStep(null);
    setPlaying(false);
    setPinned(null);
  };

  const stepControls = {
    steps,
    index: step,
    playing,
    onIndex: (i: number | null) => {
      setPlaying(false);
      setStep(i);
    },
    onPlay: (p: boolean) => {
      if (p && step !== null && step >= steps.length - 1) setStep(null);
      setPlaying(p);
    },
  };

  const focus = hover ?? pinned;
  const focusedChannel =
    focus?.kind === 'channel' ? result.channels.find((c) => c.id === focus.id) : undefined;
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  const stepHop = step === null ? null : steps[step]?.hop ?? null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Logo className={styles.logo} />
          <div>
            <h1 className={styles.title}>Polarity Trace</h1>
            <p className={styles.subtitle}>Follow the light from Tx to Rx</p>
          </div>
        </div>
        <button type="button" className={styles.themeToggle} onClick={() => setTheme(next)} aria-label={`Switch to ${next} mode`}>
          {theme === 'dark' ? 'Light mode' : 'Lab mode'}
        </button>
      </header>

      <main className={styles.main}>
        <Builder catalog={catalog} config={config} onChange={change} presets={presets} activePreset={preset?.id ?? null} picker={picker} onPicker={setPicker} />
        {badLink && (
          <p className={styles.blurb} role="status">
            That shared link uses a part this site does not know, so the default link is shown.
          </p>
        )}
        {preset && <p className={styles.blurb}>{preset.blurb}</p>}

        <div className={styles.viewer}>
          {/* Phones show the parts table in the drawing, with Play and Save on its
              corner; desktops keep the drawing clean and list the parts below. */}
          <section className={`${styles.stage} ${vertical ? styles.stageB : ''}`} aria-label="Link diagram" ref={stageRef}>
            {vertical && (
              <div className={styles.overlay}>
                <button type="button" className={styles.toolButton} onClick={() => stepControls.onPlay(!playing)} aria-label={playing ? 'Pause' : 'Play the light step by step'}>
                  <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span> {playing ? 'Pause' : 'Play'}
                </button>
                {saveButton}
              </div>
            )}
            <div className={styles.scroller}>
              <Canvas
                key={`${configKey}-${geom.orientation}`}
                geom={geom}
                focus={focus}
                onHover={setHover}
                onPin={(f) => setPinned((cur) => (cur && cur.kind === f.kind && cur.id === f.id ? null : f))}
                stepHop={stepHop}
                animate={!reducedMotion}
                onBox={(b) => setPicker(pickerForBox(b.kind, b.side, config))}
                sheet={vertical ? 'show' : 'export'}
              />
            </div>
            <p className={styles.focusLine} aria-live="polite">
              {focusedChannel
                ? `${focusedChannel.label}: ${focusedChannel.message}`
                : focus?.kind === 'channel' && focus.id.startsWith('unlit:')
                  ? geom.fibres.find((f) => f.id === focus.id)?.label
                  : 'Tap a fibre or a port number to follow its path.'}
            </p>
            <div className={styles.toolbar}>
              <ul className={styles.legend} aria-label="Legend">
                <li><span className={`${styles.key} ${styles.keyOk}`} aria-hidden="true" /> Lands on a receiver</li>
                <li><span className={`${styles.key} ${styles.keyBad}`} aria-hidden="true">✕</span> Lands on a transmitter</li>
                <li><span className={`${styles.key} ${styles.keyTx}`} aria-hidden="true" /> Optic Tx position</li>
                <li><span className={styles.keyNum} aria-hidden="true">12</span> Small: MPO position · Bold: module port</li>
              </ul>
              {!vertical && (
                <div className={styles.saveGroup}>
                  {saveButton}
                  {pdfButton}
                </div>
              )}
            </div>
          </section>

          <StepControls ref={stepperRef} {...stepControls} />
        </div>
        {floating && <StepControls {...stepControls} floating />}

        <VerdictStrip
          result={result}
          fixes={fixes}
          onApply={change}
          pinned={pinned?.kind === 'channel' ? pinned.id : null}
          endNames={endNames}
          portMap={portMap}
          mapNames={mapNames}
          onPin={(id) => setPinned((cur) => (cur?.kind === 'channel' && cur.id === id ? null : { kind: 'channel', id }))}
        />
        {!vertical && <PartsCard columns={columns} />}
        {wideGeom && (
          <div ref={exportRef} className={styles.offscreen} aria-hidden="true" data-print={exporting === 'pdf' ? 'light' : undefined}>
            <Canvas
              geom={wideGeom}
              focus={null}
              onHover={() => {}}
              onPin={() => {}}
              stepHop={null}
              animate={false}
              sheet={exporting === 'pdf' ? 'export' : undefined}
            />
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
