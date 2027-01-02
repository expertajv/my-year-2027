import { useRef, useState, type ReactNode } from 'react';
import { Angry, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Clock, CornerUpLeft, Frown, Laugh, Meh, Pencil, Plus, Repeat, Smile, Trash2, type LucideIcon } from 'lucide-react';
import { move, removeById, update, updateDay, updateTasks, useData, useDay, useTasks } from '../store';
import { describeDays, isRepeated, weekdayIndex, repeatOf, saveRepeat, settle, stopRepeat } from '../lib/repeats';
import { HabitsToday } from './Habits';
import { MOODS, newId, PRIORITIES, TRACKER_KEYS, type Priority, type ScheduleEntry, type RepeatItem, type TaskItem, type TrackerKey } from '../model';
import { addDays, clock, dailyIndex, daysBetween, greeting, longDate, mediumDate, useNow, useToday, weekDays, weekStart } from '../lib/date';
import { num, plural } from '../lib/format';
import { letterLines, letterState } from '../lib/letter';
import { confirmDelete, go, openForm, toast, useRoute } from '../ui-store';
import { Button, Card, Checkbox, Empty, IconButton, inputClass, Menu, Progress, QuickAdd, Stepper } from '../components/ui';
import { Picture } from '../components/Picture';
import { DailyFocus } from '../components/DailyFocus';
import { greetingFor } from '../data/daily';
import { celebrate } from '../lib/fx';
import { YearDots } from '../components/YearDots';

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
export const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const priorityOptions = PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }));
const PRIORITY_STYLE: Record<Priority, string> = { high: 'text-accent font-semibold', medium: 'text-ink', low: 'text-soft' };
export const sortByPriority = (tasks: TaskItem[]) => [...tasks].sort((a, b) => RANK[a.priority] - RANK[b.priority]);
const nextTask = (tasks: TaskItem[]) => sortByPriority(tasks.filter((t) => !t.done))[0];

function taskForm(iso: string, where: 'day' | 'later', task?: TaskItem) {
  openForm({
    title: task ? 'Edit task' : where === 'later' ? 'Add to Later' : 'Add a task',
    fields: [
      { name: 'title', label: 'Task', required: true, value: task?.title },
      { name: 'priority', label: 'Priority', type: 'select', options: priorityOptions, value: task?.priority ?? 'medium' },
      ...(where === 'day' && !task ? [{ name: 'days', label: 'Repeat every week on', type: 'days' as const, hint: 'Leave empty for a one-off task.' }] : []),
    ],
    onSave: (v) => {
      const next = { title: v.title!, priority: v.priority as Priority };
      if (v.days) return update((d) => saveRepeat(d, { ...next, days: v.days!.split(',').map(Number) }, iso, iso));
      update((d) => {
        const list = where === 'later' ? d.later : settle(d, iso).tasks;
        const found = task && list.find((t) => t.id === task.id);
        if (found) Object.assign(found, next);
        else list.push({ id: newId(), done: false, ...next });
      });
    },
  });
}
function repeatForm(today: string, repeat?: RepeatItem, from?: { task: TaskItem; iso: string }) {
  openForm({
    title: repeat ? 'Edit repeating task' : 'Make it repeat',
    fields: [
      { name: 'title', label: 'Task', required: true, value: repeat?.title ?? from?.task.title },
      { name: 'priority', label: 'Priority', type: 'select', options: priorityOptions, value: repeat?.priority ?? from?.task.priority ?? 'medium' },
      { name: 'days', label: 'Repeat every week on', type: 'days', required: true, value: repeat?.days.join(','), hint: repeat ? 'Changes start from today. Past days stay as they were.' : undefined },
    ],
    onSave: (v) => update((d) => {
      // A one-off that starts repeating is replaced by its repeating self, unless it's already done.
      const day = from && d.days[from.iso];
      if (day && !from.task.done) removeById(day.tasks, from.task.id);
      saveRepeat(d, { title: v.title!, priority: v.priority as Priority, days: v.days!.split(',').map(Number) }, from && !from.task.done ? from.iso : today, today, repeat);
    }),
  });
}
const stopForm = (r: RepeatItem, today: string) => confirmDelete(r.title, () => update((d) => stopRepeat(d, r.id, today)));

