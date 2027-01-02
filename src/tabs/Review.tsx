import type { ReactNode } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { update, updateWeek, useData, useWeek } from '../store';
import type { AppData } from '../model';
import { addDays, monthName, monthOf, shortDate, useToday, weekDays, weekdayShort, longDate } from '../lib/date';
import { kept } from '../lib/habits';
import { tasksOn } from '../lib/repeats';
import { spendingIn, sum } from '../lib/spending';
import { num, plural, rupees } from '../lib/format';
import { celebrate } from '../lib/fx';
import { go, toast } from '../ui-store';
import { Button, Card, inputClass, PageHead, Progress } from '../components/ui';
import { MOOD_INFO } from './Today';
import { FocusGoals } from './Week';

function sumUp(d: AppData, monday: string, today: string) {
  const days = weekDays(monday).filter((iso) => iso <= today);
  const tasks = days.flatMap((iso) => tasksOn(d, iso));
  const nights = days.map((iso) => d.days[iso]?.trackers.sleep ?? 0).filter((n) => n > 0);
  return {
    done: tasks.filter((t) => t.done).length, tasks: tasks.length,
    trained: days.filter((iso) => (d.days[iso]?.trackers.training ?? 0) > 0).length,
    sleep: nights.length ? nights.reduce((a, b) => a + b, 0) / nights.length : null, nights: nights.length,
  };
}
/** "2 more than the week before", or nothing when there is nothing to compare with. */
function versus(now: number, before: number, had: boolean) {
  if (!had) return '';
  const gap = Math.round((now - before) * 10) / 10;
  return gap === 0 ? 'same as the week before' : `${num(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the week before`;
}
function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div className="lit min-w-0 rounded-2xl p-4">
      <dt className="text-sm text-soft">{label}</dt>
      <dd><span className="font-display text-3xl font-bold tabular-nums">{value}</span><span className="block text-sm text-soft">{note}</span></dd>
    </div>
  );
}

