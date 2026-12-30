import type { AppData, HabitItem, HabitSource } from '../model';
import { addDays, weekDays, weekStart } from './date';

export const SOURCE_LABEL: Record<HabitSource, string> = {
  tick: 'I tick it myself', training: 'When I log training', water: 'When I hit my water target', sleep: 'When I hit my sleep target',
  reading: 'When I hit my reading target', steps: 'When I hit my steps target', journal: 'When I write my line for the day',
};
export const often = (n: number) => (n === 7 ? 'Every day' : n === 1 ? 'Once a week' : `${n} times a week`);

export function kept(d: AppData, h: HabitItem, iso: string): boolean {
  if (h.source === 'tick') return !!d.habitLog[iso]?.[h.id];
  const day = d.days[iso];
  if (!day) return false;
  if (h.source === 'journal') return day.journal.trim() !== '';
  if (h.source === 'training') return day.trackers.training > 0;
  const target = d.settings.targets[h.source];
  return target > 0 && day.trackers[h.source] >= target;
}

export interface Streak { now: number; best: number; unit: 'day' | 'week' }
/**
 * Daily habits count days in a row. Others count weeks in a row that reached
 * the goal. A day or week still in progress never breaks a streak.
 */
export function streak(d: AppData, h: HabitItem, today: string): Streak {
  const first = [...Object.keys(d.days), ...Object.keys(d.habitLog)].reduce((a, b) => (b < a ? b : a), today);
  const daily = h.perWeek === 7;
  let run = 0, best = 0;
  if (daily) {
    for (let iso = first; iso <= today; iso = addDays(iso, 1)) {
      if (kept(d, h, iso)) best = Math.max(best, ++run);
      else if (iso !== today) run = 0;
    }
  } else {
    const thisWeek = weekStart(today);
    for (let monday = weekStart(first); monday <= thisWeek; monday = addDays(monday, 7)) {
      if (weekDays(monday).filter((iso) => iso <= today && kept(d, h, iso)).length >= h.perWeek) best = Math.max(best, ++run);
      else if (monday !== thisWeek) run = 0;
    }
  }
  return { now: run, best, unit: daily ? 'day' : 'week' };
}