function scheduleForm(iso: string, item?: ScheduleEntry) {
  openForm({
    title: item ? 'Edit schedule' : 'Add to schedule',
    fields: [
      { name: 'time', label: 'Time', type: 'time', required: true, value: item?.time ?? '09:00' },
      { name: 'title', label: 'What', required: true, value: item?.title },
    ],
    onSave: (v) => updateDay(iso, (day) => {
      const next = { time: v.time!.slice(0, 5), title: v.title! };
      const found = item && day.schedule.find((s) => s.id === item.id);
      if (found) Object.assign(found, next);
      else day.schedule.push({ id: newId(), done: false, ...next });
      day.schedule.sort((a, b) => a.time.localeCompare(b.time));
    }),
  });
}

function TaskRow({ task, menu, onToggle, onEdit, drag, marked }: { task: TaskItem; menu: ReactNode; onToggle?: () => void; onEdit: () => void; drag?: object; marked?: boolean }) {
  return (
    <li {...drag} className={`flex items-start gap-3 py-2 pl-1 ${marked ? 'shadow-[0_-2px_0_var(--accent)]' : ''}`}>
      {onToggle && <Checkbox checked={task.done} onChange={onToggle} label={`Done: ${task.title}`} />}
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 rounded text-left">
        <span className={`block break-words transition-colors ${task.done ? 'text-soft line-through' : ''}`}>{task.title}</span>
        <span className={`text-sm ${task.done ? 'text-soft' : PRIORITY_STYLE[task.priority]}`}>{PRIORITY_LABEL[task.priority]}{isRepeated(task) && <span className="font-normal text-soft"> · <Repeat size={13} className="inline align-[-1px]" aria-hidden /> repeats</span>}</span>
      </button>
      <span className="-my-1">{menu}</span>
    </li>
  );
}

function Tasks({ iso }: { iso: string }) {
  const today = useToday();
  const repeats = useData((d) => d.repeats);
  const tasks = useTasks(iso);
  const dragId = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const before = addDays(iso, -1);
  const unfinished = useDay(before).tasks.filter((t) => !t.done && !isRepeated(t));
  const shift = (from: number, to: number) => updateTasks(iso, (d) => move(d.tasks, from, to));
  const left = tasks.filter((t) => !t.done).length;

  return (
    <Card title="Tasks" action={<div className="flex items-center gap-3"><span className="text-sm text-soft">{tasks.length ? (left ? `${left} left` : 'All done') : ''}</span><Button icon={Plus} onClick={() => taskForm(iso, 'day')}>Task</Button></div>}>
      {tasks.length === 0 && <Empty>No tasks for this day yet.</Empty>}
      <ul className="-mr-1">
        {tasks.map((t, i) => (
            <TaskRow
              key={t.id} marked={over === t.id}
              task={t} onEdit={() => taskForm(iso, 'day', t)}
              onToggle={() => updateTasks(iso, (d) => { const x = d.tasks.find((y) => y.id === t.id); if (x) x.done = !x.done; })}
              drag={{
                draggable: true,
                onDragStart: (e: DragEvent) => { dragId.current = t.id; e.dataTransfer!.setData('text/plain', t.title); },
                onDragOver: (e: DragEvent) => { if (dragId.current) { e.preventDefault(); if (over !== t.id) setOver(t.id); } },
                onDragEnd: () => { dragId.current = null; setOver(null); },
                onDrop: (e: DragEvent) => { e.preventDefault(); shift(tasks.findIndex((x) => x.id === dragId.current), i); setOver(null); },
              }}
              menu={<Menu label={`Options for ${t.title}`} items={[
                { label: 'Edit', icon: Pencil, run: () => taskForm(iso, 'day', t) },
                { label: 'Move up', icon: ArrowUp, disabled: i === 0, run: () => shift(i, i - 1) },
                { label: 'Move down', icon: ArrowDown, disabled: i === tasks.length - 1, run: () => shift(i, i + 1) },
                (() => {
                  const r = repeatOf(t, repeats);
                  return r && !r.until ? { label: 'Edit repeat', icon: Repeat, run: () => repeatForm(today, r) } : { label: 'Make it repeat', icon: Repeat, run: () => repeatForm(today, undefined, { task: t, iso }) };
                })(),
                { label: 'Move to Later', icon: Clock, run: () => { updateTasks(iso, (d, all) => { removeById(d.tasks, t.id); all.later.push({ ...t, id: newId(), done: false }); }); toast('Moved to Later'); } },
                { label: 'Delete', icon: Trash2, danger: true, run: () => confirmDelete(t.title, () => updateTasks(iso, (d) => removeById(d.tasks, t.id))) },
              ]} />}
            />
        ))}
      </ul>
      <QuickAdd label="Add a task" placeholder="Add a task" onAdd={(title) => updateTasks(iso, (d) => { d.tasks.push({ id: newId(), title, priority: 'medium', done: false }); })} />
      {unfinished.length > 0 && (
        <Button variant="text" icon={CornerUpLeft} className="mt-2" onClick={() => {
          update((d) => {
            const from = d.days[before]!;
            const open = (t: TaskItem) => !t.done && !isRepeated(t);
            settle(d, iso).tasks.push(...from.tasks.filter(open));
            from.tasks = from.tasks.filter((t) => !open(t));
          });
          toast(`Moved ${plural(unfinished.length, 'task')}`);
        }}>Bring over {plural(unfinished.length, 'unfinished task')} from the day before</Button>
      )}
    </Card>
  );
}

