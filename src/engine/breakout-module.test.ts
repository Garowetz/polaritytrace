import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { frontNumber } from './channels';
import { MM, cassetteEnd as cas, codes, link, opticEnd as optic, outcomes, run } from './testkit';
import type { EndConfig, LinkConfig } from './types';

// The owner's 8F distribution module (MPO to 8F LC), from its product label
// and fibre table (Table 1 "Fiber Scheme"), reference §4.3b. Same pairs as U1 8F (1+12, 2+11, 3+10,
// 4+9) but each port has A and B swapped: port p A (Rx) = MPO 13−p, B (Tx) = MPO p.

const B8 = { trunk: 'trunk-b-8', ...MM };
const SR4 = optic('qsfp28-100g-sr4');
const k = (id: string, cord: string) => cas(id, cord, { equipment: 'sfp28-25g-sr', patchedPorts: [1, 2, 3, 4] });
const both = (o: EndConfig, kEnd: EndConfig): LinkConfig[] => [link(o, B8, kEnd), link(kEnd, B8, o)];

describe('distribution module 8F (cas-bo-8)', () => {
  it('matches the module label: LC 1 TX1 = MPO 1, LC 2 RX1 = MPO 12 … LC 8 RX4 = MPO 9; TX = Position B', () => {
    const def = catalog.cassettes.find((c) => c.id === 'cas-bo-8')!;
    expect(def.frontMap).toEqual([
      { port: 1, A: 12, B: 1 },
      { port: 2, A: 11, B: 2 },
      { port: 3, A: 10, B: 3 },
      { port: 4, A: 9, B: 4 },
    ]);
    expect(def.status).toBe('VERIFIED');
    // Printed numbers: 1 = TX1 = MPO 1 … 8 = RX4 = MPO 9.
    const printed = def.frontMap.flatMap((p) => [
      [frontNumber(p.port, 'A', def.bFirst), p.A],
      [frontNumber(p.port, 'B', def.bFirst), p.B],
    ]);
    expect(Object.fromEntries(printed)).toEqual({ 1: 1, 2: 12, 3: 2, 4: 11, 5: 3, 6: 10, 7: 4, 8: 9 });
  });

  it('is the U1 8F pairing with A and B swapped in every port', () => {
    const u1 = catalog.cassettes.find((c) => c.id === 'cas-u1-8')!.frontMap;
    const bo = catalog.cassettes.find((c) => c.id === 'cas-bo-8')!.frontMap;
    expect(bo.map((p) => ({ port: p.port, A: p.B, B: p.A }))).toEqual(u1);
  });

  it('SR4 → Type B 8F trunk → distribution module → A-to-B cords: PASS, lane k → port k, no warnings', () => {
    for (const cfg of both(SR4, k('cas-bo-8', 'lc-ab'))) {
      const r = run(cfg);
      expect(r.verdict).toBe('PASS');
      expect(r.method).toBe('breakout-BO');
      expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-rx']));
      expect(codes(r)).not.toContain('non-standard-cord');
      expect(codes(r)).not.toContain('mixed-method');
    }
    expect(run(link(SR4, B8, k('cas-bo-8', 'lc-ab'))).channels.map((c) => c.farPort)).toEqual([1, 2, 3, 4]);
  });

  it('with A-to-A cords: FAIL (Tx→Tx)', () => {
    for (const cfg of both(SR4, k('cas-bo-8', 'lc-aa'))) {
      const r = run(cfg);
      expect(r.verdict).toBe('FAIL');
      expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-tx']));
    }
  });

  it('contrast: U1 8F in the same link needs A-to-A, and fails with A-to-B', () => {
    expect(run(link(SR4, B8, k('cas-u1-8', 'lc-aa'))).verdict).toBe('PASS');
    expect(run(link(SR4, B8, k('cas-u1-8', 'lc-ab'))).verdict).toBe('FAIL');
  });

  it('also works with 40G SR4', () => {
    expect(run(link(optic('qsfp-40g-sr4'), B8, cas('cas-bo-8', 'lc-ab', { equipment: 'sfp-10g-sr', patchedPorts: [1, 2, 3, 4] }))).verdict).toBe('PASS');
  });
});

describe('distribution module 8F in a duplex link', () => {
  it('module at both ends over a Type B trunk with A-to-B cords: PASS, port p → port p', () => {
    const r = run(link(cas('cas-bo-8', 'lc-ab'), B8, cas('cas-bo-8', 'lc-ab')));
    expect(r.verdict).toBe('PASS');
    expect(r.method).toBe('BO');
    expect(r.channels.map((c) => c.farPort)).toEqual([1, 2, 3, 4]);
  });

  it('module at one end and a U1 8F at the other, A-to-B cords: FAIL', () => {
    const r = run(link(cas('cas-bo-8', 'lc-ab'), B8, cas('cas-u1-8', 'lc-ab')));
    expect(r.verdict).toBe('FAIL');
  });
});
