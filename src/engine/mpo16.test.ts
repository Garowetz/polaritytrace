import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { SM, cassetteEnd as cas, codes, link, opticEnd as optic, outcomes, run } from './testkit';

// MPO-16 for 800G (owner decision 2026-10-16). Same algebra as the MPO-12
// revision 3 cases, with N = 16: lane k Tx at k, Rx at 17 − k (reference §6.3),
// receptacle i ↔ plug 17 − i (§3-1 rule 5), Type B 16F trunk f(i) = 17 − i (§2.5).

const DR8 = optic('osfp-800g-dr8');
const B16 = { trunk: 'trunk-b-16', ...SM };
const A16 = { trunk: 'trunk-a-16', ...SM };
const module = (cord: string) => cas('cas-u1-16-cs', cord, { equipment: 'qsfp28-100g-dr' });

describe('800G DR8 on MPO-16', () => {
  it('direct over a Type B 16F cable → PASS, Tx 1–8 lands on Rx 16–9', () => {
    const r = run(link(DR8, B16, DR8));
    expect(r.verdict).toBe('PASS');
    expect(r.channels).toHaveLength(8);
    expect(r.channels.map((c) => (c.forward.arrival.kind === 'optic' ? c.forward.arrival.pos : 0))).toEqual([16, 15, 14, 13, 12, 11, 10, 9]);
  });

  it('direct over a Type A 16F cable → FAIL (Tx on Tx)', () => {
    const r = run(link(DR8, A16, DR8));
    expect(r.verdict).toBe('FAIL');
    expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-tx']));
  });

  it('into an MPO-12 trunk → BLOCK, does not mate', () => {
    const r = run(link(DR8, { trunk: 'trunk-b-12', ...SM }, DR8));
    expect(r.verdict).toBe('BLOCK');
    expect(codes(r)).toContain('footprint');
  });

  it('breakout through a Type B 16F trunk and the CS module with standard cords → FAIL (Tx→Tx)', () => {
    for (const cfg of [link(DR8, B16, module('cs-lc-ab')), link(module('cs-lc-ab'), B16, DR8)]) {
      const r = run(cfg);
      expect(r.verdict).toBe('FAIL');
      expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-tx']));
    }
  });

  it('same with A-to-A cords → PASS (A-to-A is a note), lane k ↔ port k, all 8 ports lit', () => {
    for (const cfg of [link(DR8, B16, module('cs-lc-aa')), link(module('cs-lc-aa'), B16, DR8)]) {
      const r = run(cfg);
      expect(r.verdict).toBe('PASS');
      expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-rx']));
      expect(r.channels.map((c) => c.farPort)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(r.darkPorts).toEqual([]);
      expect(codes(r)).toContain('non-standard-cord');
    }
  });

  it('module to module over a Type B 16F trunk with standard cords → PASS, port p → p', () => {
    const r = run(link(cas('cas-u1-16-cs', 'cs-ab'), B16, cas('cas-u1-16-cs', 'cs-ab')));
    expect(r.verdict).toBe('PASS');
    expect(r.channels.map((c) => c.farPort)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('duplex connector fit', () => {
  it('an LC cord on the CS module → BLOCK', () => {
    const r = run(link(DR8, B16, cas('cas-u1-16-cs', 'lc-aa', { equipment: 'qsfp28-100g-dr' })));
    expect(r.verdict).toBe('BLOCK');
    expect(codes(r)).toContain('duplex-connector');
  });

  it('a CS-to-CS cord into an LC optic → BLOCK', () => {
    const r = run(link(DR8, B16, cas('cas-u1-16-cs', 'cs-aa', { equipment: 'qsfp28-100g-dr' })));
    expect(r.verdict).toBe('BLOCK');
  });

  it('the generic equipment port takes any duplex connector', () => {
    expect(run(link(cas('cas-u1-16-cs', 'cs-ab'), B16, cas('cas-u1-16-cs', 'cs-lc-ab'))).verdict).toBe('PASS');
  });
});

// Lane pairing inside the Tx and Rx blocks (reference §6.3, audit 2026-12-07):
// Tx1–Tx8 run left to right and Rx1–Rx8 right to left (QSFP-DD MSA, Juniper
// 800G guide), so lane k is positions k and 17 − k and a Type B 16F cable keeps
// every lane on its own partner.
describe('MPO-16 lane pairing', () => {
  for (const id of ['osfp-800g-dr8', 'osfp-800g-sr8', 'qsfpdd-400g-sr8']) {
    it(`${id}: lane k = Tx k, Rx 17 − k`, () => {
      const lanes = catalog.optics.find((x) => x.id === id)!.mpo!.lanes;
      expect(lanes.map((l) => [l.lane, l.tx, l.rx])).toEqual(Array.from({ length: 8 }, (_, i) => [i + 1, i + 1, 16 - i]));
    });
  }

  it('over a Type B 16F cable, lane k Tx arrives on lane k Rx (no lane reorder)', () => {
    const lanes = catalog.optics.find((x) => x.id === 'osfp-800g-dr8')!.mpo!.lanes;
    const r = run(link(DR8, B16, DR8));
    const arrived = r.channels.map((c) => (c.forward.arrival.kind === 'optic' ? c.forward.arrival.pos : 0));
    expect(arrived).toEqual(lanes.map((l) => l.rx));
  });
});

// Vendor pinouts checked 2026-12-07 (reference §6.3): QSFP-DD MSA MPO-16 figure,
// Juniper 800G optics guide Fig. 6 and Asterfusion QSFP-DD DR8 datasheet Fig. 6.
// Key up, looking into the receptacle: Tx1–Tx8 on 1–8 left to right, Rx1–Rx8 on 16–9.
describe('800G DR8 / 2×DR4 lane map matches the published pinouts', () => {
  const dr8 = catalog.optics.find((o) => o.id === 'osfp-800g-dr8')!;
  const PINOUT = [
    { lane: 1, tx: 1, rx: 16 },
    { lane: 2, tx: 2, rx: 15 },
    { lane: 3, tx: 3, rx: 14 },
    { lane: 4, tx: 4, rx: 13 },
    { lane: 5, tx: 5, rx: 12 },
    { lane: 6, tx: 6, rx: 11 },
    { lane: 7, tx: 7, rx: 10 },
    { lane: 8, tx: 8, rx: 9 },
  ];

  it('lane k: Tx on fibre k, Rx on fibre 17 − k (Rx8 next to Tx8, Rx1 at the far right)', () => {
    expect(dr8.mpo?.positions).toBe(16);
    expect(dr8.mpo?.lanes).toEqual(PINOUT);
  });

  it('is marked VERIFIED, MPO-16 APC singlemode', () => {
    expect(dr8.status).toBe('VERIFIED');
    expect(dr8.verified).toBe(true);
    expect(dr8.connector).toBe('MPO-16');
    expect(dr8.polish).toBe('APC');
    expect(dr8.fibre).toBe('SMF');
  });

  it('run as 2 × 400G DR4, each half keeps its own block of fibres (lanes 1–4: 1–4 + 13–16; lanes 5–8: 5–8 + 9–12)', () => {
    const fibres = (from: number, to: number) =>
      dr8.mpo!.lanes.filter((l) => l.lane >= from && l.lane <= to).flatMap((l) => [l.tx, l.rx]).sort((a, b) => a - b);
    expect(fibres(1, 4)).toEqual([1, 2, 3, 4, 13, 14, 15, 16]);
    expect(fibres(5, 8)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('over a Type B 16F cable each 400G half lands on the same half at the far end', () => {
    const r = run(link(DR8, B16, DR8));
    const arrivals = r.channels.map((c) => (c.forward.arrival.kind === 'optic' ? c.forward.arrival.pos : 0));
    // Lane k Tx (fibre k) arrives on fibre 17 − k, which is the far optic's Rx for the same lane k.
    expect(arrivals.slice(0, 4)).toEqual([16, 15, 14, 13]);
    expect(arrivals.slice(4)).toEqual([12, 11, 10, 9]);
    expect(new Set(outcomes(r))).toEqual(new Set(['tx-to-rx']));
  });
});
