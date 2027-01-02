import { useMemo, type ReactNode } from 'react';
import { ArrowRight, CalendarClock, Check, Flame, Plane, Plus, Target, type LucideIcon } from 'lucide-react';
import { updateDay, updateTasks, updateWeek, useData, useDay, useTasks, useWeek } from '../store';
import { newId } from '../model';
import { addDays, clock, daysBetween, greeting, longDate, monthName, monthOf, monthYear, shortDate, useNow, useToday, weekDays, weekStart } from '../lib/date';
import { kept, streak } from '../lib/habits';
import { num, pct, plural, rupees } from '../lib/format';
import { greetingFor } from '../data/daily';
import { go, type Tab } from '../ui-store';
import { Button, Card, Checkbox, Empty, IconButton, Progress, QuickAdd } from '../components/ui';
import { Picture } from '../components/Picture';
import { DailyFocus } from '../components/DailyFocus';
import { HabitsToday } from './Habits';
import { expenseForm } from './Money';
import { spendingIn } from '../lib/spending';
import { PRIORITY_LABEL, sortByPriority, TRACKERS } from './Today';

const More = ({ tab, children }: { tab: Tab; children: ReactNode }) => <Button variant="text" onClick={() => go(tab)}>{children}<ArrowRight size={16} aria-hidden /></Button>;

/** One number for each part of the planner. Opens that part. */
function Ring({ tab, label, value, big, small }: { tab: Tab; label: string; value: number; big: string; small: string }) {
  const v = Math.max(0, Math.min(100, value)), round = 2 * Math.PI * 26;
  return (
    <button type="button" onClick={() => go(tab)} className="lit flex min-w-0 items-center gap-3 rounded-2xl p-3.5 text-left transition active:scale-[0.98]">
      <svg viewBox="0 0 64 64" className="home-ring size-14 shrink-0 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--color-line)" strokeWidth="7" />
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={round} strokeDashoffset={round * (1 - v / 100)} opacity={v > 0 ? 1 : 0} />
      </svg>
      <span className="min-w-0">
        <span className="block text-sm text-soft">{label}</span>
        <span className="block truncate font-display text-xl font-bold tabular-nums leading-tight">{big}</span>
        <span className="block text-sm text-soft">{small}</span>
      </span>
    </button>
  );
}

