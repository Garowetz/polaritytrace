import { GENERIC_PORT } from '../data/optics';
import { cassetteEnd, opticEnd } from '../data/presets';
import { NO_EQUIPMENT, type AdapterType, type CassetteEnd, type Catalog, type EndConfig, type Fibre, type LinkConfig, type OpticDef, type OpticEnd, type Side } from '../engine';

// What each picker offers, and how a choice changes the link. No polarity
// decisions here: the engine judges whatever the person builds.

export type PickerTarget = { what: 'part' | 'cord' | 'equipment'; side: Side } | { what: 'trunk' };

export const sideTitle = (s: Side) => (s === 'left' ? 'End A' : 'End B');

export const pickableCassettes = (c: Catalog) => c.cassettes.filter((x) => !x.fixtureOnly);
export const pickableMpoOptics = (c: Catalog) => c.optics.filter((o) => o.inV1 && o.mpo && !o.generic);
export const pickableEquipment = (c: Catalog) => c.optics.filter((o) => o.inV1 && !o.mpo);

/**
 * Only the parts for the link's fibre type: singlemode optics on a singlemode
 * link, multimode on multimode. Generic ports suit both. The part in use stays
 * listed (keep) even if it does not match, so the picker can still show it.
 */
export const forFibre = <T extends { id: string; fibre: Fibre | null }>(list: readonly T[], fibre: Fibre, keep?: string) =>
  list.filter((o) => o.fibre === null || o.fibre === fibre || o.id === keep);

/** The link's fibre type: the cable's, singlemode by default. */
export const linkFibre = (config: LinkConfig): Fibre => config.cable.fibre ?? 'SMF';

/** Every optic that can be picked, generic equipment ports left out. */
export const pickableOptics = (c: Catalog) => c.optics.filter((o) => o.inV1 && !o.generic);

/** Top speed in Gb/s, e.g. "40 or 100 Gb/s" is 100. */
export function opticSpeed(o: OpticDef): number {
  const nums = (o.speed.split('Gb/s')[0].match(/\d+/g) ?? []).map(Number);
  return nums.length ? Math.max(...nums) : 0;
}

// The shared optic list, by speed. Both the End card and the Plugged into card use it.
const SPEED_GROUPS: { title: string; max: number }[] = [
  { title: '10G and 25G', max: 25 },
  { title: '40G and 50G', max: 50 },
  { title: '100G', max: 100 },
  { title: '200G and 400G', max: 400 },
  { title: '800G', max: Infinity },
];

const FIBRE_ORDER = (f: Fibre | null) => (f === 'MMF' ? 0 : f === 'SMF' ? 1 : 2);

/**
 * All pickable optics grouped by speed. Within a group: multimode first, then
 * singlemode; duplex LC before MPO; then data order. Empty groups are left out,
 * so a fibre filter can drop optics without leaving empty headings.
 */
export function opticGroups(optics: readonly OpticDef[]): { title: string; optics: OpticDef[] }[] {
  const order = new Map(optics.map((o, i) => [o.id, i]));
  return SPEED_GROUPS.map((g, i) => ({
    title: g.title,
    optics: optics
      .filter((o) => opticSpeed(o) <= g.max && (i === 0 || opticSpeed(o) > SPEED_GROUPS[i - 1].max))
      .sort(
        (x, y) =>
          FIBRE_ORDER(x.fibre) - FIBRE_ORDER(y.fibre) ||
          Number(Boolean(x.mpo)) - Number(Boolean(y.mpo)) ||
          order.get(x.id)! - order.get(y.id)!,
      ),
  })).filter((g) => g.optics.length > 0);
}

/** Where an optic is being picked: in place of a module, on a module's patch cords, or behind an adapter panel. */
export type OpticSpot = 'end' | 'module' | 'panel';

/** Why this optic cannot go here, in plain words, or undefined if it can. */
export function opticMisfit(o: OpticDef, spot: OpticSpot): string | undefined {
  if (o.mpo && spot === 'module')
    return 'MPO optic: it plugs straight into the MPO cable, not into a module. Tap Module and pick it there, in place of the module.';
  if (!o.mpo && spot === 'end')
    return 'Duplex LC optic: it needs a module and patch cords. Pick a module, then choose this optic under Plugged into.';
  if (!o.mpo && spot === 'panel') return 'Duplex LC optic: it cannot take an MPO patch cord. Use a module instead of the adapter panel.';
  return undefined;
}

const equipmentConnector = (c: Catalog, id: string) => c.optics.find((o) => o.id === id)?.connector ?? 'LC';

/** Tile ids for the two adapter panels in the End picker. */
export const PANEL_TILE: Record<AdapterType, string> = { A: 'panel:A', B: 'panel:B' };
const panelAdapter = (id: string): AdapterType | null => (id === PANEL_TILE.A ? 'A' : id === PANEL_TILE.B ? 'B' : null);

