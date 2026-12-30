import type { AppData } from '../model';

type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isList = (v: Json): v is { id: string }[] => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string');

/** Same content, whatever order the keys are in (Postgres reorders them). */
export function same(a: Json, b: Json): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => same(a[k], b[k]));
  }
  return false;
}

/**
 * Combine two sets of edits made from the same starting point. A change on one
 * side always survives. If both sides changed the same small value, this device
 * wins; if both rewrote the same long text, both versions are kept. An item
 * deleted on one side but edited on the other is kept.
 */
export function merge3(base: Json, mine: Json, theirs: Json): Json {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;

  if (isList(mine) && isList(theirs) && (base === undefined || isList(base))) {
    const at = (list: { id: string }[]) => new Map(list.map((x) => [x.id, x]));
    const b = at((base as { id: string }[] | undefined) ?? []), m = at(mine), t = at(theirs);
    const orderOf = (list: { id: string }[]) => list.filter((x) => b.has(x.id) && m.has(x.id) && t.has(x.id)).map((x) => x.id);
    const iMoved = !same(orderOf(mine), orderOf((base as { id: string }[]) ?? []));
    const [first, second] = iMoved ? [mine, theirs] : [theirs, mine];
    const ids = [...new Set([...first, ...second].map((x) => x.id))];
    return ids.map((id) => merge3(b.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined);
  }
  if (isObj(mine) && isObj(theirs)) {
    const from = isObj(base) ? base : {};
    const out: Obj = {};
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const v = merge3(from[k], mine[k], theirs[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  // Both devices made this item separately: a tick on either one counts.
  if (base === undefined && typeof mine === 'boolean' && typeof theirs === 'boolean') return mine || theirs;
  if (typeof mine === 'string' && typeof theirs === 'string' && (mine.includes('\n') || theirs.includes('\n') || mine.length > 120)) {
    if (mine.includes(theirs)) return mine;
    if (theirs.includes(mine)) return theirs;
    return `${mine}\n\n[From your other device]\n${theirs}`;
  }
  return mine;
}

/** The planner cut into the rows it is stored as. */
export function toParts(data: AppData): Record<string, Json> {
  const { version: _version, days, weeks, ...rest } = data;
  const parts: Record<string, Json> = { ...rest };
  for (const [k, v] of Object.entries(days)) parts[`day:${k}`] = v;
  for (const [k, v] of Object.entries(weeks)) parts[`week:${k}`] = v;
  return parts;
}
export function fromParts(parts: Record<string, Json>): unknown {
  const out: Obj = { version: 1, days: {}, weeks: {} };
  for (const [part, value] of Object.entries(parts)) {
    if (value === undefined || value === null) continue;
    const [kind, date] = part.split(':');
    if (date) (out[`${kind}s`] as Obj)[date] = value;
    else out[part] = value;
  }
  return out;
}
/** Merging two full lists can go over a limit the planner has. */
export function trimPart(part: string, value: Json): Json {
  if (part.startsWith('week:') && isObj(value) && Array.isArray(value.goals)) return { ...value, goals: value.goals.slice(0, 5) };
  if (part === 'monthFocus' && isObj(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 3) : v]));
  return value;
}
