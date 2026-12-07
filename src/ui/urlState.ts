import type { CableConfig, CassetteEnd, Catalog, EndConfig, FecMode, LinkConfig, OpticEnd } from '../engine';
import { evaluateLink } from '../engine';
import { GENERIC_PORT } from '../data/optics';
import type { Preset } from '../data/presets';

// The whole link lives in the query string so a link can be shared.
//   ?p=method-a                                   a preset, unchanged
//   ?a=cas-a-12~lc-ab&t=trunk-a-12~SMF~APC&b=…    anything else
//   b=qsfp28-100g-sr4~pn:A:trunk-b-12             an MPO optic behind an adapter
//                                                  panel (adapter type, then patch cord)
// Each part is ~-separated tokens: the part id first (then the cord for a
// cassette), then only the options that differ from the defaults. Ids can
// contain dots, so ~ is the separator. Anything unreadable gives null and the
// app falls back to the default link.

const FIBRES = ['SMF', 'MMF'] as const;
const POLISHES = ['APC', 'UPC'] as const;
const FECS: readonly FecMode[] = ['none', 'BASE-R', 'RS', 'KP4'];
const has = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);

function encodeEnd(end: EndConfig): string {
  if (end.kind === 'mpoOptic') {
    const p = end.panel;
    return [end.optic, end.fec && `fec:${end.fec}`, p && `pn:${p.adapter}:${p.cord}`, p?.cordGender && `pg:${p.cordGender.join('')}`]
      .filter(Boolean)
      .join('~');
  }
  const t: (string | undefined | false)[] = [end.cassette, end.cord];
  if (end.mount === 'inverted') t.push('inv');
  if (end.frontOrientation === 'B-A') t.push('BA');
  t.push(end.rearGender, end.fibre, end.polish);
  if (end.equipment !== GENERIC_PORT) t.push(`eq:${end.equipment}`);
  if (end.fec) t.push(`fec:${end.fec}`);
  if (end.frontPolish) t.push(`fp:${end.frontPolish}`);
  if (end.patchedPorts) t.push(`ports:${end.patchedPorts.join('.')}`);
  for (const [port, cord] of Object.entries(end.cordOverrides ?? {})) t.push(`p${port}:${cord}`);
  return t.filter(Boolean).join('~');
}

function encodeCable(c: CableConfig): string {
  return [c.trunk, c.fibre, c.polish, c.gender?.join('')].filter(Boolean).join('~');
}

function decodeEnd(s: string, catalog: Catalog): EndConfig | null {
  const [id, ...rest] = s.split('~');
  if (catalog.optics.some((o) => o.id === id && o.mpo)) {
    const end: OpticEnd = { kind: 'mpoOptic', optic: id };
    let gender: [ 'M' | 'F', 'M' | 'F'] | undefined;
    for (const o of rest) {
      const [k, v = ''] = o.split(/:(.*)/s);
      if (k === 'fec' && has(FECS, v)) end.fec = v;
      else if (k === 'pn' && /^[AB]:.+$/.test(v)) end.panel = { adapter: v[0] as 'A' | 'B', cord: v.slice(2) };
      else if (k === 'pg' && /^[MF]{2}$/.test(v)) gender = [v[0] as 'M' | 'F', v[1] as 'M' | 'F'];
      else return null;
    }
    if (gender) {
      if (!end.panel) return null;
      end.panel.cordGender = gender;
    }
    return end;
  }
  const [cord, ...opts] = rest;
  if (!cord) return null;
  const end: CassetteEnd = { kind: 'cassette', cassette: id, cord, equipment: GENERIC_PORT };
  const overrides: Record<number, string> = {};
  for (const o of opts) {
    const [k, v = ''] = o.split(/:(.*)/s);
    if (o === 'inv') end.mount = 'inverted';
    else if (o === 'BA') end.frontOrientation = 'B-A';
    else if (o === 'M' || o === 'F') end.rearGender = o;
    else if (has(FIBRES, o)) end.fibre = o;
    else if (has(POLISHES, o)) end.polish = o;
    else if (k === 'eq' && v) end.equipment = v;
    else if (k === 'fec' && has(FECS, v)) end.fec = v;
    else if (k === 'fp' && has(POLISHES, v)) end.frontPolish = v;
    else if (k === 'ports' && /^\d+(\.\d+)*$/.test(v)) end.patchedPorts = v.split('.').map(Number);
    else if (/^p\d+$/.test(k) && v) overrides[Number(k.slice(1))] = v;
    else return null;
  }
  if (Object.keys(overrides).length) end.cordOverrides = overrides;
  return end;
}

function decodeCable(s: string): CableConfig | null {
  const [trunk, ...opts] = s.split('~');
  if (!trunk) return null;
  const cable: CableConfig = { trunk };
  for (const o of opts) {
    if (has(FIBRES, o)) cable.fibre = o;
    else if (has(POLISHES, o)) cable.polish = o;
    else if (/^[MF]{2}$/.test(o)) cable.gender = [o[0] as 'M' | 'F', o[1] as 'M' | 'F'];
    else return null;
  }
  return cable;
}

const encodeFull = (c: LinkConfig) => `?a=${encodeEnd(c.left)}&t=${encodeCable(c.cable)}&b=${encodeEnd(c.right)}`;

// Compared by encoding, so key order and unset options do not matter.
const presetOf = (config: LinkConfig, presets: readonly Preset[]) =>
  presets.find((p) => encodeFull(p.config) === encodeFull(config));

export function encodeLink(config: LinkConfig, presets: readonly Preset[]): string {
  const preset = presetOf(config, presets);
  return preset ? `?p=${preset.id}` : encodeFull(config);
}

/** Old preset ids kept working after the 2026-12-07 connector-1-left change (reference §3-1). */
const RENAMED_PRESETS: Record<string, string> = {
  'mistake-sr4-breakout-standard-cords': 'mistake-sr4-breakout-aa-cords',
  'mistake-800g-dr8-breakout-standard-cords': 'mistake-800g-dr8-breakout-aa-cords',
};

/** The link in a query string, or null when it is missing or not usable. */
export function decodeLink(search: string, catalog: Catalog, presets: readonly Preset[]): LinkConfig | null {
  const q = new URLSearchParams(search);
  let config: LinkConfig | null = null;
  const p = q.get('p');
  if (p) {
    const id = RENAMED_PRESETS[p] ?? p;
    config = presets.find((x) => x.id === id)?.config ?? null;
  } else {
    const [a, t, b] = [q.get('a'), q.get('t'), q.get('b')];
    if (!a || !t || !b) return null;
    const left = decodeEnd(a, catalog);
    const cable = decodeCable(t);
    const right = decodeEnd(b, catalog);
    config = left && cable && right ? { left, cable, right } : null;
  }
  if (!config) return null;
  // Unknown parts make the engine throw: treat as unusable.
  try {
    evaluateLink(config, catalog);
  } catch {
    return null;
  }
  // A preset written out in full still shows as that preset.
  return presetOf(config, presets)?.config ?? config;
}

/** True when the query string tries to describe a link at all. */
export const asksForLink = (search: string) => ['p', 'a', 't', 'b'].some((k) => new URLSearchParams(search).has(k));
