import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { presets } from '../data/presets';
import { resolveLink } from '../engine';
import { fileSafe, linkFileName, MAX_NAME } from './fileName';

const nameOf = (id: string) => {
  const preset = presets.find((p) => p.id === id);
  if (!preset) throw new Error(`no preset ${id}`);
  return linkFileName(resolveLink(preset.config, catalog));
};

describe('linkFileName', () => {
  it('reads the link left to right, leaving out plain equipment ports', () => {
    expect(nameOf('method-a')).toBe('A-to-B cords, Type A cassette 12F, Type A trunk 12F SM, Type A cassette 12F, A-to-A cords');
  });

  it('names optics, short module codes and the cords at a breakout', () => {
    expect(nameOf('sr4-breakout')).toBe('100G SR4, Type B trunk 12F MM, U1 cassette 12F, A-to-B cords, 25G SR');
    expect(nameOf('mistake-sr4-breakout-aa-cords')).toBe('100G SR4, Type B trunk 12F MM, U1 cassette 12F, A-to-A cords, 25G SR');
  });

  it('names the MPO patch cord and panel key at each panel end', () => {
    expect(nameOf('array-method-b')).toBe('100G SR4, Type B MPO cord, key up-up panel, Type B trunk 12F MM, key up-up panel, Type B MPO cord, 100G SR4');
  });

  it('shortens long optic labels and keeps CS cords apart from LC', () => {
    expect(nameOf('800g-dr8-breakout')).toBe('800G DR8, Type B trunk 16F SM, 8-port CS module 16F, CS-to-LC A-to-B cords, 100G DR');
  });

  it('gives every example a different, file-safe name within the length limit', () => {
    const names = presets.map((p) => linkFileName(resolveLink(p.config, catalog)));
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) {
      expect(n.length).toBeLessThanOrEqual(MAX_NAME);
      expect(n).not.toMatch(/[<>:"/\\|?*×·]/);
    }
  });
});

describe('fileSafe', () => {
  it('swaps characters file systems refuse', () => {
    expect(fileSafe('400G DR4+ (4 × FR1)')).toBe('400G DR4+ (4 x FR1)');
    expect(fileSafe('A/B: "x" · y?')).toBe('A B x y');
    expect(fileSafe('  .name. ')).toBe('name');
  });
});
