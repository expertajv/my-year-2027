// The planner laid out as rows for the person's own Google Sheet. The letter
// and pictures are never included; daily lines only when asked for.
import { HOUR_KEYS, SPLIT_KEYS, TRACKER_KEYS, type AppData } from '../model';
import { addDays, addMonths, clock } from '../lib/date';
import { spendingIn, sum } from '../lib/spending';
import { kept, often } from '../lib/habits';
import { tasksOn } from '../lib/repeats';

type Type = 'text' | 'short' | 'date' | 'month' | 'number' | 'percent' | 'rupees';
type Cell = string | number | null;
export interface SheetTab { name: string; columns: { title: string; type: Type }[]; rows: Cell[][] }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const monthEnd = (m: string) => addDays(`${addMonths(m, 1)}-01`, -1);
const yes = (b: boolean) => (b ? 'Yes' : 'No');
const did = (b: boolean) => (b ? 'Done' : 'To do');
const byDate = <T,>(o: Record<string, T>) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));
const HOURS = { work: 'Work', health: 'Health', focus: 'Deep focus', life: 'Life' };
const SPLIT = { index: 'Index funds', stocks: 'Stocks', retirement: 'Retirement', gold: 'Gold' };
const UNIT = { water: 'glasses a day', sleep: 'hours a night', training: 'days a week', reading: 'minutes a day', steps: 'steps a day' };

function tab(name: string, columns: [string, Type][], rows: Cell[][]): SheetTab {
  const seen = new Set<Cell>();
  return { name, columns: columns.map(([title, type]) => ({ title, type })), rows: rows.filter((r) => !seen.has(r[0]!) && seen.add(r[0]!)) };
}