/** MPO patch cords that fit this optic: cable definitions of the optic's footprint. */
export function panelCordsFor(c: Catalog, optic: string) {
  const fp = equipmentConnector(c, optic);
  return c.trunks.filter((t) => t.footprint === fp);
}

/**
 * Keep the patch cord if it fits the optic, else one of the same type (Type A
 * for a new panel, owner's choice 2026-11-27), at the trunk's fibre count when
 * it can be.
 */
export function fitPanelCord(c: Catalog, current: string | undefined, optic: string, trunk: string): string {
  const fits = panelCordsFor(c, optic);
  const was = c.trunks.find((t) => t.id === current);
  if (was && fits.includes(was)) return was.id;
  const polarity = was?.polarity ?? 'A';
  const cable = c.trunks.find((t) => t.id === trunk);
  const lit = was?.litPositions.length ?? cable?.litPositions.length;
  const same = fits.filter((t) => t.polarity === polarity);
  return (same.find((t) => t.litPositions.length === lit) ?? same[0] ?? fits[0])?.id ?? 'trunk-a-12';
}

/** The generic MPO equipment port that uses every fibre of this patch cord. */
export function genericMpoFor(c: Catalog, cord: string) {
  const t = c.trunks.find((x) => x.id === cord);
  if (!t) return undefined;
  return c.optics.find((o) => o.generic && o.mpo && o.connector === t.footprint && o.mpo.lanes.length * 2 === t.litPositions.length);
}

const isGeneric = (c: Catalog, id: string) => Boolean(c.optics.find((o) => o.id === id)?.generic);

/** An MPO optic that fits the cable, for a panel chosen in place of a module. */
function opticForCable(c: Catalog, config: LinkConfig): string {
  const trunk = c.trunks.find((t) => t.id === config.cable.trunk);
  const fibre = config.cable.fibre ?? 'SMF';
  const optics = pickableMpoOptics(c);
  return (
    optics.find((o) => o.connector === trunk?.footprint && o.fibre === fibre) ??
    optics.find((o) => o.connector === trunk?.footprint) ??
    optics[0]
  ).id;
}

/** Cords whose ends fit this cassette front and this equipment. */
export function cordsFor(c: Catalog, cassette: string, equipment: string) {
  const front = c.cassettes.find((x) => x.id === cassette)?.frontConnector ?? 'LC';
  return c.cords.filter((x) => x.ends.cassette === front && x.ends.equipment === equipmentConnector(c, equipment));
}

/** Keep the current cord if it fits, else the fitting cord of the same kind (standard or A-to-A). */
export function fitCord(c: Catalog, current: string | undefined, cassette: string, equipment: string): string {
  const fits = cordsFor(c, cassette, equipment);
  if (current && fits.some((x) => x.id === current)) return current;
  const was = c.cords.find((x) => x.id === current);
  return (fits.find((x) => x.standard === (was?.standard ?? true)) ?? fits[0])?.id ?? 'lc-ab';
}

function fibreOf(c: Catalog, end: EndConfig): Fibre | null {
  const id = end.kind === 'mpoOptic' ? end.optic : end.equipment;
  return c.optics.find((o) => o.id === id)?.fibre ?? null;
}

/** Changing an end: an optic that needs a fibre type moves the cable to it. */
function withEnd(c: Catalog, config: LinkConfig, side: Side, end: EndConfig): LinkConfig {
  const next: LinkConfig = { ...config, [side]: end };
  const f = fibreOf(c, end);
  if (f && f !== (config.cable.fibre ?? 'SMF')) next.cable = { ...config.cable, fibre: f, polish: undefined };
  return next;
}

/** The same kind of optic for the other fibre type: same connector, speed and lane count. */
function counterpart(c: Catalog, id: string, fibre: Fibre) {
  const o = c.optics.find((x) => x.id === id);
  if (!o) return undefined;
  return c.optics.find(
    (x) => x.inV1 && !x.generic && x.fibre === fibre && x.connector === o.connector && x.speed === o.speed && (x.mpo?.lanes.length ?? 0) === (o.mpo?.lanes.length ?? 0),
  );
}

/**
 * Switching the whole link between singlemode and multimode. The cable takes
 * its usual polish, and any optic of the other fibre type is swapped for the
 * same kind of optic in the new type (10G SR ↔ 10G LR), or for a generic port
 * when there is none. A direct MPO optic with no counterpart stays as it is,
 * and the check says why it does not work.
 */
