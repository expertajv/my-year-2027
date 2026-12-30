// The one store. Components read with useData() and write with update().
import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import { AppDataSchema, emptyDay, emptyWeek, type AppData, type DayData, type WeekData } from './model';
import { createSeed } from './data/seed';
import { toISO } from './lib/date';
import { settle, tasksOn } from './lib/repeats';
import { useMemo } from 'react';

export const STORAGE_KEY = 'my-year-planner';
export const RESCUE_KEY = `${STORAGE_KEY}-unreadable`;

const parse = (raw: string): AppData | null => {
  try {
    const result = AppDataSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

// Set while the planner still holds untouched starting data, so signing in on a
// new device can safely take the synced planner instead.
const FRESH_KEY = `${STORAGE_KEY}-fresh`;
export const isFresh = () => localStorage.getItem(FRESH_KEY) === '1';
const listeners = new Set<() => void>();
export const onLocalChange = (run: () => void) => { listeners.add(run); };

let rescued = false;
function load(): AppData {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = parse(raw);
      if (data) return data;
      localStorage.setItem(RESCUE_KEY, raw); // keep the damaged copy rather than write over it
      rescued = true;
    }
  } catch {
    /* storage is blocked; the save banner reports it */
  }
  try { if (!raw) localStorage.setItem(FRESH_KEY, '1'); } catch { /* same */ }
  return createSeed(toISO(new Date()));
}

interface Store { data: AppData; saveFailed: boolean; rescued: boolean }
export const useStore = create<Store>(() => ({ data: load(), saveFailed: false, rescued }));

function save(data: AppData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    if (useStore.getState().saveFailed) useStore.setState({ saveFailed: false });
  } catch {
    useStore.setState({ saveFailed: true });
  }
}
save(useStore.getState().data);

function changed() {
  localStorage.removeItem(FRESH_KEY);
  listeners.forEach((run) => run());
}
export function update(recipe: (d: Draft<AppData>) => void) {
  const data = produce(useStore.getState().data, (d) => { recipe(d); });
  useStore.setState({ data });
  save(data);
  changed();
}
/** `mine` is false when the new data came from sync rather than from the person. */
export function replaceAll(data: AppData, mine = true) {
  useStore.setState({ data });
  save(data);
  if (mine) changed();
  else localStorage.removeItem(FRESH_KEY);
}
/** After signing out: leave nothing personal in this browser. */
export function clearLocal() {
  localStorage.setItem(FRESH_KEY, '1');
  const data = createSeed(toISO(new Date()));
  useStore.setState({ data });
  save(data);
}
export const resetToSeed = () => replaceAll(createSeed(toISO(new Date())));
export const useData = <T,>(pick: (d: AppData) => T) => useStore((s) => pick(s.data));

// A second open tab picks up changes instead of later writing old data over them.
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue) return;
  const data = parse(e.newValue);
  if (data) useStore.setState({ data });
});

const EMPTY_DAY = emptyDay();
const EMPTY_WEEK = emptyWeek();
export const useDay = (iso: string): DayData => useData((d) => d.days[iso] ?? EMPTY_DAY);
export const useWeek = (monday: string): WeekData => useData((d) => d.weeks[monday] ?? EMPTY_WEEK);
export const updateDay = (iso: string, recipe: (day: Draft<DayData>, d: Draft<AppData>) => void) =>
  update((d) => recipe((d.days[iso] ??= emptyDay()), d));
/** A day's tasks, including repeating ones that fall on it. */
export function useTasks(iso: string) {
  const day = useData((d) => d.days[iso]);
  const repeats = useData((d) => d.repeats);
  const made = useData((d) => d.repeatMade[iso]);
  return useMemo(() => tasksOn({ days: day ? { [iso]: day } : {}, repeats, repeatMade: made ? { [iso]: made } : {} }, iso), [iso, day, repeats, made]);
}
export const updateTasks = (iso: string, recipe: (day: Draft<DayData>, d: Draft<AppData>) => void) =>
  update((d) => recipe(settle(d, iso), d));
export const updateWeek = (monday: string, recipe: (week: Draft<WeekData>, d: Draft<AppData>) => void) =>
  update((d) => recipe((d.weeks[monday] ??= emptyWeek()), d));

export function readBackup(raw: string): { data: AppData; pictures?: unknown } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { error: 'That file is not valid JSON. Choose a file made with Export.' };
  }
  const result = AppDataSchema.safeParse(json);
  if (result.success) return { data: result.data, pictures: (json as { pictures?: unknown }).pictures };
  const issue = result.error.issues[0];
  const where = issue?.path.join(' › ');
  return { error: `That file does not match this planner${where ? ` (problem at ${where})` : ''}. Nothing was changed.` };
}

/** Remove an item by id, in place. */
export const removeById = (list: { id: string }[], id: string) => {
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list.splice(i, 1);
};
export const move = <T,>(list: T[], from: number, to: number) => {
  if (from < 0 || to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item!);
};
