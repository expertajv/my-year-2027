import type { Draft } from 'immer';
import { emptyDay, newId, type AppData, type RepeatItem, type TaskItem } from '../model';
import { addDays, fromISO } from './date';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const weekdayIndex = (iso: string) => (fromISO(iso).getDay() + 6) % 7;
export const describeDays = (days: number[]) => {
  const d = [...days].sort((a, b) => a - b).join('');
  if (d === '0123456') return 'Every day';
  if (d === '01234') return 'Weekdays';
  if (d === '56') return 'Weekends';
  return [...days].sort((a, b) => a - b).map((n) => DAY_NAMES[n]).join(', ');
};

const PREFIX = 'r-';
// The same on every device, so two devices filling in one day don't double it.
const taskId = (repeatId: string, iso: string) => `${PREFIX}${repeatId}-${iso}`;
export const isRepeated = (t: TaskItem) => t.id.startsWith(PREFIX);
export const repeatOf = (t: TaskItem, repeats: RepeatItem[]) => repeats.find((r) => t.id.startsWith(`${PREFIX}${r.id}-`));

type Source = Pick<AppData, 'days' | 'repeats' | 'repeatMade'>;
const NONE: TaskItem[] = [];
function due(d: Source, iso: string): TaskItem[] {
  if (!d.repeats.length) return NONE;
  const day = weekdayIndex(iso), placed = d.repeatMade[iso], tasks = d.days[iso]?.tasks ?? NONE;
  return d.repeats
    .filter((r) => r.days.includes(day) && r.from <= iso && (!r.until || iso <= r.until) && !placed?.[r.id])
    .map((r) => ({ id: taskId(r.id, iso), title: r.title, priority: r.priority, done: false }))
    .filter((t) => !tasks.some((x) => x.id === t.id));
}
/** A day's own tasks plus the repeating ones that fall on it. */
export function tasksOn(d: Source, iso: string): TaskItem[] {
  const own = d.days[iso]?.tasks ?? NONE, extra = due(d, iso);
  return extra.length ? [...own, ...extra] : own;
}
/** Write the day's repeating tasks into the day, before changing any task on it. */
export function settle(d: Draft<AppData>, iso: string) {
  const extra = due(d as AppData, iso);
  const day = (d.days[iso] ??= emptyDay());
  for (const t of extra) {
    day.tasks.push(t);
    const r = repeatOf(t, d.repeats)!;
    (d.repeatMade[iso] ??= {})[r.id] = true;
  }
  return day;
}

const dropOpen = (d: Draft<AppData>, id: string, iso: string) => {
  const day = d.days[iso];
  if (day) day.tasks = day.tasks.filter((t) => t.id !== taskId(id, iso) || t.done);
};
/** Stops from today on. Days already gone keep what was on them. */
export function stopRepeat(d: Draft<AppData>, id: string, today: string) {
  const i = d.repeats.findIndex((r) => r.id === id);
  const r = d.repeats[i];
  if (!r) return;
  dropOpen(d, id, today);
  if (r.from >= today) d.repeats.splice(i, 1);
  else r.until = addDays(today, -1);
}
export function saveRepeat(d: Draft<AppData>, next: Pick<RepeatItem, 'title' | 'priority' | 'days'>, from: string, today: string, old?: RepeatItem) {
  const found = old && d.repeats.find((r) => r.id === old.id);
  if (found && (found.from >= today || String(found.days) === String(next.days))) {
    Object.assign(found, next);
    const placed = d.days[today]?.tasks.find((t) => t.id === taskId(found.id, today) && !t.done);
    if (placed) { placed.title = next.title; placed.priority = next.priority; }
    return;
  }
  // New days start today, so the past isn't rewritten.
  const doneToday = found && d.days[today]?.tasks.some((t) => t.id === taskId(found.id, today) && t.done);
  if (found) stopRepeat(d, found.id, today);
  d.repeats.push({ id: newId(), ...next, from: doneToday ? addDays(today, 1) : from, until: null });
}