function Later({ iso, isToday }: { iso: string; isToday: boolean }) {
  const later = useData((d) => d.later);
  const day = isToday ? 'today' : 'this day';
  return (
    <Card title="Later" action={<Button icon={Plus} onClick={() => taskForm(iso, 'later')}>Later</Button>}>
      {later.length === 0 && <Empty>Nothing parked. Things that can wait go here, on no particular date.</Empty>}
      <ul className="-mr-1">
        {later.map((t, i) => {
          const pull = () => { updateTasks(iso, (d, all) => { removeById(all.later, t.id); d.tasks.push({ ...t }); }); toast(`Moved to ${day}`); };
          return (
            <TaskRow key={t.id} task={t} onEdit={() => taskForm(iso, 'later', t)} menu={
              <span className="flex">
                <IconButton label={`Move ${t.title} to ${day}`} icon={CornerUpLeft} onClick={pull} />
                <Menu label={`Options for ${t.title}`} items={[
                  { label: `Move to ${day}`, icon: CornerUpLeft, run: pull },
                  { label: 'Edit', icon: Pencil, run: () => taskForm(iso, 'later', t) },
                  { label: 'Move up', icon: ArrowUp, disabled: i === 0, run: () => update((d) => move(d.later, i, i - 1)) },
                  { label: 'Move down', icon: ArrowDown, disabled: i === later.length - 1, run: () => update((d) => move(d.later, i, i + 1)) },
                  { label: 'Delete', icon: Trash2, danger: true, run: () => confirmDelete(t.title, () => update((d) => removeById(d.later, t.id))) },
                ]} />
              </span>} />
          );
        })}
      </ul>
    </Card>
  );
}

