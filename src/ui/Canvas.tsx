import { useMemo } from 'react';
import styles from './Canvas.module.css';
import type { BoxGeom, FibreGeom, LinkGeom, SheetGeom, SlotGeom, StationGeom } from './layout';

export type Focus = { kind: 'channel'; id: string } | { kind: 'slot'; id: string };

interface Props {
  geom: LinkGeom;
  focus: Focus | null;
  onHover: (f: Focus | null) => void;
  onPin: (f: Focus) => void;
  /** Hop index the step control has reached, or null for the whole link. */
  stepHop: number | null;
  animate: boolean;
  /** Tapping a drawn component opens its picker. */
  onBox?: (box: BoxGeom) => void;
  /** Show the parts table on the page, or keep it for the saved picture only. */
  sheet?: 'show' | 'export';
}

const PULSE_SECONDS = 3.2;

export function Canvas({ geom, focus, onHover, onPin, stepHop, animate, onBox, sheet = 'show' }: Props) {
  const lit = useMemo(() => {
    if (!focus) return null;
    if (focus.kind === 'channel') return new Set([focus.id]);
    return new Set(geom.fibres.filter((f) => f.slotIds.includes(focus.id)).map((f) => f.channelId));
  }, [focus, geom]);

  const stepping = stepHop !== null && stepHop >= 0;
  const visible = stepping ? geom.fibres.filter((f) => f.direction === 'forward') : geom.fibres;
  const pathOf = (f: FibreGeom) => (stepping ? f.prefixes[Math.min(stepHop!, f.prefixes.length - 1)] : f.d);
  const done = (f: FibreGeom) => !stepping || stepHop! >= f.points.length - 1;
  const current = stepping
    ? new Set(visible.map((f) => f.slotIds[Math.min(stepHop!, f.slotIds.length - 1)]))
    : null;

  const v = geom.orientation === 'vertical';
  return (
    <svg
      className={`${styles.canvas} ${v ? styles.vertical : styles.horizontal}`}
      viewBox={`0 0 ${geom.width} ${sheet === 'show' ? geom.height : geom.sheet.body + 8}`}
      data-full-height={geom.height}
      role="group"
      aria-label="Link diagram. Each fibre is a coloured path from a transmitter to where its light arrives."
      onClick={(e) => {
        if (e.target === e.currentTarget) onHover(null);
      }}
    >
      <defs>
        <filter id="pt-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {geom.boxes.map((b) => (
        <BoxShape key={b.id} box={b} onBox={onBox} />
      ))}


      <g className={lit ? styles.focusing : undefined}>
        {visible.map((f) => {
          const on = !lit || lit.has(f.channelId);
          return (
            <g
              key={f.id}
              className={`${styles.fibre} ${on ? styles.on : styles.off} ${f.direction === 'unlit' ? styles.darkFibre : ''}`}
              tabIndex={0}
              role="button"
              aria-label={`${f.colourName} fibre. ${f.label}`}
              onPointerEnter={() => onHover({ kind: 'channel', id: f.channelId })}
              onPointerLeave={() => onHover(null)}
              onFocus={() => onHover({ kind: 'channel', id: f.channelId })}
              onBlur={() => onHover(null)}
              onClick={(e) => {
                e.stopPropagation();
                onPin({ kind: 'channel', id: f.channelId });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPin({ kind: 'channel', id: f.channelId });
                }
              }}
            >
              <path d={pathOf(f)} className={styles.casing} />
              <path d={pathOf(f)} className={styles.core} style={f.direction === 'unlit' ? undefined : { stroke: f.colour }} />
              <path d={pathOf(f)} className={styles.hit} data-export="skip" />
            </g>
          );
        })}
      </g>

      {/* Connector bodies sit over their fibres, as on a real cord. */}
      <g className={styles.connectors} aria-hidden="true">
        {geom.connectors.map((c, i) => (
          <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} rx={2.5} />
        ))}
      </g>

      {animate && (
        <g className={styles.pulses} aria-hidden="true" data-export="skip">
          {visible.map((f, i) =>
            f.direction !== 'unlit' && (!lit || lit.has(f.channelId)) ? (
              <circle key={`${f.id}:${stepHop ?? 'all'}`} r={4.5} className={styles.pulse} style={{ fill: f.colour }}>
                <animateMotion
                  dur={`${stepping ? 1.4 : PULSE_SECONDS}s`}
                  repeatCount="indefinite"
                  path={pathOf(f)}
                  begin={`-${((i * 0.37) % PULSE_SECONDS).toFixed(2)}s`}
                />
              </circle>
            ) : null,
          )}
        </g>
      )}

      {/* Labels sit above the pulses so moving light never covers text. */}
      {geom.boxes.map((b) => (
        <BoxLabel key={b.id} box={b} vertical={v} onBox={onBox} />
      ))}

      {geom.stations.map((s) => (
        <Station key={s.key} station={s} vertical={v} current={current} onHover={onHover} onPin={onPin} />
      ))}

      <Sheet sheet={geom.sheet} hidden={sheet === 'export'} />

      <g aria-hidden="true">
        {visible.map((f) => {
          if (f.direction === 'unlit' || !done(f) || (lit && !lit.has(f.channelId))) return null;
          const p = f.points[f.points.length - 1];
          if (!p) return null;
          return <Arrival key={f.id} x={p.x} y={p.y} end={f.end} />;
        })}
      </g>
    </svg>
  );
}

