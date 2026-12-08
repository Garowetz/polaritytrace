import type { CassetteDef, OpticDef } from '../engine';
import type { ResolvedEnd, ResolvedLink } from '../engine/resolve';

// A file name for a saved picture or PDF, built from the parts in the link,
// read left to right: End A, the MPO cable, End B. Short part names keep it
// readable, e.g. "100G SR4, Type B trunk 8F MM, U1 cassette 8F, A-to-B cords, 10G SR".

/** Longest name before the extension; most file systems allow 255. */
export const MAX_NAME = 150;

/** Drops characters Windows, macOS or phones refuse in file names, and tidies spaces. */
export function fileSafe(text: string): string {
  return text
    .replace(/×/g, 'x')
    .replace(/[·•]/g, ' ')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
}

/** "Universal cassette (U1), 8F" → "U1 cassette 8F"; "Type A cassette" → "Type A cassette 12F". */
export function moduleShort(def: CassetteDef): string {
  const code = def.label.match(/\((U\d|B\d|AF)\)/)?.[1];
  const base = code ? `${code} cassette` : def.label.replace(/\s*\(.*?\)/g, '').split(',')[0];
  return `${base} ${def.litPositions.length}F`;
}

/** "800G DR8 / 2×DR4 · MPO-16" → "800G DR8"; generic equipment ports are left out. */
function opticShort(def: OpticDef): string | null {
  if (def.id.startsWith('generic-mpo')) return 'MPO equipment port';
  if (def.id.startsWith('generic')) return null;
  return def.label.split(/ · | \/ /)[0];
}

/** "A-to-B (standard)" → "A-to-B"; "CS-to-LC, A-to-B (standard)" → "CS-to-LC A-to-B". */
const cordShort = (label: string) => label.replace(/\s*\(.*?\)/g, '').replace(/,/g, '');

/** The parts of one end, from the equipment inwards to the cable. */
function endParts(end: ResolvedEnd): string[] {
  if (end.kind === 'mpoOptic') {
    const optic = opticShort(end.def);
    const parts = optic ? [optic] : [];
    if (end.panel) {
      parts.push(`${end.panel.cord.label.split(' trunk')[0]} MPO cord`);
      parts.push(end.panel.adapter === 'B' ? 'key up-up panel' : 'key up-down panel');
    }
    return parts;
  }
  const module = moduleShort(end.def);
  if (end.bare) return [module];
  const cords = [...new Set([...end.patched].map((p) => end.cordFor(p).label))];
  const cord = cords.length === 1 ? `${cordShort(cords[0])} cords` : 'mixed cords';
  const optic = opticShort(end.equipment);
  return [...(optic ? [optic] : []), cord, module];
}

/** The configuration as a file name, without the extension. */
export function linkFileName(link: ResolvedLink): string {
  const fibre = link.fibre === 'SMF' ? 'SM' : 'MM';
  const trunk = `${link.trunk.label.split(',')[0]} ${link.trunk.litPositions.length}F ${fibre}`;
  const parts = [...endParts(link.left), trunk, ...endParts(link.right).reverse()].map(fileSafe).filter(Boolean);
  let name = parts.join(', ');
  // Too long: keep whole parts from the start, then mark the cut.
  while (name.length > MAX_NAME && parts.length > 1) {
    parts.pop();
    name = `${parts.join(', ')}, etc`;
  }
  return name || 'Polarity Trace';
}
