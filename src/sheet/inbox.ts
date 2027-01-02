// Requests written in the sheet's Inbox tab, by the person or an assistant of
// theirs. They can add, tick, untick and move tasks. Nothing can be deleted.
import { PRIORITIES, type AppData, type Priority, type TaskItem } from '../model';
import { addDays, mediumDate } from '../lib/date';
import { settle, tasksOn } from '../lib/repeats';
import { update, useStore } from '../store';

export interface Ask { id: string; action: string; task: string; date: string; priority: string }

const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
/** Exact dates only: "tomorrow" would mean a different day by the time it's read. */
function readDate(s: string): string | null {
  const [, y, m, d] = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) ?? [];
  const [, d2, m2, y2] = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) ?? [];
  const p = y ? [y, m!, d!] : y2 ? [y2, m2!, d2!] : null;
  if (!p) return null;
  const iso = `${p[0]}-${p[1]!.padStart(2, '0')}-${p[2]!.padStart(2, '0')}`;
  const t = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso && iso >= '2020' && iso < '2101' ? iso : null;
}
const WORDS: Record<string, string> = { add: 'add', 'add task': 'add', new: 'add', done: 'done', complete: 'done', completed: 'done', 'not done': 'undo', undo: 'undo', move: 'move' };

/** Near days first, so "done" means the task on today's list when there is one. */
function find(d: AppData, name: string, today: string, on: string | null, open: boolean | null) {
  const near = on ? [on] : [today, ...Array.from({ length: 14 }, (_, i) => [addDays(today, -i - 1), addDays(today, i + 1)]).flat()];
  for (const same of [(t: TaskItem) => clean(t.title) === name, (t: TaskItem) => name.length > 2 && clean(t.title).includes(name)]) {
    for (const iso of near) {
      const hits = tasksOn(d, iso).filter((t) => same(t) && (open === null || t.done !== open));
      if (hits.length > 1) return 'many' as const;
      if (hits[0]) return { iso, task: hits[0] };
    }
  }
  return null;
}

/** Does one request and says what happened, for the sheet's Status column. */
export function answer(ask: Ask, today: string): string {
  const action = WORDS[clean(ask.action)];
  const title = ask.task.trim().replace(/\s+/g, ' ').slice(0, 400);
  const on = ask.date.trim() ? readDate(ask.date.trim()) : null;
  if (!action) return 'Not understood. Action can be Add, Done, Not done or Move';
  if (!title) return 'No task written';
  if (ask.date.trim() && !on) return 'Date not understood. Write it like 2027-01-31';
  const day = (iso: string) => (iso === today ? 'today' : mediumDate(iso));

  if (action === 'add') {
    const id = `k-${ask.id}`, iso = on ?? today;
    const priority: Priority = PRIORITIES.find((p) => p === clean(ask.priority)) ?? 'medium';
    const { days, later } = useStore.getState().data;
    if (later.some((t) => t.id === id) || Object.values(days).some((x) => x.tasks.some((t) => t.id === id))) return 'Added';
    update((d) => { settle(d, iso).tasks.push({ id, title, priority, done: false }); });
    return `Added for ${day(iso)}`;
  }
  const data = useStore.getState().data;
  const want = action === 'done' ? true : action === 'undo' ? false : null;
  const hit = find(data, clean(title), today, action === 'move' ? null : on, want);
  if (hit === 'many') return 'More than one task matches. Write its full name, or add its date';
  if (!hit) {
    const already = want !== null && find(data, clean(title), today, on, null);
    return already && already !== 'many' ? (want ? 'Already done' : 'Already not done') : 'No task by that name';
  }
  if (action === 'move') {
    if (!on) return 'Move needs a date, like 2027-01-31';
    if (hit.iso === on) return `Already on ${day(on)}`;
    update((d) => {
      const from = settle(d, hit.iso);
      const t = from.tasks.find((x) => x.id === hit.task.id);
      if (!t) return;
      from.tasks = from.tasks.filter((x) => x.id !== t.id);
      // A repeating task belongs to its day, so the moved one becomes its own.
      settle(d, on).tasks.push({ ...t, id: t.id.startsWith('r-') ? `k-${ask.id}` : t.id });
    });
    return `Moved to ${day(on)}`;
  }
  update((d) => { const t = settle(d, hit.iso).tasks.find((x) => x.id === hit.task.id); if (t) t.done = want!; });
  return `${want ? 'Done' : 'Marked not done'}, ${day(hit.iso)}`;
}