/** Room for a Tx/Rx tag beside an optic fibre number on the wide drawing. */
const TAG_STEP = 24;

const NAMES: Record<BoxGeom['kind'], string> = {
  equipment: 'equipment',
  optic: 'optic',
  cord: 'patch cords',
  cassette: 'cassette',
  adapter: 'cassette',
  trunk: 'MPO cable',
  plug: 'MPO cable',
  mpoCord: 'MPO patch cord',
};

function boxHandlers(box: BoxGeom, onBox?: (b: BoxGeom) => void) {
  if (!onBox) return {};
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': `Change the ${NAMES[box.kind]}: ${box.label}`,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      onBox(box);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onBox(box);
      }
    },
  };
}

function BoxShape({ box, onBox }: { box: BoxGeom; onBox?: (b: BoxGeom) => void }) {
  return (
    <g className={`${styles.box} ${styles[`box_${box.kind}`]} ${box.underReview ? styles.review : ''} ${onBox ? styles.pickable : ''}`} {...boxHandlers(box, onBox)}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={box.kind === 'trunk' || box.kind === 'mpoCord' ? 14 : box.kind === 'plug' ? 6 : 12} />
    </g>
  );
}

function Sheet({ sheet, hidden }: { sheet: SheetGeom; hidden: boolean }) {
  const p = sheet.pill;
  return (
    <g className={styles.sheet} data-export={hidden ? 'show' : undefined} style={hidden ? { display: 'none' } : undefined}>
      {sheet.rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={r.kind === 'frame' ? 10 : 0} className={styles[`sheet_${r.kind}`]} />
      ))}
      {sheet.lines.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className={styles.sheetLine} />
      ))}
      {sheet.texts.map((t, i) => (
        <text key={i} x={t.x} y={t.y} textAnchor={t.anchor} dominantBaseline="central" className={styles[`sheet_${t.kind}`]}>
          {t.text}
        </text>
      ))}
      {p && (
        <g className={styles[`tone_${p.tone}`]}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={p.h / 2} className={styles.pillShape} />
          <text x={p.x + p.w / 2} y={p.y + p.h / 2} textAnchor="middle" dominantBaseline="central" className={styles.pillText}>
            {p.text}
          </text>
        </g>
      )}
    </g>
  );
}

function BoxLabel({ box, vertical, onBox }: { box: BoxGeom; vertical: boolean; onBox?: (b: BoxGeom) => void }) {
  const sub = box.sub ? box.sub.split('\n') : [];
  const gap = vertical ? 16 : 21;
  // Phones: the equipment label sits in the strip below the port numbers.
  const small = vertical && box.kind === 'equipment';
  const pillW = Math.max(box.label.length, ...sub.map((l) => l.length)) * (small ? 6.2 : 7.4) + (small ? 12 : 20);
  return (
    <g className={`${styles.box} ${styles[`box_${box.kind}`]}`}>
      {box.notes?.map((n) => (
        <g key={n.text} className={styles.note}>
          <path d={`M${n.tick[0].x} ${n.tick[0].y} L${n.tick[1].x} ${n.tick[1].y}`} />
          <text x={n.x} y={n.y} textAnchor={n.anchor} dominantBaseline="central">
            {n.text.split('\n').map((line, i, all) => (
              <tspan key={i} x={n.x} dy={i === 0 ? -(all.length - 1) * 6.5 : 13}>
                {line}
              </tspan>
            ))}
          </text>
        </g>
      ))}
      {box.kind !== 'adapter' && box.kind !== 'plug' ? (
        <g
          className={`${styles.boxLabel} ${onBox ? styles.pickable : ''}`}
          transform={`translate(${box.labelAt.x} ${box.labelAt.y})`}
          onClick={(e) => {
            e.stopPropagation();
            onBox?.(box);
          }}
        >
          {vertical && <rect x={-pillW / 2} y={small ? -13 : -17} width={pillW} height={(small ? 18 : 25) + sub.length * 16} rx={8} className={styles.pill} />}
          <text textAnchor="middle" className={`${styles.labelMain} ${small ? styles.labelSmall : ''}`}>
            {box.label}
            {box.underReview ? ' *' : ''}
          </text>
          {sub.map((line, i) => (
            <text key={i} textAnchor="middle" y={gap * (i + 1)} className={styles.labelSub}>
              {line}
            </text>
          ))}
        </g>
      ) : null}
    </g>
  );
}

