// Requests written in the sheet's Inbox tab, by the person or an assistant of
// theirs. They can add, tick, untick and move tasks, add expenses, and fill in the day's
// trackers, habits and mood. Nothing can be deleted.
import { emptyDay, MOODS, PRIORITIES, type AppData, type Priority, type TaskItem } from '../model';
import { addDays, mediumDate, monthOf } from '../lib/date';
import { num, rupees } from '../lib/format';
import { SOURCE_LABEL } from '../lib/habits';
import { spendingIn } from '../lib/spending';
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
const WORDS: Record<string, string> = { add: 'add', 'add task': 'add', new: 'add', done: 'done', complete: 'done', completed: 'done', 'not done': 'undo', undo: 'undo', move: 'move',
  spent: 'spent', spend: 'spent', expense: 'spent', water: 'water', sleep: 'sleep', reading: 'reading', read: 'reading', steps: 'steps', training: 'training', train: 'training', trained: 'training', mood: 'mood',
  habit: 'habit', 'habit done': 'habit', 'habit not done': 'unhabit',
};
const TRACK = { water: { max: 50, whole: true, unit: 'glasses', also: /^(glass(es)?)?$/i }, sleep: { max: 24, whole: false, unit: 'hours', also: /^(h|hrs?|hours?)?$/i }, reading: { max: 1440, whole: true, unit: 'minutes', also: /^(m|mins?|minutes?)?$/i }, steps: { max: 200000, whole: true, unit: 'steps', also: /^(steps?)?$/i } } as const;

