import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { presets } from '../data/presets';
import { evaluateLink } from '../engine';
import { applyChoice, cordsFor, forFibre, genericMpoFor, opticGroups, opticMisfit, pickableCassettes, pickableEquipment, pickableMpoOptics, pickableOptics, selectedId, setFibre } from './choices';

const methodA = presets.find((p) => p.id === 'method-a')!.config;

describe('picker choices', () => {
  it('every picker offer is a part the engine knows', () => {
    for (const c of pickableCassettes(catalog)) {
      expect(() => evaluateLink(applyChoice(catalog, methodA, { what: 'part', side: 'left' }, c.id), catalog)).not.toThrow();
    }
    for (const o of [...pickableMpoOptics(catalog), ...pickableEquipment(catalog)]) {
      const what = o.mpo ? 'part' : 'equipment';
      expect(() => evaluateLink(applyChoice(catalog, methodA, { what, side: 'right' }, o.id), catalog)).not.toThrow();
    }
  });

  it('a CS module gets a CS cord of the same kind', () => {
    const c = applyChoice(catalog, methodA, { what: 'part', side: 'right' }, 'cas-u1-16-cs');
    expect(c.right.kind === 'cassette' && c.right.cord).toBe('cs-lc-aa');
    expect(cordsFor(catalog, 'cas-u1-16-cs', 'generic-duplex').every((x) => x.ends.cassette === 'CS')).toBe(true);
  });

  it('a multimode optic moves the cable to multimode with the usual polish', () => {
    const c = applyChoice(catalog, methodA, { what: 'part', side: 'left' }, 'qsfp28-100g-sr4');
    expect(c.cable.fibre).toBe('MMF');
    expect(c.cable.polish).toBeUndefined();
    expect(selectedId(c, { what: 'part', side: 'left' })).toBe('qsfp28-100g-sr4');
  });

  it('changing what a cassette plugs into patches every port again', () => {
    const breakout = presets.find((p) => p.id === 'sr4-breakout')!.config;
    const c = applyChoice(catalog, breakout, { what: 'equipment', side: 'right' }, 'generic-duplex');
    expect(c.right.kind === 'cassette' && c.right.patchedPorts).toBeUndefined();
  });

  it('the fibre type filters optics, keeping generic ports and the one in use', () => {
    const sm = forFibre(pickableEquipment(catalog), 'SMF');
    expect(sm.some((o) => o.fibre === 'MMF')).toBe(false);
    expect(sm.some((o) => o.id === 'generic-duplex')).toBe(true);
    expect(forFibre(pickableMpoOptics(catalog), 'MMF').every((o) => o.fibre === 'MMF')).toBe(true);
    expect(forFibre(pickableEquipment(catalog), 'SMF', 'sfp-10g-sr').some((o) => o.id === 'sfp-10g-sr')).toBe(true);
  });

  it('switching to multimode swaps optics for their multimode counterparts', () => {
    const psm4 = applyChoice(catalog, methodA, { what: 'part', side: 'left' }, 'qsfp28-100g-psm4');
    const lr = applyChoice(catalog, psm4, { what: 'equipment', side: 'right' }, 'sfp-10g-lr');
    const mm = setFibre(catalog, lr, 'MMF');
    expect(mm.cable.fibre).toBe('MMF');
    expect(mm.cable.polish).toBeUndefined();
    expect(mm.left.kind === 'mpoOptic' && mm.left.optic).toBe('qsfp28-100g-sr4');
    expect(mm.right.kind === 'cassette' && mm.right.equipment).toBe('sfp-10g-sr');
    expect(evaluateLink(mm, catalog).issues.some((i) => i.code === 'fibre-type')).toBe(false);
  });

  it('an optic with no counterpart becomes a generic port', () => {
    const fr4 = applyChoice(catalog, methodA, { what: 'equipment', side: 'left' }, 'qsfpdd-400g-fr4');
    const mm = setFibre(catalog, fr4, 'MMF');
    expect(mm.left.kind === 'cassette' && mm.left.equipment).toBe('generic-duplex');
  });

  it('every preset survives a round trip through both fibre types without a fibre mismatch', () => {
    for (const p of presets) {
      for (const f of ['SMF', 'MMF'] as const) {
        const c = setFibre(catalog, p.config, f);
        const fibreIssues = evaluateLink(c, catalog).issues.filter((i) => i.code === 'fibre-type');
        // Only a direct MPO optic with no counterpart (SR10) may still mismatch.
        const direct = [c.left, c.right].some((e) => e.kind === 'mpoOptic' && !e.panel && catalog.optics.find((o) => o.id === e.optic)?.fibre !== f);
        if (!direct) expect(fibreIssues, `${p.id} ${f}`).toEqual([]);
      }
    }
  });
});