function Station({
  station,
  vertical,
  current,
  onHover,
  onPin,
}: {
  station: StationGeom;
  vertical: boolean;
  current: Set<string> | null;
  onHover: (f: Focus | null) => void;
  onPin: (f: Focus) => void;
}) {
  const off = 13 * station.labelDir;
  const anchor = vertical ? 'middle' : station.labelDir > 0 ? 'start' : 'end';
  const at = (s: SlotGeom, extra = 0) => (vertical ? { x: s.x, y: s.y + off + Math.sign(off) * extra } : { x: s.x + off + Math.sign(off) * extra, y: s.y });
  const showNumbers = station.kind === 'trunk' || station.kind === 'optic' || station.kind === 'cord';
  const ports = station.kind === 'equipment';
  // Cable position numbers sit just off the fibre so they stay readable.
  const lift = station.kind === 'trunk' && !vertical ? { x: 0, y: -9 } : { x: 0, y: 0 };
  // A wide drawing with Tx/Rx tags on the right-hand end: the tag comes first,
  // so the number moves out past it.
  const tagged = !vertical && station.labelDir > 0 && station.slots.some((s) => s.tag);
  const numberShift = tagged ? TAG_STEP : 0;

  return (
    <g className={styles.station}>
      {station.slots.map((s, i) => {
        // Phones: cable numbers alternate between two rows so bigger digits fit side by side.
        const label = at(s, station.kind === 'trunk' && vertical ? (i % 2) * 10 : 0);
        return (
          <g
            key={s.id}
            className={`${styles.slot} ${s.lit ? '' : styles.unlit} ${s.role ? styles[`role_${s.role}`] : ''} ${current?.has(s.id) ? styles.current : ''}`}
            onPointerEnter={() => onHover({ kind: 'slot', id: s.id })}
            onPointerLeave={() => onHover(null)}
            onClick={(e) => {
              e.stopPropagation();
              onPin({ kind: 'slot', id: s.id });
            }}
          >
            <circle cx={s.x} cy={s.y} r={7.5} className={styles.slotHit} />
            <circle cx={s.x} cy={s.y} r={3.6} className={styles.dot} />
            {showNumbers && (
              <text x={label.x + lift.x + numberShift} y={label.y + lift.y} textAnchor={anchor} dominantBaseline="central" className={`${styles.posLabel} ${station.kind === 'trunk' && vertical ? styles.posTight : ''}`}>
                {s.label}
              </text>
            )}
            {s.tag && (
              // Optic fibres: Tx or Rx reads to the left of the number on a wide
              // drawing; on phones it sits one line further out, as the numbers
              // are side by side there.
              <text
                x={vertical ? label.x : station.labelDir > 0 ? label.x : label.x - TAG_STEP}
                y={vertical ? label.y + Math.sign(off) * 13 : label.y}
                textAnchor={anchor}
                dominantBaseline="central"
                className={styles.tagLabel}
              >
                {s.tag}
              </text>
            )}
            {station.kind === 'front' && (
              <text x={label.x} y={label.y} textAnchor={anchor} dominantBaseline="central" className={styles.frontLabel}>
                {s.label}
              </text>
            )}
            {station.kind === 'equipment' && (
              <text x={label.x} y={label.y} textAnchor={anchor} dominantBaseline="central" className={styles.roleLabel}>
                {s.label}
              </text>
            )}
          </g>
        );
      })}
      {ports &&
        [...new Set(station.slots.map((s) => s.port))].map((port) => {
          const pair = station.slots.filter((s) => s.port === port);
          const mid = { x: (pair[0].x + pair[pair.length - 1].x) / 2, y: (pair[0].y + pair[pair.length - 1].y) / 2 } as SlotGeom;
          const p = at(mid, station.kind === 'equipment' ? 22 : 0);
          return (
            <text key={port} x={p.x} y={p.y} textAnchor={anchor} dominantBaseline="central" className={styles.portLabel}>
              {port}
            </text>
          );
        })}
    </g>
  );
}

function Arrival({ x, y, end }: { x: number; y: number; end: FibreGeom['end'] }) {
  if (end === 'rx') return <circle cx={x} cy={y} r={7.5} className={styles.arriveOk} />;
  if (end === 'land') return <circle cx={x} cy={y} r={7.5} className={styles.arriveLand} />;
  if (end === 'tx') {
    return (
      <g className={styles.arriveBad}>
        <circle cx={x} cy={y} r={8} />
        <path d={`M${x - 4} ${y - 4} L${x + 4} ${y + 4} M${x + 4} ${y - 4} L${x - 4} ${y + 4}`} />
      </g>
    );
  }
  return <circle cx={x} cy={y} r={7} className={styles.arriveDark} />;
}