function Repeats() {
  const today = useToday();
  const all = useData((d) => d.repeats);
  const running = all.filter((r) => !r.until);
  if (!running.length) return null;
  return (
    <Card title="Repeating tasks">
      <ul className="-mr-1">
        {running.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2 pl-1">
            <span className="min-w-0 flex-1 break-words">{r.title}<span className="block text-sm text-soft">{describeDays(r.days)}</span></span>
            <IconButton label={`Edit repeat ${r.title}`} icon={Pencil} onClick={() => repeatForm(today, r)} />
            <IconButton label={`Stop repeating ${r.title}`} icon={Trash2} onClick={() => stopForm(r, today)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Schedule({ iso, nowTime }: { iso: string; nowTime: string | null }) {
  const day = useDay(iso);
  const usual = useData((d) => d.usualDay);
  const { schedule } = day;
  const current = nowTime ? schedule.findLast((s) => s.time <= nowTime)?.id : undefined;
  return (
    <Card title="Schedule" action={<Button icon={Plus} onClick={() => scheduleForm(iso)}>Time</Button>}>
      {schedule.length === 0 && <Empty>Nothing has a time yet.{usual.schedule.length + usual.tasks.length > 0 && day.tasks.length === 0 ? ' Add one, or fill the day with your usual plan below.' : ''}</Empty>}
      <ol className="-mr-1">
        {schedule.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-2 pl-1">
            <Checkbox checked={s.done} label={`Done: ${s.title}`} onChange={() => updateDay(iso, (d) => { const x = d.schedule.find((y) => y.id === s.id); if (x) x.done = !x.done; })} />
            <button type="button" onClick={() => scheduleForm(iso, s)} className="flex min-w-0 flex-1 gap-3 rounded text-left">
              <time className={`w-[4.5rem] shrink-0 tabular-nums ${s.id === current ? 'font-semibold text-accent' : 'text-soft'}`}>{clock(s.time)}</time>
              <span className={`min-w-0 break-words ${s.done ? 'text-soft line-through' : ''}`}>
                {s.title}{s.id === current && !s.done && <span className="text-sm font-semibold text-accent"> · now</span>}
              </span>
            </button>
            <span className="-my-1"><Menu label={`Options for ${s.title}`} items={[
              { label: 'Edit', icon: Pencil, run: () => scheduleForm(iso, s) },
              { label: 'Delete', icon: Trash2, danger: true, run: () => confirmDelete(s.title, () => updateDay(iso, (d) => removeById(d.schedule, s.id))) },
            ]} /></span>
          </li>
        ))}
      </ol>
      <div className="mt-2 flex flex-wrap gap-1">
        {schedule.length === 0 && day.tasks.length === 0 && usual.schedule.length + usual.tasks.length > 0 && (
          <Button variant="primary" onClick={() => updateDay(iso, (d) => {
            d.schedule = usual.schedule.map((s) => ({ id: newId(), done: false, ...s }));
            d.tasks = usual.tasks.map((t) => ({ id: newId(), done: false, ...t }));
          })}>Fill with my usual day</Button>
        )}
        {schedule.length > 0 && (
          <Button variant="text" onClick={() => {
            update((d) => {
              d.usualDay = { schedule: schedule.map(({ time, title }) => ({ time, title })), tasks: day.tasks.filter((t) => !isRepeated(t)).map(({ title, priority }) => ({ title, priority })) };
            });
            toast('Empty days can now be filled with this plan');
          }}>Save this as my usual day</Button>
        )}
      </div>
    </Card>
  );
}

export const TRACKERS: Record<TrackerKey, { label: string; unit: string; step: number; max: number; whole?: boolean }> = {
  water: { label: 'Water', unit: 'glasses', step: 1, max: 50, whole: true },
  sleep: { label: 'Sleep', unit: 'hours', step: 0.5, max: 24 },
  training: { label: 'Training', unit: 'days this week', step: 1, max: 1, whole: true },
  reading: { label: 'Reading', unit: 'minutes', step: 5, max: 1440, whole: true },
  steps: { label: 'Steps', unit: 'steps', step: 500, max: 200000, whole: true },
};
function Trackers({ iso }: { iso: string }) {
  const { trackers } = useDay(iso);
  const targets = useData((d) => d.settings.targets);
  const days = useData((d) => d.days);
  const trained = weekDays(weekStart(iso)).filter((d) => (days[d]?.trackers.training ?? 0) > 0).length;
  return (
    <Card title="Body & mind" action={<Button variant="text" onClick={() => go('settings')}>Change targets</Button>}>
      <ul className="grid gap-5">
        {TRACKER_KEYS.map((k) => {
          const t = TRACKERS[k];
          const value = k === 'training' ? trained : trackers[k];
          const target = targets[k];
          const hit = target > 0 && value >= target;
          return (
            <li key={k}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{t.label}</p>
                  <p className={`text-sm tabular-nums ${hit ? 'text-accent' : 'text-soft'}`}>{num(value)} of {num(target)} {t.unit}</p>
                </div>
                <Stepper label={k === 'training' ? 'training on this day (1 means trained)' : `${t.label.toLowerCase()}, ${t.unit}`} value={trackers[k]} step={t.step} max={t.max} whole={t.whole}
                  onChange={(n) => updateDay(iso, (d) => { d.trackers[k] = n; })} />
              </div>
              <Progress label={t.label} value={target > 0 ? (value / target) * 100 : 0} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export const MOOD_INFO: Record<(typeof MOODS)[number], { label: string; icon: LucideIcon }> = {
  rough: { label: 'Rough', icon: Angry }, low: { label: 'Low', icon: Frown }, okay: { label: 'Okay', icon: Meh }, good: { label: 'Good', icon: Smile }, great: { label: 'Great', icon: Laugh },
};
function Mood({ iso, isToday }: { iso: string; isToday: boolean }) {
  const { mood, journal } = useDay(iso);
  return (
    <Card title={isToday ? 'How does today feel?' : 'How did the day feel?'}>
      <div role="group" aria-label="Mood" className="grid grid-cols-5 gap-1.5">
        {MOODS.map((m) => {
          const { label, icon: Icon } = MOOD_INFO[m];
          const on = mood === m;
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => updateDay(iso, (d) => { d.mood = on ? null : m; })}
              className={`grid min-h-16 place-items-center content-center gap-1 rounded-xl border text-sm transition active:scale-95 ${on ? 'border-accent bg-accent font-semibold text-on-accent' : 'border-line text-soft hover:border-edge hover:text-ink'}`}>
              <Icon size={22} aria-hidden />{label}
            </button>
          );
        })}
      </div>
      <label className="mt-4 block text-sm font-medium" htmlFor="journal">One line about the day</label>
      <input id="journal" value={journal} maxLength={400} placeholder="What will you remember?" onChange={(e) => updateDay(iso, (d) => { d.journal = e.target.value; })} className={`${inputClass} mt-1`} />
    </Card>
  );
}

/** One picture from the vision board, a different one each day. */
function InSight({ iso }: { iso: string }) {
  const board = useData((d) => d.board).filter((b) => b.picture);
  const tile = board[dailyIndex(iso, board.length)];
  if (!tile) return null;
  return (
    <button type="button" onClick={() => go('vision')} aria-label={`From your vision board${tile.words ? `: ${tile.words}` : ''}`} className="tile relative block h-52 w-full overflow-hidden rounded-2xl text-left">
      <span className="tile-picture block size-full"><Picture picture={tile.picture} alt="" /></span>
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 p-4 text-white">{tile.words && <span className="block break-words font-display text-xl font-bold leading-tight">{tile.words}</span>}<span className="text-sm">From your vision board</span></span>
    </button>
  );
}

/** Sunday for the week ending, and until Wednesday if it was missed. */
function ReviewNudge({ today }: { today: string }) {
  const reviews = useData((d) => d.reviews);
  const days = useData((d) => d.days);
  const day = weekdayIndex(today);
  const monday = day === 6 ? weekStart(today) : addDays(weekStart(today), -7);
  if ((day > 2 && day !== 6) || reviews[monday]?.done || !weekDays(monday).some((d) => days[d])) return null;
  return (
    <section aria-label="Weekly review" className="lit is-now mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
      <div><h2 className="text-xl font-semibold">Your week is ready to look back on</h2><p className="text-soft">Five minutes: what happened, what to change, what’s next.</p></div>
      <Button variant="primary" onClick={() => go('week', monday)}>Start the review</Button>
    </section>
  );
}

export function Today() {
  const { arg } = useRoute();
  const today = useToday();
  const now = useNow(30_000);
  const iso = arg ?? today;
  const isToday = iso === today;
  const { name, year } = useData((d) => d.settings);
  const words = useData((d) => d.words);
  const letter = useData((d) => d.letter);
  const tasks = useTasks(iso);
  const next = nextTask(tasks);

  const word = words[dailyIndex(iso, words.length)];
  const state = letterState(letter, today);
  const lines = letterLines(letter.body);
  const line = state === 'sealed' && isToday ? lines[dailyIndex(today, lines.length, 3)] : undefined;

  const start = `${year}-01-01`, end = `${year}-12-31`;
  const untilStart = daysBetween(today, start);
  const left = today < start ? daysBetween(start, end) + 1 : Math.max(0, daysBetween(today, end));
  const open = (d: string) => go('today', d === today ? undefined : d);

  return (
    <>
      <header className="mb-6 grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="on-sky min-w-0">
          {isToday ? <>
            <p className="text-lg"><span className="font-semibold text-accent">{greeting(now.getHours())}, {name}</span> <span className="text-soft">· {longDate(iso)}</span></p>
            <h1 className="h1-glow mt-2 max-w-[16ch] text-5xl font-extrabold leading-[1.02] sm:text-6xl">
              {greetingFor(iso).split(' ').map((w, i) => <span key={`${iso}${i}`} className="word-in" style={{ animationDelay: `${80 + i * 70}ms` }}>{w} </span>)}
            </h1>
          </> : <h1 className="h1-glow text-4xl font-bold sm:text-5xl">{longDate(iso)}</h1>}
          <p className="mt-2 text-lg text-soft">{isToday ? '' : iso < today ? `${plural(daysBetween(iso, today), 'day')} ago` : `In ${plural(daysBetween(today, iso), 'day')}`}</p>
          {line && (
            <button type="button" onClick={() => go('letter')} className="mt-4 block max-w-prose rounded text-left">
              <span className="block font-display text-xl leading-snug">“{line}”</span>
              <span className="mt-1 block text-sm text-soft">From your sealed letter</span>
            </button>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <IconButton label="Previous day" icon={ChevronLeft} className="border border-line" onClick={() => open(addDays(iso, -1))} />
            <input type="date" aria-label="Choose a day" value={iso} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && e.target.value >= '2020') open(e.target.value); }} className="h-10 rounded-xl border border-line bg-card px-3 hover:border-edge" />
            <IconButton label="Next day" icon={ChevronRight} className="border border-line" onClick={() => open(addDays(iso, 1))} />
            {!isToday && <Button variant="text" onClick={() => go('today')}>Back to today</Button>}
          </div>
        </div>
        <div className="lit rounded-2xl p-5">
          <p className="mb-3 flex items-baseline justify-between gap-3">
            <span className="text-soft"><span className="font-display text-3xl font-bold tabular-nums text-ink">{left}</span> {left === 1 ? 'day' : 'days'} left in {year}</span>
            {untilStart > 0 && <span className="text-sm text-accent">starts in {plural(untilStart, 'day')}</span>}
          </p>
          <YearDots year={year} today={today} />
          {word && (
            <button type="button" onClick={() => go('words')} className="mt-4 flex w-full items-baseline justify-between gap-3 rounded border-t border-line pt-3 text-left">
              <span className="text-sm text-soft">{isToday ? 'Today’s word' : 'Word for the day'}</span>
              <span className="min-w-0 truncate font-display text-2xl font-extrabold text-accent">{word.text}</span>
            </button>
          )}
        </div>
      </header>

      {isToday && <ReviewNudge today={today} />}
      <div className="mb-5"><DailyFocus key={iso} iso={iso} isToday={isToday} /></div>

      <section aria-label="Do this next" className={`lit mb-5 rounded-2xl p-5 sm:p-6 ${next ? 'is-now' : ''}`}>
        {next ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1 basis-64">
              <h2 className="font-sans text-sm font-semibold tracking-normal text-accent">Do this next</h2>
              <p className="mt-1 break-words font-display text-2xl font-semibold leading-snug">{next.title}</p>
            </div>
            <Button variant="primary" className="min-h-12 px-5 text-base" onClick={(e) => { celebrate(e.currentTarget, tasks.filter((t) => !t.done).length === 1); updateTasks(iso, (d) => { const x = d.tasks.find((t) => t.id === next.id); if (x) x.done = true; }); }}>Mark done</Button>
          </div>
        ) : (
          <div>
            <h2 className="text-xl font-semibold">{tasks.length ? 'Everything on the list is done' : 'Nothing to do next yet'}</h2>
            <p className="mt-1 text-soft">{tasks.length ? 'Pull something from Later, or call it a day.' : 'Add a task and the most important one shows up here.'}</p>
          </div>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-5">
          <Tasks iso={iso} />
          <Schedule iso={iso} nowTime={isToday ? `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` : null} />
          <Later iso={iso} isToday={isToday} />
          <Repeats />
        </div>
        <div className="grid min-w-0 gap-5">
          <InSight iso={iso} />
          <HabitsToday iso={iso} />
          <Mood key={iso} iso={iso} isToday={isToday} />
          <Trackers iso={iso} />
          {state === 'draft' && isToday && (
            <Card title={letter.body.trim() ? 'Your letter is still open' : 'Write yourself a letter'}>
              <p className="mb-3 text-soft">Seal it and one line from it will greet you here each morning until {mediumDate(end)}.</p>
              <Button onClick={() => go('letter')}>{letter.body.trim() ? 'Finish the letter' : 'Start the letter'}</Button>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