function Body({ iso }: { iso: string }) {
  const { trackers } = useDay(iso);
  const targets = useData((d) => d.settings.targets);
  const days = useData((d) => d.days);
  const trained = weekDays(weekStart(iso)).filter((d) => (days[d]?.trackers.training ?? 0) > 0).length;
  return (
    <Card title="Body & mind" action={<More tab="today">Open Today</More>}>
      <ul className="grid gap-3.5">
        {(['water', 'sleep', 'training', 'reading', 'steps'] as const).map((k) => {
          const t = TRACKERS[k], value = k === 'training' ? trained : trackers[k];
          return (
            <li key={k} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 flex justify-between gap-2"><span>{t.label}</span><span className={`text-sm tabular-nums ${targets[k] > 0 && value >= targets[k] ? 'text-accent' : 'text-soft'}`}>{num(value)} of {num(targets[k])} {t.unit}</span></p>
                <Progress label={t.label} value={targets[k] > 0 ? (value / targets[k]) * 100 : 0} />
              </div>
              <IconButton label={`Add ${t.label.toLowerCase()}`} icon={Plus} className="border border-line" disabled={trackers[k] >= t.max} onClick={() => updateDay(iso, (d) => { d.trackers[k] = Math.min(t.max, d.trackers[k] + t.step); })} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function DoneToday({ items }: { items: { key: string; text: string; kind: string }[] }) {
  return (
    <Card title="Done today" action={items.length > 0 && <span className="font-display text-2xl font-bold tabular-nums text-accent">{items.length}</span>}>
      {items.length === 0 && <Empty>Nothing finished yet. What you tick off collects here.</Empty>}
      <ul className="grid max-h-80 gap-2.5 overflow-y-auto">
        {items.map((i) => (
          <li key={i.key} className="flex animate-rise items-start gap-3">
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent"><Check size={13} strokeWidth={3.5} aria-hidden /></span>
            <span className="min-w-0 flex-1 break-words">{i.text}</span><span className="shrink-0 text-sm text-soft">{i.kind}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Vision() {
  const goals = useData((d) => d.goals);
  const board = useData((d) => d.board);
  const pictures = board.filter((b) => b.picture).slice(0, 6);
  const done = goals.filter((g) => g.progress >= 100).length;
  const open = [...goals].sort((a, b) => Number(a.progress >= 100) - Number(b.progress >= 100) || b.progress - a.progress);
  return (
    <Card title="Vision board" action={<More tab="vision">Open the board</More>}>
      {pictures.length > 0 && (
        <button type="button" onClick={() => go('vision')} aria-label="Open the vision board" className={`mb-4 grid h-40 w-full gap-1.5 overflow-hidden rounded-xl sm:h-48 ${pictures.length > 2 ? 'grid-cols-3' : pictures.length === 2 ? 'grid-cols-2' : ''} ${pictures.length > 3 ? 'grid-rows-2' : ''}`}>
          {pictures.map((b, i) => <span key={b.id} className={`min-h-0 overflow-hidden ${(pictures.length === 4 && i === 0) ? 'col-span-3' : (pictures.length === 5 && i === 0) ? 'col-span-2' : ''}`}><Picture picture={b.picture} alt="" /></span>)}
        </button>
      )}
      {goals.length === 0 ? <Empty>No goals yet. Add the first one in Vision.</Empty> : <>
        <p className="mb-3 text-soft"><span className="font-semibold text-ink">{done} of {goals.length}</span> goals complete</p>
        <ul className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
          {open.slice(0, 6).map((g) => (
            <li key={g.id} className="min-w-0">
              <p className="mb-1.5 flex justify-between gap-2"><span className={`truncate ${g.progress >= 100 ? 'text-soft' : ''}`} title={g.title}>{g.title}</span><span className={`shrink-0 text-sm tabular-nums ${g.progress >= 100 ? 'text-accent' : 'text-soft'}`}>{g.progress >= 100 ? 'Done' : `${num(g.progress)}%`}</span></p>
              <Progress label={`${g.title} progress`} value={g.progress} />
            </li>
          ))}
        </ul>
      </>}
    </Card>
  );
}

function MoneyNow({ today }: { today: string }) {
  const data = useData((d) => d);
  const { money } = data;
  const year = useData((d) => d.settings.year);
  const month = monthOf(today);
  const spend = spendingIn(data, month);
  const spent = spend.categories.reduce((n, c) => n + c.amount, 0), left = spend.budget - spent;
  const saved = money.jars.reduce((n, j) => n + j.saved, 0), target = money.jars.reduce((n, j) => n + j.target, 0);
  const invested = Object.entries(money.investing.done).filter(([m]) => m.startsWith(String(year))).reduce((n, [, x]) => n + x, 0);
  const rows = [
    { label: 'Savings jars', value: rupees(saved), note: target ? `of ${rupees(target)}` : 'No jars yet', bar: pct(saved, target) },
    { label: `Spent in ${monthName(month)}`, value: rupees(spent), note: spend.budget ? (left < 0 ? `${rupees(-left)} over budget` : `${rupees(left)} left`) : 'No budget set', bar: pct(spent, spend.budget), warn: spend.budget > 0 && left < 0 },
    { label: `Invested in ${year}`, value: rupees(invested), note: money.investing.monthlyTarget ? `of ${rupees(money.investing.monthlyTarget * 12)} for the year` : 'No monthly target', bar: pct(invested, money.investing.monthlyTarget * 12) },
  ];
  return (
    <Card title="Money" action={<More tab="money">Open Money</More>}>
      <ul className="grid gap-4">
        {rows.map((r) => (
          <li key={r.label}>
            <p className="text-sm text-soft">{r.label}</p>
            <p className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-display text-2xl font-bold tabular-nums">{r.value}</span><span className={`text-sm tabular-nums ${r.warn ? 'text-warn' : 'text-soft'}`}>{r.note}</span></p>
            <Progress label={r.label} value={r.bar} warn={r.warn} />
          </li>
        ))}
      </ul>
      <Button icon={Plus} className="mt-4" onClick={() => expenseForm(today, data)}>Add an expense</Button>
    </Card>
  );
}

function ThisWeek({ today }: { today: string }) {
  const monday = weekStart(today);
  const { goals } = useWeek(monday);
  return (
    <Card title="This week" action={<More tab="week">Open Week</More>}>
      {goals.length === 0 && <Empty>No focus goals for this week yet.</Empty>}
      <ul className="grid gap-3.5">
        {goals.map((g) => (
          <li key={g.id} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-1.5 flex justify-between gap-2"><span className="min-w-0 break-words">{g.title}</span><span className={`shrink-0 text-sm tabular-nums ${g.done >= g.target ? 'text-accent' : 'text-soft'}`}>{g.done} of {g.target}</span></p>
              <Progress label={g.title} value={pct(g.done, g.target)} />
            </div>
            <IconButton label={`One more: ${g.title}`} icon={Plus} className="border border-line" disabled={g.done >= g.target} onClick={() => updateWeek(monday, (w) => { const x = w.goals.find((y) => y.id === g.id); if (x) x.done = Math.min(x.target, x.done + 1); })} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ComingUp({ today, time }: { today: string; time: string }) {
  const { schedule } = useDay(today);
  const events = useData((d) => d.events);
  const trips = useData((d) => d.trips);
  const goals = useData((d) => d.goals);
  const until = addDays(today, 60);
  const soon = (iso: string) => { const n = daysBetween(today, iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 7 ? `In ${n} days` : shortDate(iso); };
  const dated: { key: string; on: string; when: string; text: string; icon: LucideIcon; tab: Tab }[] = [
    ...events.filter((e) => e.date >= today && e.date <= until).map((e) => ({ key: e.id, on: e.date, when: soon(e.date), text: e.title, icon: CalendarClock, tab: 'year' as Tab })),
    ...goals.filter((g) => g.targetDate && g.progress < 100 && g.targetDate >= today && g.targetDate <= until).map((g) => ({ key: g.id, on: g.targetDate!, when: soon(g.targetDate!), text: g.title, icon: Target, tab: 'vision' as Tab })),
    ...trips.filter((t) => t.month && t.status !== 'done' && t.month >= monthOf(today) && t.month <= monthOf(until)).map((t) => ({ key: t.id, on: `${t.month}-28`, when: monthYear(t.month!), text: [t.city, t.country].filter(Boolean).join(', '), icon: Plane, tab: 'places' as Tab })),
  ].sort((a, b) => (a.on < b.on ? -1 : 1)).slice(0, 5);
  const next = schedule.filter((s) => !s.done && s.time >= time).slice(0, 3);
  return (
    <Card title="Coming up">
      {next.length + dated.length === 0 && <Empty>Nothing in the next two months. Dates from Year, Places and your goals show up here.</Empty>}
      <ul className="grid gap-1">
        {next.map((s) => <li key={s.id}><button type="button" onClick={() => go('today')} className="flex min-h-10 w-full items-center gap-3 rounded-lg text-left"><CalendarClock size={18} className="shrink-0 text-accent" aria-hidden /><span className="min-w-0 flex-1 break-words">{s.title}</span><span className="shrink-0 text-sm font-semibold text-accent">{clock(s.time)}</span></button></li>)}
        {dated.map(({ key, when, text, icon: Icon, tab }) => <li key={key}><button type="button" onClick={() => go(tab)} className="flex min-h-10 w-full items-center gap-3 rounded-lg text-left"><Icon size={18} className="shrink-0 text-soft" aria-hidden /><span className="min-w-0 flex-1 break-words">{text}</span><span className="shrink-0 text-sm text-soft">{when}</span></button></li>)}
      </ul>
    </Card>
  );
}

export function Home() {
  const today = useToday();
  const now = useNow(30_000);
  const data = useData((d) => d);
  const tasks = useTasks(today);
  const day = useDay(today);
  const { settings, habits, goals, money } = data;
  const { year, targets } = settings;

  const keptToday = useMemo(() => habits.filter((h) => kept(data, h, today)), [data, habits, today]);
  const best = useMemo(() => Math.max(0, ...habits.map((h) => streak(data, h, today)).filter((s) => s.unit === 'day').map((s) => s.now)), [data, habits, today]);
  const open = sortByPriority(tasks.filter((t) => !t.done));
  const done = tasks.length - open.length;
  const body = (['water', 'sleep', 'reading', 'steps'] as const).map((k) => (targets[k] > 0 ? Math.min(1, day.trackers[k] / targets[k]) : 1));
  const bodyHit = body.filter((x) => x >= 1).length;
  const vision = goals.length ? goals.reduce((n, g) => n + g.progress, 0) / goals.length : 0;
  const saved = money.jars.reduce((n, j) => n + j.saved, 0), target = money.jars.reduce((n, j) => n + j.target, 0);

  const finished = [
    ...(day.focus?.done ? [{ key: 'focus', text: day.focus.text, kind: 'Focus' }] : []),
    ...tasks.filter((t) => t.done).map((t) => ({ key: t.id, text: t.title, kind: 'Task' })),
    ...day.schedule.filter((s) => s.done).map((s) => ({ key: s.id, text: s.title, kind: clock(s.time) })),
    ...keptToday.map((h) => ({ key: h.id, text: h.title, kind: 'Habit' })),
  ];
  const start = `${year}-01-01`, end = `${year}-12-31`;
  const left = today < start ? daysBetween(start, end) + 1 : Math.max(0, daysBetween(today, end));
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return (
    <>
      <header className="on-sky mb-6">
        <p className="text-lg"><span className="font-semibold text-accent">{greeting(now.getHours())}, {settings.name}</span> <span className="text-soft">· {longDate(today)}</span></p>
        <h1 className="h1-glow mt-1 text-4xl font-extrabold leading-tight sm:text-5xl">{greetingFor(today)}</h1>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-soft">
          <span><span className="font-semibold tabular-nums text-ink">{left}</span> {left === 1 ? 'day' : 'days'} left in {year}</span>
          {best > 0 && <span><Flame size={16} className="mr-1 inline align-[-2px] text-accent" aria-hidden />{plural(best, 'day')} in a row, your longest running habit</span>}
        </p>
      </header>

      <section aria-label="At a glance" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Ring tab="today" label="Tasks" value={pct(done, tasks.length)} big={tasks.length ? `${done} of ${tasks.length}` : 'None yet'} small="done today" />
        <Ring tab="habits" label="Habits" value={pct(keptToday.length, habits.length)} big={habits.length ? `${keptToday.length} of ${habits.length}` : 'None yet'} small="kept today" />
        <Ring tab="today" label="Body & mind" value={(body.reduce((a, b) => a + b, 0) / 4) * 100} big={`${bodyHit} of 4`} small="targets hit" />
        <Ring tab="vision" label="Vision" value={vision} big={goals.length ? `${Math.round(vision)}%` : 'No goals'} small="goal progress" />
        <div className="col-span-2 grid md:col-span-1"><Ring tab="money" label="Savings" value={pct(saved, target)} big={rupees(saved)} small={target ? `${pct(saved, target)}% of target` : 'No target yet'} /></div>
      </section>

      <div className="mb-5"><DailyFocus key={today} iso={today} isToday /></div>

      <div className="grid items-start gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <div className="grid min-w-0 gap-5">
          <Card title="Today’s tasks" action={<More tab="today">Open Today</More>}>
            {open.length === 0 && <Empty>{tasks.length ? 'Everything on the list is done.' : 'No tasks for today yet.'}</Empty>}
            <ul>
              {open.slice(0, 7).map((t, i) => (
                <li key={t.id} className="flex items-start gap-3 py-2 pl-1">
                  <Checkbox checked={false} label={`Done: ${t.title}`} onChange={() => updateTasks(today, (d) => { const x = d.tasks.find((y) => y.id === t.id); if (x) x.done = true; })} />
                  <span className={`min-w-0 flex-1 break-words ${i === 0 ? 'font-display text-lg font-semibold leading-snug' : ''}`}>{t.title}<span className={`block font-sans text-sm font-normal ${t.priority === 'high' ? 'text-accent' : 'text-soft'}`}>{i === 0 ? `Do this next · ${PRIORITY_LABEL[t.priority]}` : PRIORITY_LABEL[t.priority]}</span></span>
                </li>
              ))}
            </ul>
            {open.length > 7 && <p className="py-1 pl-1 text-sm text-soft">and {open.length - 7} more</p>}
            <QuickAdd label="Add a task" placeholder="Add a task" onAdd={(title) => updateTasks(today, (d) => { d.tasks.push({ id: newId(), title, priority: 'medium', done: false }); })} />
          </Card>
          <DoneToday items={finished} />
          <ThisWeek today={today} />
        </div>
        <div className="grid min-w-0 gap-5">
          {habits.length ? <HabitsToday iso={today} /> : <Card title="Habits"><p className="mb-3 text-soft">Track the small things you want to do often.</p><Button onClick={() => go('habits')}>Add a habit</Button></Card>}
          <Body iso={today} />
        </div>
        <div className="grid min-w-0 gap-5 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
          <MoneyNow today={today} />
          <ComingUp today={today} time={time} />
        </div>
      </div>
      <div className="mt-5"><Vision /></div>
    </>
  );
}