/** "250 Food: lunch" or "Food ₹1,200". */
function readExpense(s: string) {
  const m = s.match(/(?<![\d.,])(?:₹|\brs\.?|\binr)?\s*(?<![\d.,])(\d[\d,]*(?:\.\d{1,2})?)(?!\d|[.,]\d)\s*(?:₹|rs\b\.?|rupees?\b|inr\b)?(?:\s*\/-)?(?![a-z])/i);
  if (!m) return null;
  const amount = Number(m[1]!.replace(/,/g, ''));
  const rest = `${s.slice(0, m.index)} ${s.slice(m.index! + m[0].length)}`.replace(/\s+/g, ' ').trim().replace(/^(on|for|in)\s+/i, '').replace(/^[:,–-]\s*/, '');
  const [, category = '', note = ''] = rest.match(/^(.*?)(?:\s*[:,–]\s*|\s+-\s+)(.*)$/) ?? [, rest, ''];
  // "2k", "2 lakh" or a second number beside the first: better to ask than to save a wrong amount.
  if (/\d/.test(category) || /^(k|thousand|hazaa?r|lakhs?|lacs?|crores?|cr|hundred)\b/i.test(category)) return null;
  return amount >= 1 && amount <= 1e9 ? { amount, category: category.trim().slice(0, 60), note: note.trim().slice(0, 400) } : null;
}
const readHours = (s: string) => {
  const m = s.match(/^(\d{1,2})\s*h(?:ours?|rs?)?\s*(\d{1,2})\s*m/i);
  return m ? Number(m[1]) + Math.round((Number(m[2]) / 60) * 100) / 100 : null;
};
const findHabit = (d: AppData, name: string) => {
  const exact = d.habits.find((h) => clean(h.title) === name);
  const near = name.length > 2 ? d.habits.filter((h) => clean(h.title).includes(name)) : [];
  return exact ?? (near.length === 1 ? near[0] : undefined);
};
function tickHabit(title: string, on: boolean, iso: string, day: string): string | null {
  const h = findHabit(useStore.getState().data, clean(title));
  if (!h) return null;
  if (h.source !== 'tick') return `“${h.title}” ticks itself: ${SOURCE_LABEL[h.source].toLowerCase()}`;
  update((d) => { if (on) (d.habitLog[iso] ??= {})[h.id] = true; else delete d.habitLog[iso]?.[h.id]; });
  return `Habit ${on ? 'done' : 'not done'}: ${h.title}, ${day}`;
}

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
  if (!action) return 'Not understood. Action can be Add, Done, Not done, Move, Spent, Water, Sleep, Reading, Steps, Training, Mood, Habit or Habit not done';
  if (!title && action !== 'training') return 'The Task column is empty';
  if (ask.date.trim() && !on) return 'Date not understood. Write it like 2027-01-31';
  const day = (iso: string) => (iso === today ? 'today' : mediumDate(iso));

  const LOGS = ['spent', 'water', 'sleep', 'reading', 'steps', 'training', 'mood', 'habit', 'unhabit'];
  if (LOGS.includes(action)) {
    const iso = on ?? today;
    if (iso > today) return 'That day hasn’t happened yet';
    if (action === 'spent') {
      const x = readExpense(title);
      if (!x) return 'Write the amount and category, like 250 Food: lunch';
      const d0 = useStore.getState().data, id = `k-${ask.id}`, month = monthOf(iso);
      const names = spendingIn(d0, month).categories.map((c) => c.name);
      const close = names.filter((n) => x.category.length > 2 && (clean(n).includes(clean(x.category)) || clean(x.category).split(' ').includes(clean(n))));
      const category = names.find((n) => clean(n) === clean(x.category)) ?? (close.length === 1 ? close[0]! : x.category ? x.category.charAt(0).toUpperCase() + x.category.slice(1) : 'Other');
      // The ID makes a repeat of the same row, or a second device, count once.
      if (!d0.expenses.some((e) => e.id === id)) update((d) => { d.expenses.push({ id, date: iso, category, amount: x.amount, note: x.note }); });
      const total = spendingIn(useStore.getState().data, month).categories.find((c) => clean(c.name) === clean(category))!.amount;
      return `Added ${rupees(x.amount)} to ${category}${names.includes(category) ? '' : ' (new category)'}, ${day(iso)}. ${category} is ${rupees(total)} that month`;
    }
    if (action === 'habit' || action === 'unhabit') return tickHabit(title, action === 'habit', iso, day(iso)) ?? 'No habit by that name';
    if (action === 'mood') {
      const mood = MOODS.find((m) => m === clean(title));
      if (!mood) return 'Mood can be Rough, Low, Okay, Good or Great';
      update((d) => { (d.days[iso] ??= emptyDay()).mood = mood; });
      return `Mood set to ${mood}, ${day(iso)}`;
    }
    if (action === 'training') {
      const no = /^(no|0|not done|false)$/i.test(title);
      update((d) => { (d.days[iso] ??= emptyDay()).trackers.training = no ? 0 : 1; });
      return `Training ${no ? 'cleared' : 'logged'}, ${day(iso)}`;
    }
    const k = action as keyof typeof TRACK, t = TRACK[k];
    const plain = title.match(/^(\d[\d,]*(?:\.\d+)?)\s*([a-z]*)$/i);
    const n = (k === 'sleep' ? readHours(title) : null) ?? (plain && t.also.test(plain[2]!) ? Number(plain[1]!.replace(/,/g, '')) : null);
    if (n === null || n > t.max || (t.whole && !Number.isInteger(n))) return `Write the day’s total ${t.unit} as a number, like ${{ water: 6, sleep: 7.5, reading: 20, steps: 8000 }[k]}`;
    const was = useStore.getState().data.days[iso]?.trackers[k] ?? 0;
    update((d) => { (d.days[iso] ??= emptyDay()).trackers[k] = n; });
    return `${ask.action.trim().charAt(0).toUpperCase()}${clean(ask.action).slice(1)} set to ${num(n)} ${t.unit}, ${day(iso)}${was && was !== n ? ` (was ${num(was)})` : ''}`;
  }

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
    // "Done" with a habit's name means the habit.
    const habit = want !== null && (on ?? today) <= today ? tickHabit(title, want, on ?? today, day(on ?? today)) : null;
    if (habit) return habit;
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
