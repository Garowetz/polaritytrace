import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { DEFAULT_PRESET, presets } from '../data/presets';
import { evaluateLink } from '../engine';
import { linkFibre, setFibre } from './choices';
import { readFibre, readTheme, writeFibre, writeTheme, type PrefStore } from './prefs';

const memory = (): PrefStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const broken: PrefStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('full');
  },
};

describe('remembered preferences', () => {
  it('starts in lab (dark) mode and singlemode default when nothing is stored', () => {
    const s = memory();
    expect(readTheme(s)).toBe('dark');
    expect(readFibre(s)).toBeNull();
  });

  it('remembers the theme and fibre type', () => {
    const s = memory();
    writeTheme('light', s);
    writeFibre('MMF', s);
    expect(readTheme(s)).toBe('light');
    expect(readFibre(s)).toBe('MMF');
    writeTheme('dark', s);
    writeFibre('SMF', s);
    expect(readTheme(s)).toBe('dark');
    expect(readFibre(s)).toBe('SMF');
  });

  it('ignores values it does not recognise', () => {
    const s = memory();
    s.data.set('polarity-trace:theme', 'purple');
    s.data.set('polarity-trace:fibre', 'OM5');
    expect(readTheme(s)).toBe('dark');
    expect(readFibre(s)).toBeNull();
  });

  it('works without storage (private browsing, blocked or full)', () => {
    expect(() => writeTheme('light', broken)).not.toThrow();
    expect(() => writeFibre('MMF', broken)).not.toThrow();
    expect(readTheme(broken)).toBe('dark');
    expect(readFibre(broken)).toBeNull();
    expect(readTheme(null)).toBe('dark');
  });

  it('a remembered multimode start is a working multimode Method A link', () => {
    const start = setFibre(catalog, presets.find((p) => p.id === DEFAULT_PRESET)!.config, 'MMF');
    expect(linkFibre(start)).toBe('MMF');
    expect(evaluateLink(start, catalog).verdict).not.toBe('FAIL');
  });
});