export function sheetTabs(d: AppData, today: string): SheetTab[] {
  const logged = [...Object.keys(d.days), ...Object.keys(d.habitLog)];
  // Repeating tasks count from the day they started, even on days not opened.
  const dates = new Set(Object.keys(d.days));
  for (const r of d.repeats) for (let iso = r.from; iso <= today; iso = addDays(iso, 1)) dates.add(iso);
  const days = [...dates].sort();

  const tasks: Cell[][] = days.flatMap((iso) => [
    ...(d.days[iso]?.schedule ?? []).map((s) => [`s:${iso}:${s.id}`, iso, 'Schedule', clock(s.time), s.title, '', did(s.done)]),
    ...tasksOn(d, iso).map((t) => [t.id, iso, 'Task', '', t.title, cap(t.priority), did(t.done)]),
  ]);
  tasks.push(...d.later.map((t) => [t.id, null, 'Later', '', t.title, cap(t.priority), did(t.done)]));

  const journal = !!d.sheet.journal;
  const log = byDate(d.days).map(([iso, x]) => [iso, iso, ...TRACKER_KEYS.map((k) => x.trackers[k]), x.mood ? cap(x.mood) : '', x.focus?.text ?? '', x.focus ? yes(x.focus.done) : '', journal ? x.journal : '']);

  const habits: Cell[][] = [];
  const start = logged.reduce((a, b) => (b < a ? b : a), today);
  for (const h of d.habits) {
    let begun = false;
    for (let iso = start; iso <= today; iso = addDays(iso, 1)) {
      const ok = kept(d, h, iso);
      begun ||= ok;
      if (begun) habits.push([`${h.id}:${iso}`, iso, h.title, often(h.perWeek), yes(ok)]);
    }
  }

  const goals: Cell[][] = [
    ...d.goals.map((g) => [g.id, 'Goal', g.category, g.title, g.nextStep, g.progress, g.targetDate, null, g.progress >= 100 ? 'Done' : 'In progress']),
    ...TRACKER_KEYS.map((k) => [`target:${k}`, 'Daily target', 'Health', cap(k), UNIT[k], null, null, d.settings.targets[k], '']),
    ...byDate(d.monthFocus).flatMap(([m, list]) => list.map((c) => [`m:${m}:${c.id}`, 'Month focus', '', c.title, '', null, monthEnd(m), null, did(c.done)])),
    ...byDate(d.tryLists).flatMap(([m, list]) => list.map((c) => [`t:${m}:${c.id}`, 'Thing to try', '', c.title, '', null, monthEnd(m), null, did(c.done)])),
  ];

  const { jars, investing, spending, safetyNet } = d.money;
  const months = [...new Set([...Object.keys(spending), ...d.expenses.map((e) => e.date.slice(0, 7))])].sort();
  const money: Cell[][] = [
    ...jars.map((j) => [j.id, 'Savings jar', null, j.name, j.saved, j.target, '']),
    ['invest:target', 'Investing plan', null, 'Every month', null, investing.monthlyTarget, ''],
    ...SPLIT_KEYS.map((k) => [`invest:${k}`, 'Investing plan', null, `${SPLIT[k]} (${investing.split[k]}%)`, null, Math.round(investing.monthlyTarget * investing.split[k]) / 100, '']),
    ...byDate(investing.done).map(([m, n]) => [`invested:${m}`, 'Invested', m, 'Invested', n, investing.monthlyTarget, 'Done']),
    ...months.map((m) => [m, spendingIn(d, m)] as const).flatMap(([m, s]) => [
      [`budget:${m}`, 'Budget', m, 'Whole month', sum(s.categories), s.budget, ''],
      ...s.categories.map((c) => [`spent:${m}:${c.id}`, 'Spending', m, c.name, c.amount, null, '']),
    ]),
    ...safetyNet.map((c) => [`safe:${c.id}`, 'Safety net', null, c.title, null, null, c.done ? 'In place' : 'Not yet']),
  ];

  const weekly: Cell[][] = byDate(d.weeks).flatMap(([w, x]) => [
    ...x.goals.map((g) => [`g:${w}:${g.id}`, w, 'Focus goal', g.title, g.done, g.target, '']),
    ...HOUR_KEYS.filter((k) => x.hours[k] > 0).map((k) => [`h:${w}:${k}`, w, 'Hours', HOURS[k], x.hours[k], null, '']),
    ...(x.nextWeek ? [[`n:${w}`, w, 'Review', 'What I’ll do differently', null, null, x.nextWeek]] : []),
  ]);
  for (const [w, r] of byDate(d.reviews)) {
    if (r.well) weekly.push([`w:${w}`, w, 'Review', 'What went well', null, null, r.well]);
    if (r.hard) weekly.push([`b:${w}`, w, 'Review', 'What got in the way', null, null, r.hard]);
  }

  return [
    tab('Tasks', [['Date', 'date'], ['List', 'short'], ['Time', 'short'], ['Task', 'text'], ['Priority', 'short'], ['Status', 'short']], tasks),
    tab('Daily log', [['Date', 'date'], ['Water', 'number'], ['Sleep', 'number'], ['Training', 'number'], ['Reading', 'number'], ['Steps', 'number'], ['Mood', 'short'], ['Focus', 'text'], ['Focus done', 'short'], ['Journal', 'text']], log),
    tab('Habits', [['Date', 'date'], ['Habit', 'text'], ['How often', 'short'], ['Kept', 'short']], habits),
    tab('Goals', [['Type', 'short'], ['Category', 'short'], ['Goal', 'text'], ['Next step', 'text'], ['Progress', 'percent'], ['By', 'date'], ['Target', 'number'], ['Status', 'short']], goals),
    tab('Money', [['Type', 'short'], ['Month', 'month'], ['Name', 'text'], ['Amount', 'rupees'], ['Target', 'rupees'], ['Status', 'short']], money),
    tab('Expenses', [['Date', 'date'], ['Category', 'short'], ['Note', 'text'], ['Amount', 'rupees']], [...d.expenses].sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => [e.id, e.date, e.category, e.note, e.amount])),
    tab('Places', [['Country', 'short'], ['City', 'short'], ['Month', 'month'], ['Status', 'short'], ['Budget', 'rupees'], ['Notes', 'text']], d.trips.map((t) => [t.id, t.country, t.city, t.month, cap(t.status), t.budget, t.notes])),
    tab('Weekly', [['Week from', 'date'], ['Type', 'short'], ['Item', 'text'], ['Amount', 'number'], ['Target', 'number'], ['Notes', 'text']], weekly),
  ];
}
