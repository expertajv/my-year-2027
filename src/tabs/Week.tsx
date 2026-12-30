import { Check, ChevronLeft, ChevronRight, ClipboardCheck, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { removeById, update, updateWeek, useData, useWeek } from '../store';
import { HOUR_KEYS, MAX_WEEK_GOALS, newId, type HourKey, type WeekData } from '../model';
import { addDays, longDate, shortDate, useToday, weekDays, weekdayShort, weekStart } from '../lib/date';
import { num, plural } from '../lib/format';
import { confirmDelete, go, openForm, useRoute } from '../ui-store';
import { tasksOn } from '../lib/repeats';
import { Review } from './Review';
import { Button, Card, Empty, ExampleNote, IconButton, inputClass, Menu, PageHead, Stepper } from '../components/ui';
import { MOOD_INFO } from './Today';
import { useState } from 'react';
import { celebrate } from '../lib/fx';

const HOURS: Record<HourKey, string> = { work: 'Work', health: 'Health', focus: 'Deep focus', life: 'Life' };

function goalForm(monday: string, goal?: WeekData['goals'][number]) {
  openForm({
    title: goal ? 'Edit focus goal' : 'Add a focus goal',
    fields: [
      { name: 'title', label: 'Goal', required: true, value: goal?.title, placeholder: 'Train 5x' },
      { name: 'target', label: 'How many times this week', type: 'number', required: true, whole: true, min: 1, max: 14, value: goal?.target ?? 1 },
    ],
    onSave: (v) => updateWeek(monday, (w) => {
      const target = Number(v.target);
      const found = goal && w.goals.find((g) => g.id === goal.id);
      if (found) Object.assign(found, { title: v.title!, target, done: Math.min(found.done, target) });
      else if (w.goals.length < MAX_WEEK_GOALS) w.goals.push({ id: newId(), title: v.title!, target, done: 0 });
    }),
  });
}

export function FocusGoals({ monday, title = 'Focus goals' }: { monday: string; title?: string }) {
  const week = useWeek(monday);
  const last = useWeek(addDays(monday, -7));
  return (
        <Card title={title} action={week.goals.length < MAX_WEEK_GOALS ? <Button icon={Plus} onClick={() => goalForm(monday)}>Goal</Button> : <span className="text-sm text-soft">{MAX_WEEK_GOALS} of {MAX_WEEK_GOALS}, the most for one week</span>}>
          {week.goals.length === 0 && (
            <Empty>
              No focus goals for this week.
              {last.goals.length > 0 && <Button icon={Copy} className="mt-3 flex" onClick={() => updateWeek(monday, (w) => { w.goals = last.goals.map((g) => ({ ...g, id: newId(), done: 0 })); })}>Copy last week’s goals</Button>}
            </Empty>
          )}
          <ul className="grid gap-4">
            {week.goals.map((g) => (
              <li key={g.id}>
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 break-words font-medium">{g.title} <span className={`text-sm font-normal tabular-nums ${g.done >= g.target ? 'text-accent' : 'text-soft'}`}>{g.done >= g.target ? 'done' : `${g.done} of ${g.target}`}</span></p>
                  <Menu label={`Options for ${g.title}`} items={[
                    { label: 'Edit', icon: Pencil, run: () => goalForm(monday, g) },
                    { label: 'Delete', icon: Trash2, danger: true, run: () => confirmDelete(g.title, () => updateWeek(monday, (w) => removeById(w.goals, g.id))) },
                  ]} />
                </div>
                <div role="group" aria-label={`${g.title} progress`} className="mt-1 flex flex-wrap gap-1.5">
                  {Array.from({ length: g.target }, (_, i) => {
                    const on = i < g.done;
                    return (
                      <button key={i} type="button" aria-pressed={on} aria-label={`${i + 1} of ${g.target}`} onClick={(e) => { updateWeek(monday, (w) => { const x = w.goals.find((y) => y.id === g.id); if (x) x.done = g.done === i + 1 ? i : i + 1; }); if (!on) celebrate(e.currentTarget, i + 1 === g.target); }}
                        className={`grid size-9 place-items-center rounded-lg border transition active:scale-90 ${on ? 'border-accent bg-accent text-on-accent' : 'border-edge/70 hover:border-accent'}`}>
                        {on && <Check size={17} strokeWidth={3} className="animate-pop" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </Card>
  );
}

export function Week() {
  const { arg } = useRoute();
  return arg ? <Review key={weekStart(arg)} monday={weekStart(arg)} /> : <WeekPlan />;
}

function WeekPlan() {
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const thisWeek = weekStart(today);
  const monday = picked ?? thisWeek;
  const days = weekDays(monday);
  const week = useWeek(monday);
  const last = useWeek(addDays(monday, -7));
  const all = useData((d) => d);
  const allDays = all.days;
  const hideNote = useData((d) => d.hiddenNotes.week);
  const total = HOUR_KEYS.reduce((n, k) => n + week.hours[k], 0);
  const most = Math.max(...HOUR_KEYS.map((k) => week.hours[k]), 1);
  const turn = (n: number) => { const next = addDays(monday, n * 7); setPicked(next === thisWeek ? null : next); };

  return (
    <>
      <PageHead title={picked ? `Week of ${shortDate(monday)}` : 'This week'} sub={`${shortDate(monday)} to ${shortDate(days[6]!)}`} action={
        <div className="flex flex-wrap items-center gap-2">
          {monday <= thisWeek && <Button icon={ClipboardCheck} onClick={() => go('week', monday)}>{all.reviews[monday]?.done ? 'See review' : 'Weekly review'}</Button>}
          {picked && <Button variant="text" onClick={() => setPicked(null)}>Back to this week</Button>}
          <IconButton label="Previous week" icon={ChevronLeft} className="border border-line" onClick={() => turn(-1)} />
          <IconButton label="Next week" icon={ChevronRight} className="border border-line" onClick={() => turn(1)} />
        </div>} />

      <ul className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {days.map((iso) => {
          const day = allDays[iso];
          const tasks = tasksOn(all, iso);
          const done = tasks.filter((t) => t.done).length;
          const count = tasks.length;
          const Mood = day?.mood ? MOOD_INFO[day.mood] : null;
          const now = iso === today;
          return (
            <li key={iso}>
              <button type="button" aria-label={`Open ${longDate(iso)}`} onClick={() => go('today', now ? undefined : iso)} className={`flex w-full items-center gap-4 lit rounded-2xl p-3.5 text-left transition hover:border-edge active:scale-[0.98] sm:block sm:min-h-40 ${now ? 'is-now' : ''}`}>
                <span className="w-14 shrink-0">
                  <span className={`block text-sm ${now ? 'font-semibold text-accent' : 'text-soft'}`}>{now ? 'Today' : weekdayShort(iso)}</span>
                  <span className="block font-display text-2xl font-bold tabular-nums">{Number(iso.slice(8))}</span>
                </span>
                <span className="block text-sm text-soft sm:mt-3">
                  <span className="block">{count ? `${done} of ${plural(count, 'task')}` : 'No tasks'}</span>
                  {(day?.trackers.training ?? 0) > 0 && <span className="flex items-center gap-1 text-ink"><Check size={14} className="text-accent" aria-hidden />Trained</span>}
                  {Mood && <span className="flex items-center gap-1 text-ink"><Mood.icon size={14} aria-hidden />{Mood.label}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {!hideNote && total > 0 && <ExampleNote onHide={() => update((d) => { d.hiddenNotes.week = true; })}>The first week’s hours are made up to show the chart. Change them to yours.</ExampleNote>}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title={picked ? 'Hours that week' : 'Your week so far'} action={<span className="text-soft"><span className="font-display text-xl font-bold tabular-nums text-ink">{num(total)}</span> hours</span>}>
          <ul className="grid gap-5">
            {HOUR_KEYS.map((k) => (
              <li key={k}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span><span className="font-medium">{HOURS[k]}</span> <span className="text-sm text-soft">{total ? `${Math.round((week.hours[k] / total) * 100)}%` : ''}</span></span>
                  <Stepper label={`${HOURS[k]} hours`} step={0.5} max={168} value={week.hours[k]} onChange={(n) => updateWeek(monday, (w) => { w.hours[k] = n; })} />
                </div>
                <div className="h-5" title={`${HOURS[k]}: ${num(week.hours[k])} hours`}>
                  <div className="h-full bar rounded-r bg-accent transition-[width] duration-500 ease-out" style={{ width: `${(week.hours[k] / most) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <FocusGoals monday={monday} />

        <Card title="What will I do differently next week?" className="lg:col-span-2">
          {last.nextWeek.trim() && <p className="mb-3 whitespace-pre-wrap break-words text-soft"><span className="text-ink">Last week you wrote:</span> {last.nextWeek}</p>}
          <textarea aria-label="What will I do differently next week?" rows={4} maxLength={5000} value={week.nextWeek} placeholder="One change, small enough to actually do." onChange={(e) => updateWeek(monday, (w) => { w.nextWeek = e.target.value; })} className={inputClass} />
        </Card>
      </div>
    </>
  );
}