export function setFibre(c: Catalog, config: LinkConfig, fibre: Fibre): LinkConfig {
  const wrong = (id: string) => {
    const f = c.optics.find((o) => o.id === id)?.fibre;
    return Boolean(f && f !== fibre);
  };
  const swapEnd = (end: EndConfig): EndConfig => {
    if (end.kind === 'cassette') {
      const { fibre: _own, ...rest } = end;
      if (end.equipment === NO_EQUIPMENT || !wrong(end.equipment)) return rest;
      const equipment = counterpart(c, end.equipment, fibre)?.id ?? GENERIC_PORT;
      const { patchedPorts: _all, ...fresh } = rest;
      return { ...fresh, equipment, cord: fitCord(c, end.cord, end.cassette, equipment) };
    }
    if (!wrong(end.optic)) return end;
    const same = counterpart(c, end.optic, fibre);
    if (end.panel) {
      const optic = same?.id ?? genericMpoFor(c, end.panel.cord)?.id;
      if (!optic) return end;
      const { fec: _fec, ...rest } = end;
      return { ...rest, optic, panel: { ...end.panel, cord: fitPanelCord(c, end.panel.cord, optic, config.cable.trunk) } };
    }
    const connector = c.optics.find((o) => o.id === end.optic)?.connector;
    const alt = same ?? pickableMpoOptics(c).find((o) => o.fibre === fibre && o.connector === connector);
    return alt ? opticEnd(alt.id) : end;
  };
  return {
    ...config,
    left: swapEnd(config.left),
    right: swapEnd(config.right),
    cable: { ...config.cable, fibre, polish: undefined },
  };
}

/** The id the picker should show as selected. */
export function selectedId(config: LinkConfig, t: PickerTarget): string {
  if (t.what === 'trunk') return config.cable.trunk;
  const end = config[t.side];
  if (t.what === 'part') return end.kind === 'cassette' ? end.cassette : end.panel ? PANEL_TILE[end.panel.adapter] : end.optic;
  if (end.kind === 'mpoOptic') return end.panel ? (t.what === 'cord' ? end.panel.cord : end.optic) : '';
  return t.what === 'cord' ? end.cord : end.equipment;
}

export function applyChoice(c: Catalog, config: LinkConfig, t: PickerTarget, id: string): LinkConfig {
  if (t.what === 'trunk') {
    // An equipment port straight on the cable follows the cable's size.
    const resize = (end: EndConfig): EndConfig =>
      end.kind === 'mpoOptic' && !end.panel && isGeneric(c, end.optic) ? { ...end, optic: genericMpoFor(c, id)?.id ?? end.optic } : end;
    return { ...config, left: resize(config.left), right: resize(config.right), cable: { ...config.cable, trunk: id } };
  }
  const end = config[t.side];
  const adapter = panelAdapter(id);
  if (t.what === 'part' && adapter) {
    // An adapter panel: keep the optic and patch cord if there already are some.
    let optic = end.kind === 'mpoOptic' ? end.optic : opticForCable(c, config);
    const cord = fitPanelCord(c, end.kind === 'mpoOptic' ? end.panel?.cord : undefined, optic, config.cable.trunk);
    // In place of a module, start with the generic port so every channel shows.
    if (end.kind !== 'mpoOptic') optic = genericMpoFor(c, cord)?.id ?? optic;
    const keep: Partial<OpticEnd> = end.kind === 'mpoOptic' && end.fec ? { fec: end.fec } : {};
    const gender = end.kind === 'mpoOptic' && end.panel?.cordGender ? { cordGender: end.panel.cordGender } : {};
    return withEnd(c, config, t.side, opticEnd(optic, { ...keep, panel: { adapter, cord, ...gender } }));
  }
  if (end.kind === 'mpoOptic' && end.panel && t.what !== 'part') {
    if (t.what === 'cord') {
      // A generic port follows the cord's size, so every fibre stays a channel.
      const optic = isGeneric(c, end.optic) ? (genericMpoFor(c, id)?.id ?? end.optic) : end.optic;
      return { ...config, [t.side]: { ...end, optic, panel: { ...end.panel, cord: id } } };
    }
    // A new optic behind the panel: the patch cord follows its footprint.
    const panel = { ...end.panel, cord: fitPanelCord(c, end.panel.cord, id, config.cable.trunk) };
    return withEnd(c, config, t.side, opticEnd(id, { panel }));
  }
  if (t.what === 'part') {
    if (c.optics.some((o) => o.id === id)) return withEnd(c, config, t.side, opticEnd(id));
    const prev: Partial<CassetteEnd> = end.kind === 'cassette' ? end : {};
    const equipment = prev.equipment ?? GENERIC_PORT;
    const keep = { ...(prev.mount ? { mount: prev.mount } : {}), ...(prev.frontPolish ? { frontPolish: prev.frontPolish } : {}) };
    const next = cassetteEnd(id, fitCord(c, prev.cord, id, equipment), { equipment, ...keep });
    return withEnd(c, config, t.side, next);
  }
  if (end.kind !== 'cassette') return config;
  if (t.what === 'cord') return { ...config, [t.side]: { ...end, cord: id } };
  // New equipment: every port patched again, and a cord that fits it.
  const { patchedPorts: _all, ...rest } = end;
  // Nothing plugged in: keep the cord so it comes back if equipment is picked again.
  if (id === NO_EQUIPMENT) return { ...config, [t.side]: { ...rest, equipment: id } };
  return withEnd(c, config, t.side, { ...rest, equipment: id, cord: fitCord(c, end.cord, end.cassette, id) });
}
