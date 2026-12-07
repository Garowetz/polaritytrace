import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { cassetteEnd, opticEnd, presets } from '../data/presets';
import { evaluateLink, NO_EQUIPMENT, walkSteps, type EndConfig, type LinkConfig } from '../engine';
import { adapterKeys, layoutLink, type Orientation } from './layout';

const methodAConfig = () => presets.find((p) => p.id === 'method-a')!.config;

describe('layout', () => {
  it('key notes: opposite keys for a key-up/key-down adapter, same keys for key-up/key-up', () => {
    expect(adapterKeys('A', false)).toEqual({ module: 'up', cable: 'down' });
    expect(adapterKeys('B', false)).toEqual({ module: 'up', cable: 'up' });
    // Turning the cassette over turns its adapter over.
    expect(adapterKeys('A', true)).toEqual({ module: 'down', cable: 'up' });
    expect(adapterKeys('B', true)).toEqual({ module: 'down', cable: 'down' });
  });

  it('every cassette has a module outline that holds its rear adapter, apart from the cable', () => {
    const g = layoutLink(methodAConfig(), evaluateLink(methodAConfig(), catalog), catalog, 'horizontal');
    const trunk = g.boxes.find((b) => b.kind === 'trunk')!;
    for (const side of ['left', 'right'] as const) {
      const mod = g.boxes.find((b) => b.kind === 'cassette' && b.side === side)!;
      const ad = g.boxes.find((b) => b.kind === 'adapter' && b.side === side)!;
      expect(ad.x).toBeGreaterThan(mod.x);
      expect(ad.x + ad.w).toBeLessThan(mod.x + mod.w);
      expect(ad.h).toBeLessThan(mod.h);
      expect(trunk.h).toBeLessThan(mod.h);
      const gap = side === 'left' ? trunk.x - (mod.x + mod.w) : mod.x - (trunk.x + trunk.w);
      expect(gap).toBeGreaterThan(0);
      expect(ad.notes?.map((n) => n.text)).toEqual(['Module key up', 'Cable key down']);
    }
  });

  it('draws every fibre, including ones no light enters (Rx wired to Rx)', () => {
    const c: LinkConfig = {
      left: cassetteEnd('cas-a-12', 'lc-ab'),
      cable: { trunk: 'trunk-a-12', fibre: 'SMF', polish: 'APC' },
      right: cassetteEnd('cas-u1-12', 'lc-aa'),
    };
    const g = layoutLink(c, evaluateLink(c, catalog), catalog, 'horizontal');
    const trunkPositions = new Set(g.fibres.flatMap((f) => f.slotIds.filter((id) => id.startsWith('left:trunk|'))));
    expect(trunkPositions.size).toBe(12);
    const unlit = g.fibres.filter((f) => f.direction === 'unlit');
    expect(unlit.map((f) => f.slotIds[0]).sort()).toEqual(['left:equipment|1A', 'left:equipment|2A', 'left:equipment|3A']);
    for (const f of unlit) expect(f.slotIds[f.slotIds.length - 1]).toMatch(/^right:equipment\|\dA$/);
  });

  it('a patch cord draws the same on every module: A-to-B straight, A-to-A crossed', () => {
    const sr4 = opticEnd('qsfp28-100g-sr4');
    const cable = { trunk: 'trunk-b-8', fibre: 'MMF', polish: 'UPC' } as const;
    for (const mod of ['cas-u1-8', 'cas-bo-8', 'cas-u1-12', 'cas-a-12']) {
      for (const cord of ['lc-ab', 'lc-aa']) {
        const right = cassetteEnd(mod, cord);
        const c: LinkConfig = mod === 'cas-a-12' ? { left: cassetteEnd('cas-a-12', 'lc-ab'), cable: { trunk: 'trunk-a-12', fibre: 'SMF', polish: 'APC' }, right } : { left: sr4, cable, right };
        const g = layoutLink(c, evaluateLink(c, catalog), catalog, 'horizontal');
        const front = g.stations.find((st) => st.key === 'right:front')!;
        const eq = g.stations.find((st) => st.key === 'right:equipment')!;
        // Every cord fibre joins the same row (straight) or the other row of its port (crossed).
        for (const [k, f] of front.slots.slice(0, 2).entries()) {
          const eqId = g.fibres.flatMap((fb) => {
            const i = fb.slotIds.indexOf(f.id);
            const e = fb.slotIds.findIndex((id) => id.startsWith('right:equipment|'));
            return i >= 0 && e >= 0 ? [fb.slotIds[e]] : [];
          })[0];
          expect(eqId, `${mod} ${cord} row ${k}`).toBe(eq.slots[cord === 'lc-ab' ? k : 1 - k].id);
        }
        // The drawn cord: on A-to-B each fibre stays on its own side of the
        // pair all the way; on A-to-A it ends on the other side.
        const mid = (front.slots[0].y + front.slots[1].y) / 2;
        for (const fb of g.fibres) {
          const fi = fb.slotIds.findIndex((id) => id.startsWith('right:front|1'));
          const ei = fb.slotIds.findIndex((id) => id.startsWith('right:equipment|1'));
          if (fi < 0 || ei < 0) continue;
          const fy = front.slots.find((x) => x.id === fb.slotIds[fi])!.y;
          const nums = (fb.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
          const pts = nums.flatMap((v, i) => (i % 2 ? [] : [{ x: v, y: nums[i + 1] }]));
          const ys = pts.filter((p) => p.x > front.slots[0].x + 1 && p.x < eq.slots[0].x - 1).map((p) => p.y);
          const sides = new Set(ys.map((y) => Math.sign(y - mid)));
          if (cord === 'lc-ab') expect([...sides], `${mod} ${cord} drawn`).toEqual([Math.sign(fy - mid)]);
          else expect(sides.size, `${mod} ${cord} drawn`).toBe(2);
        }
      }
    }
  });

  it('module fronts always read 1, 2, 3 … top to bottom, also when the module prints B first', () => {
    for (const mod of ['cas-u1-8', 'cas-bo-8']) {
      const c: LinkConfig = { left: opticEnd('qsfp28-100g-sr4'), cable: { trunk: 'trunk-b-8', fibre: 'MMF', polish: 'UPC' }, right: cassetteEnd(mod, 'lc-ab') };
      const g = layoutLink(c, evaluateLink(c, catalog), catalog, 'horizontal');
      const front = g.stations.find((st) => st.key === 'right:front')!;
      expect(front.slots.map((x) => x.label), mod).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    }
  });

  it('a working link has no unlit fibres', () => {
    for (const p of presets.filter((x) => x.expect === 'PASS')) {
      const g = layoutLink(p.config, evaluateLink(p.config, catalog), catalog, 'horizontal');
      expect(g.fibres.filter((f) => f.direction === 'unlit').map((f) => f.id), p.id).toEqual([]);
    }
  });

  for (const orientation of ['horizontal', 'vertical'] as Orientation[]) {
    for (const p of presets) {
      it(`${orientation}: ${p.id} draws every hop of every fibre inside the canvas`, () => {
        const result = evaluateLink(p.config, catalog);
        const g = layoutLink(p.config, result, catalog, orientation);
        expect(g.fibres.filter((f) => f.direction !== 'unlit').length).toBe(result.channels.length * 2);
        for (const f of g.fibres) {
          expect(f.points.length, f.id).toBe(f.slotIds.length);
          for (const pt of f.points) {
            expect(pt.x).toBeGreaterThanOrEqual(0);
            expect(pt.y).toBeGreaterThanOrEqual(0);
            expect(pt.x).toBeLessThanOrEqual(g.width);
            expect(pt.y).toBeLessThanOrEqual(g.height);
          }
        }
        for (const b of g.boxes) {
          expect(b.x, b.id).toBeGreaterThanOrEqual(0);
          expect(b.x + b.w, b.id).toBeLessThanOrEqual(g.width);
          expect(b.y + b.h, b.id).toBeLessThanOrEqual(g.height);
        }
      });
    }
  }

  it('stations run left to right in link order', () => {
    const p = presets.find((x) => x.id === 'method-a')!;
    const g = layoutLink(p.config, evaluateLink(p.config, catalog), catalog, 'horizontal');
    expect(g.stations.map((s) => s.key)).toEqual([
      'left:equipment',
      'left:front',
      'left:internal',
      'left:trunk',
      'right:trunk',
      'right:internal',
      'right:front',
      'right:equipment',
    ]);
    const xs = g.stations.map((s) => s.slots[0].x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  it('every combination the pickers can make evaluates, lays out and steps without throwing', () => {
    const ends: EndConfig[] = [
      ...catalog.cassettes.filter((c) => !c.fixtureOnly).map((c) => cassetteEnd(c.id, c.frontConnector === 'CS' ? 'cs-lc-ab' : 'lc-ab')),
      ...catalog.optics.filter((o) => o.inV1 && o.mpo && !o.generic).map((o) => opticEnd(o.id)),
    ];
    let n = 0;
    for (const left of ends) {
      for (const right of ends) {
        for (const t of catalog.trunks) {
          const config: LinkConfig = { left, cable: { trunk: t.id, fibre: n % 2 ? 'MMF' : 'SMF' }, right };
          const result = evaluateLink(config, catalog);
          const g = layoutLink(config, result, catalog, n % 3 ? 'horizontal' : 'vertical');
          expect(g.width, JSON.stringify(config)).toBeGreaterThan(0);
          expect(walkSteps(config, catalog, result).length).toBeGreaterThan(0);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(1000);
  }, 30_000);

  it('an end with nothing plugged in draws just the module, and fibres land on its front', () => {
    const c = methodAConfig();
    const config: LinkConfig = { ...c, right: { ...(c.right as Extract<EndConfig, { kind: 'cassette' }>), equipment: NO_EQUIPMENT } };
    const geom = layoutLink(config, evaluateLink(config, catalog), catalog, 'horizontal');
    const kinds = (side: string) => geom.boxes.filter((b) => b.side === side).map((b) => b.kind);
    expect(kinds('right')).not.toContain('cord');
    expect(kinds('right')).not.toContain('equipment');
    expect(kinds('left')).toContain('equipment');
    expect(geom.stations.some((s) => s.key === 'right:equipment')).toBe(false);
    // Connectors only at End A: 6 ports × 2 fibres × 2 ends of the cord.
    expect(geom.connectors).toHaveLength(24);
    const tx = geom.fibres.filter((f) => f.direction === 'forward');
    expect(tx).toHaveLength(6);
    expect(tx.every((f) => f.end === 'land')).toBe(true);
    expect(walkSteps(config, catalog, evaluateLink(config, catalog)).at(-1)?.title).toBe('Port map');
  });

  it('patch cords get a connector at each end of every fibre, and the cable gets two plugs', () => {
    const config = methodAConfig();
    const geom = layoutLink(config, evaluateLink(config, catalog), catalog, 'horizontal');
    expect(geom.connectors).toHaveLength(48);
    expect(geom.boxes.filter((b) => b.kind === 'plug')).toHaveLength(2);
    // The cable and its plugs are narrower than the modules.
    const cassette = geom.boxes.find((b) => b.kind === 'cassette')!;
    const cable = geom.boxes.find((b) => b.kind === 'trunk')!;
    expect(cable.h).toBeLessThan(cassette.h);
  });
});

describe('optic Tx/Rx tags', () => {
  const tagsAt = (opticId: string) => {
    const config: LinkConfig = { ...methodAConfig(), left: opticEnd(opticId) };
    const geom = layoutLink(config, evaluateLink(config, catalog), catalog, 'horizontal');
    const st = geom.stations.find((s) => s.kind === 'optic');
    return st ? st.slots.map((s) => s.tag ?? '') : [];
  };

  it('labels SR4: Tx on 1–4, Rx on 9–12, unused fibres blank', () => {
    expect(tagsAt('qsfp28-100g-sr4')).toEqual(['Tx', 'Tx', 'Tx', 'Tx', '', '', '', '', 'Rx', 'Rx', 'Rx', 'Rx']);
  });

  it('uses the optic’s own words on BiDi (TR / RT)', () => {
    expect(tagsAt('qsfpdd-400g-sr4.2')).toEqual(['TR', 'TR', 'TR', 'TR', '', '', '', '', 'RT', 'RT', 'RT', 'RT']);
  });

  it('tags every fibre an optic uses, and only those', () => {
    for (const o of catalog.optics.filter((x) => x.mpo)) {
      const tags = tagsAt(o.id);
      const used = new Set(o.mpo!.lanes.flatMap((l) => [l.tx, l.rx]));
      tags.forEach((t, i) => expect(Boolean(t), `${o.id} position ${i + 1}`).toBe(used.has(i + 1)));
    }
  });
});