export function Review({ monday }: { monday: string }) {
  const today = useToday();
  const data = useData((d) => d);
  const week = useWeek(monday);
  const review = data.reviews[monday] ?? { done: false, well: '', hard: '' };
  const days = weekDays(monday), sunday = days[6]!, last = addDays(monday, -7);
  const now = sumUp(data, monday, today), before = sumUp(data, last, today);
  const hadWeek = weekDays(last).some((iso) => data.days[iso]);
  const month = monthOf(sunday <= today ? sunday : today);
  const spend = spendingIn(data, month);
  const spent = sum(spend.categories);
  // With dated expenses the week has its own figure. Otherwise, the month so far.
  const inWeek = (d: string) => sum(data.expenses.filter((e) => weekDays(d).includes(e.date)));
  const thisWeek = inWeek(monday), lastWeek = inWeek(last);
  const lines = days.filter((iso) => data.days[iso]?.journal.trim());
  const write = (part: Partial<typeof review>) => update((d) => { d.reviews[monday] = { ...review, ...part }; });
  const box = (id: 'well' | 'hard', label: string, placeholder: string) => (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      <textarea id={id} rows={3} maxLength={5000} value={review[id]} placeholder={placeholder} onChange={(e) => write({ [id]: e.target.value })} className={inputClass} />
    </div>
  );
  return (
    <>
      <Button variant="text" icon={ArrowLeft} className="-ml-3 mb-2" onClick={() => go('week')}>Back to Week</Button>
      <PageHead title="Weekly review" sub={`${shortDate(monday)} to ${shortDate(sunday)}${sunday > today ? '. This week isn’t over yet, so the numbers are so far.' : ''}`} />

      <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tasks done" value={now.tasks ? `${now.done} of ${now.tasks}` : '0'} note={versus(now.done, before.done, hadWeek) || (now.tasks ? 'this week' : 'none on the list')} />
        <Stat label="Days trained" value={`${now.trained} of ${data.settings.targets.training}`} note={versus(now.trained, before.trained, hadWeek) || 'against your target'} />
        <Stat label="Average sleep" value={now.sleep === null ? '–' : `${num(now.sleep)} h`} note={now.sleep === null ? 'not logged' : `over ${plural(now.nights, 'night')}`} />
        {thisWeek > 0 ? <Stat label="Spent this week" value={rupees(thisWeek)} note={lastWeek > 0 ? `${rupees(lastWeek)} the week before` : spend.budget ? `${rupees(spent)} of ${rupees(spend.budget)} this month` : 'from your expenses'} />
          : <Stat label={`Spent in ${monthName(month)}`} value={spent ? rupees(spent) : '–'} note={!spent ? 'nothing entered' : spend.budget ? `of ${rupees(spend.budget)} for the month` : 'month so far'} />}
      </dl>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="How the days felt">
          <ul className="grid grid-cols-7 gap-1 text-center">
            {days.map((iso) => {
              const mood = data.days[iso]?.mood;
              const M = mood ? MOOD_INFO[mood] : null;
              return (
                <li key={iso} aria-label={`${longDate(iso)}: ${M?.label ?? 'no mood logged'}`} className="min-w-0">
                  <span className="block text-sm text-soft">{weekdayShort(iso)}</span>
                  <span className="mx-auto my-1 grid size-9 place-items-center">{M ? <M.icon size={24} className="text-accent" aria-hidden /> : <span className="text-edge">–</span>}</span>
                  <span className="block truncate text-xs text-soft">{M?.label}</span>
                </li>
              );
            })}
          </ul>
          {lines.length > 0 && <ul className="mt-4 grid gap-2 border-t border-line pt-4">{lines.map((iso) => <li key={iso} className="break-words"><span className="text-soft">{weekdayShort(iso)}:</span> {data.days[iso]!.journal}</li>)}</ul>}
        </Card>
        <Card title="Habits and goals">
          {data.habits.length + week.goals.length === 0 && <p className="text-soft">No habits or focus goals this week.</p>}
          <ul className="grid gap-3">
            {[...data.habits.map((h) => ({ id: h.id, title: h.title, n: days.filter((iso) => iso <= today && kept(data, h, iso)).length, of: h.perWeek })), ...week.goals.map((g) => ({ id: g.id, title: g.title, n: g.done, of: g.target }))].map((x) => (
              <li key={x.id}>
                <div className="mb-1 flex justify-between gap-3"><span className="min-w-0 break-words">{x.title}</span><span className={`shrink-0 tabular-nums ${x.n >= x.of ? 'text-accent' : 'text-soft'}`}>{x.n} of {x.of}</span></div>
                <Progress label={x.title} value={(x.n / x.of) * 100} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Look back" className="lg:col-span-2">
          <div className="grid gap-4 md:grid-cols-2">
            {box('well', 'What went well?', 'Even one thing.')}
            {box('hard', 'What got in the way?', 'Be honest with yourself.')}
            <div className="md:col-span-2">
              <label htmlFor="different" className="mb-1 block font-medium">What will I do differently next week?</label>
              <textarea id="different" rows={3} maxLength={5000} value={week.nextWeek} placeholder="One change, small enough to actually do." onChange={(e) => updateWeek(monday, (w) => { w.nextWeek = e.target.value; })} className={inputClass} />
            </div>
          </div>
        </Card>
        <div className="lg:col-span-2"><FocusGoals monday={addDays(monday, 7)} title="Focus for next week" /></div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        {review.done
          ? <><p className="flex items-center gap-2 font-semibold text-accent"><Check size={20} aria-hidden />Review done</p><Button variant="text" onClick={() => write({ done: false })}>Reopen</Button></>
          : <Button variant="primary" className="min-h-12 px-6 text-base" onClick={(e) => { celebrate(e.currentTarget, true); write({ done: true }); toast('Week closed. On to the next one.'); }}>Finish the review</Button>}
      </div>
    </>
  );
}
