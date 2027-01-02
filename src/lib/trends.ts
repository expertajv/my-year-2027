import { MOODS, type AppData } from '../model';
import { addDays, daysBetween, longDate, monthOf, monthYear, shortDate, weekStart, yearMonths } from './date';
import { spendingIn, sum } from './spending';

export const RANGES = ['30d', '12w', 'year'] as const;
export type Range = (typeof RANGES)[number];
export const MEASURES = ['sleep', 'mood', 'training', 'spending', 'water', 'reading', 'steps'] as const;
export type Measure = (typeof MEASURES)[number];
/** One column of a chart. `value` is null when nothing was logged, which is not the same as zero. */
export interface Point { key: string; label: string; short: string; value: number | null; ahead: boolean }
export interface Trend { points: Point[]; /** Average, or the total for training and spending. */ overall: number | null; before: number | null; logged: number }

const span = (from: string, to: string) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const TOTALS: Measure[] = ['training', 'spending'];
/** These keep growing through the day, so today would pull an average down. */
const GROWS: Measure[] = ['water', 'reading', 'steps'];

function dayValue(d: AppData, m: Measure, iso: string): number | null {
  if (m === 'spending') {
    const list = d.expenses.filter((e) => e.date === iso);
    return list.length ? sum(list) : null;
  }
  const day = d.days[iso];
  if (!day) return null;
  if (m === 'mood') return day.mood ? MOODS.indexOf(day.mood) + 1 : null;
  return day.trackers[m] > 0 ? (m === 'training' ? 1 : day.trackers[m]) : null;
}

export function trend(d: AppData, m: Measure, range: Range, today: string): Trend {
  const total = TOTALS.includes(m);
  const combine = (days: string[]) => {
    const values = days.filter((iso) => iso <= today && !(GROWS.includes(m) && iso === today && days.length > 1)).map((iso) => dayValue(d, m, iso)).filter((v) => v !== null);
    return total ? (values.length ? Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100 : null) : avg(values);
  };
  let from: string;
  let groups: { days: string[]; label: string; short: string }[];
  if (range === 'year') {
    const months = yearMonths(Number(today.slice(0, 4)));
    from = `${months[0]}-01`;
    const all = span(from, `${today.slice(0, 4)}-12-31`);
    groups = months.map((k) => ({ days: all.filter((iso) => monthOf(iso) === k), label: monthYear(k), short: monthYear(k).slice(0, 1) }));
  } else if (range === '12w' || m === 'training') {
    // Training is counted in weeks, because its target is.
    const weeks = range === '12w' ? 12 : 5;
    from = addDays(weekStart(today), -7 * (weeks - 1));
    groups = Array.from({ length: weeks }, (_, i) => addDays(from, i * 7)).map((mon) => ({ days: span(mon, addDays(mon, 6)), label: `Week of ${shortDate(mon)}`, short: shortDate(mon) }));
  } else {
    from = addDays(today, -29);
    groups = span(from, today).map((iso) => ({ days: [iso], label: iso === today ? 'Today' : longDate(iso), short: shortDate(iso) }));
  }
  const points = groups.map((g) => {
    const key = g.days[0]!;
    // Month totals include amounts typed in without a date.
    const month = m === 'spending' && range === 'year' && key <= today ? sum(spendingIn(d, monthOf(key)).categories) : 0;
    return { key, label: g.label, short: g.short, ahead: key > today, value: month > 0 ? month : combine(g.days) };
  });
  const days = span(from, today);
  const overall = m === 'spending' && range === 'year' ? sum(points.map((p) => ({ amount: p.value ?? 0 }))) || null : combine(days);
  const before = range === 'year' ? null : combine(span(addDays(from, -days.length), addDays(from, -1)));
  return { points, overall, before, logged: days.filter((iso) => dayValue(d, m, iso) !== null && !(GROWS.includes(m) && iso === today)).length };
}

export interface Link { yes: number; no: number; yesDays: number; noDays: number }
export const ENOUGH = 3;
/** Average mood on days when something was true, beside days when it wasn't. */
export function moodWhen(d: AppData, from: string, today: string, test: (day: AppData['days'][string]) => boolean | null): Link {
  const yes: number[] = [], no: number[] = [];
  for (const iso of span(from, today)) {
    const day = d.days[iso];
    const hit = day?.mood ? test(day) : null;
    if (hit !== null) (hit ? yes : no).push(MOODS.indexOf(day!.mood!) + 1);
  }
  return { yes: avg(yes) ?? 0, no: avg(no) ?? 0, yesDays: yes.length, noDays: no.length };
}
export const rangeStart = (range: Range, today: string) =>
  range === 'year' ? `${today.slice(0, 4)}-01-01` : range === '12w' ? addDays(weekStart(today), -77) : addDays(today, -29);

/** Round gridline values from zero to just past the highest value. */
export function ticks(high: number): number[] {
  const raw = Math.max(high, 1) / 3;
  const size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((s) => s >= raw)!;
  return Array.from({ length: Math.ceil(high / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
}