describe('shared optic list', () => {
  const groups = opticGroups(pickableOptics(catalog));
  const ids = groups.flatMap((g) => g.optics.map((o) => o.id));

  it('holds every pickable optic once, duplex and MPO alike, and no generic ports', () => {
    const expected = catalog.optics.filter((o) => o.inV1 && !o.generic).map((o) => o.id);
    expect([...ids].sort()).toEqual([...expected].sort());
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('sfp-10g-sr');
    expect(ids).toContain('qsfp28-100g-sr4');
  });

  it('groups by speed, slowest first, with no empty groups', () => {
    expect(groups.map((g) => g.title)).toEqual(['10G and 25G', '40G and 50G', '100G', '200G and 400G', '800G']);
    for (const g of groups) expect(g.optics.length).toBeGreaterThan(0);
    const of = (id: string) => groups.find((g) => g.optics.some((o) => o.id === id))!.title;
    expect(of('sfp-10g-lr')).toBe('10G and 25G');
    expect(of('qsfp-40g-sr4')).toBe('40G and 50G');
    expect(of('qsfp-40-100g-srbd')).toBe('100G');
    expect(of('cfp-100g-sr10')).toBe('100G');
    expect(of('qsfpdd-400g-dr4')).toBe('200G and 400G');
    expect(of('osfp-800g-sr8')).toBe('800G');
  });

  it('puts multimode before singlemode, and duplex before MPO, in each group', () => {
    for (const g of groups) {
      const key = g.optics.map((o) => (o.fibre === 'MMF' ? 0 : 2) + (o.mpo ? 1 : 0));
      expect(key).toEqual([...key].sort((a, b) => a - b));
    }
  });

  it('a fibre filter leaves no empty groups', () => {
    const mm = opticGroups(pickableOptics(catalog).filter((o) => o.fibre === 'MMF'));
    for (const g of mm) expect(g.optics.every((o) => o.fibre === 'MMF') && g.optics.length > 0).toBe(true);
  });

  it('greys out optics that cannot go in a spot, with a reason', () => {
    const sr = catalog.optics.find((o) => o.id === 'sfp-10g-sr')!;
    const sr4 = catalog.optics.find((o) => o.id === 'qsfp28-100g-sr4')!;
    expect(opticMisfit(sr, 'module')).toBeUndefined();
    expect(opticMisfit(sr4, 'module')).toMatch(/MPO optic/);
    expect(opticMisfit(sr4, 'end')).toBeUndefined();
    expect(opticMisfit(sr, 'end')).toMatch(/needs a module/);
    expect(opticMisfit(sr4, 'panel')).toBeUndefined();
    expect(opticMisfit(sr, 'panel')).toMatch(/MPO patch cord/);
  });
});

describe('equipment port straight on the cable', () => {
  it('the End card offers the generic MPO port sized to the cable, and the link evaluates', () => {
    const port = genericMpoFor(catalog, methodA.cable.trunk)!;
    expect(port.generic).toBe(true);
    const next = applyChoice(catalog, methodA, { what: 'part', side: 'left' }, port.id);
    expect(next.left).toMatchObject({ kind: 'mpoOptic', optic: port.id });
    expect(selectedId(next, { what: 'part', side: 'left' })).toBe(port.id);
    expect(() => evaluateLink(next, catalog)).not.toThrow();
  });

  it('follows the cable when the cable changes size', () => {
    const port = genericMpoFor(catalog, methodA.cable.trunk)!;
    const withPort = applyChoice(catalog, methodA, { what: 'part', side: 'left' }, port.id);
    for (const t of catalog.trunks) {
      const next = applyChoice(catalog, withPort, { what: 'trunk' }, t.id);
      const want = genericMpoFor(catalog, t.id);
      if (want && next.left.kind === 'mpoOptic') expect(next.left.optic).toBe(want.id);
    }
  });
});
