import { Check, Flame, Plus } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { HABIT_SOURCES, newId, type HabitItem, type HabitSource } from '../model';
import { addDays, longDate, useToday, weekDays, weekdayShort, weekStart } from '../lib/date';
import { kept, often, SOURCE_LABEL, streak, type Streak } from '../lib/habits';
import { plural } from '../lib/format';
import { celebrate } from '../lib/fx';
import { go, openForm } from '../ui-store';
import { Button, Card, Checkbox, EditDelete, Empty, PageHead } from '../components/ui';

type Draft = Pick<HabitItem, 'title' | 'source' | 'perWeek'>;
const IDEAS: Draft[] = [
  { title: 'Train', source: 'training', perWeek: 5 }, { title: 'Drink enough water', source: 'water', perWeek: 7 }, { title: 'Read', source: 'reading', perWeek: 7 },
  { title: 'No phone after 10pm', source: 'tick', perWeek: 7 }, { title: 'Write a line about the day', source: 'journal', perWeek: 7 },
];
const add = (h: Draft) => update((d) => { d.habits.push({ id: newId(), ...h }); });

function habitForm(habit?: HabitItem) {
  openForm({
    title: habit ? 'Edit habit' : 'Add a habit',
    fields: [
      { name: 'title', label: 'Habit', required: true, value: habit?.title, placeholder: 'No phone after 10pm' },
      { name: 'perWeek', label: 'How often', type: 'select', value: habit?.perWeek ?? 7, options: [7, 6, 5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: often(n) })) },
      { name: 'source', label: 'What counts as done', type: 'select', value: habit?.source ?? 'tick', options: HABIT_SOURCES.map((s) => ({ value: s, label: SOURCE_LABEL[s] })) },
    ],
    onSave: (v) => {
      const next = { title: v.title!, perWeek: Number(v.perWeek), source: v.source as HabitSource };
      if (!habit) return add(next);
      update((d) => { const x = d.habits.find((h) => h.id === habit.id); if (x) Object.assign(x, next); });
    },
  });
}
const remove = (id: string) => update((d) => {
  removeById(d.habits, id);
  for (const marks of Object.values(d.habitLog)) delete marks[id];
});
const toggle = (id: string, iso: string) => update((d) => {
  const day = (d.habitLog[iso] ??= {});
  if (day[id]) delete day[id];
  else day[id] = true;
});

export const streakText = (s: Streak) => (s.now ? `${plural(s.now, s.unit)} in a row` : 'No streak yet');

/** The last 16 weeks, a column a week, Monday at the top. */
function Grid({ habit, today }: { habit: HabitItem; today: string }) {
  const data = useData((d) => d);
  const start = addDays(weekStart(today), -15 * 7);
  const cells = Array.from({ length: 16 * 7 }, (_, i) => addDays(start, i));
  const on = cells.filter((iso) => iso <= today && kept(data, habit, iso));
  return (
    <svg viewBox="0 0 160 70" className="block w-full max-w-md" role="img" aria-label={`${habit.title}: done on ${plural(on.length, 'day')} in the last 16 weeks`}>
      {cells.map((iso, i) => iso <= today && (
        <rect key={iso} x={Math.floor(i / 7) * 10 + 1} y={(i % 7) * 10 + 1} width="8" height="8" rx="2.2" fill={on.includes(iso) ? 'var(--accent)' : '#2a322d'} stroke={iso === today ? 'var(--accent)' : 'none'}>
          <title>{`${longDate(iso)}: ${on.includes(iso) ? 'done' : 'not done'}`}</title>
        </rect>
      ))}
    </svg>
  );
}

export function Habits() {
  const today = useToday();
  const data = useData((d) => d);
  const { habits } = data;
  const ideas = IDEAS.filter((i) => !habits.some((h) => h.title === i.title || (i.source !== 'tick' && h.source === i.source)));
  return (
    <>
      <PageHead title="Habits" sub="Small things, often. Today never breaks a streak until it’s over." action={<Button variant="primary" icon={Plus} onClick={() => habitForm()}>Add a habit</Button>} />
      {habits.length === 0 && <div className="mb-5"><Empty>No habits yet. Start with one or two from below, or add your own.</Empty></div>}
      <ul className="grid items-start gap-5 lg:grid-cols-2">
        {habits.map((h) => {
          const s = streak(data, h, today);
          return (
            <li key={h.id} className="lit min-w-0 rounded-2xl p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><h2 className="break-words text-xl font-semibold">{h.title}</h2><p className="text-sm text-soft">{often(h.perWeek)}. {h.source === 'tick' ? 'You tick it.' : `Counts itself ${SOURCE_LABEL[h.source].replace('When I', 'when you').replace(' my ', ' your ')}.`}</p></div>
                <EditDelete name={h.title} onEdit={() => habitForm(h)} onDelete={() => remove(h.id)} />
              </div>
              <p className="my-4 flex flex-wrap items-baseline gap-x-6 gap-y-1">
                <span><Flame size={22} aria-hidden className={`mr-1 inline align-[-3px] ${s.now ? 'text-accent' : 'text-edge'}`} /><span className="font-display text-3xl font-bold tabular-nums">{s.now}</span> <span className="text-soft">{s.unit === 'day' ? (s.now === 1 ? 'day' : 'days') : s.now === 1 ? 'week' : 'weeks'} in a row</span></span>
                <span className="text-soft">Best: <span className="font-semibold tabular-nums text-ink">{plural(s.best, s.unit)}</span></span>
              </p>
              <Grid habit={h} today={today} />
              <div role="group" aria-label={`${h.title}, last 7 days`} className="mt-4 grid grid-cols-7 gap-1.5">
                {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((iso) => {
                  const on = kept(data, h, iso);
                  return (
                    <button key={iso} type="button" aria-pressed={on} aria-label={`${longDate(iso)}, ${on ? 'done' : 'not done'}`} title={h.source === 'tick' ? undefined : 'Open this day to change it'}
                      onClick={(e) => { if (h.source !== 'tick') return go('today', iso === today ? undefined : iso); if (!on) celebrate(e.currentTarget); toggle(h.id, iso); }}
                      className={`grid min-h-12 place-items-center content-center rounded-lg border text-xs transition active:scale-95 ${on ? 'border-accent bg-accent font-semibold text-on-accent' : 'border-edge/60 text-soft hover:border-accent'}`}>
                      {weekdayShort(iso)}{on ? <Check size={15} strokeWidth={3} aria-hidden /> : <span aria-hidden>{Number(iso.slice(8))}</span>}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      {ideas.length > 0 && (
        <Card title="Ideas to start with" className="mt-5">
          <div className="flex flex-wrap gap-2">{ideas.map((i) => <Button key={i.title} icon={Plus} onClick={() => add(i)}>{i.title}, {often(i.perWeek).toLowerCase()}</Button>)}</div>
        </Card>
      )}
    </>
  );
}

export function HabitsToday({ iso }: { iso: string }) {
  const today = useToday();
  const data = useData((d) => d);
  if (!data.habits.length) return null;
  const week = weekDays(weekStart(iso));
  return (
    <Card title="Habits" action={<Button variant="text" onClick={() => go('habits')}>See streaks</Button>}>
      <ul className="grid gap-3">
        {data.habits.map((h) => {
          const on = kept(data, h, iso), s = streak(data, h, today);
          const count = week.filter((d) => kept(data, h, d)).length;
          return (
            <li key={h.id} className="flex items-center gap-3 pl-1">
              {h.source === 'tick'
                ? <Checkbox checked={on} label={`Habit: ${h.title}`} onChange={() => toggle(h.id, iso)} />
                : <span role="img" aria-label={on ? 'Done' : 'Not done yet'} className={`grid size-[22px] shrink-0 place-items-center rounded-full border ${on ? 'border-accent text-accent' : 'border-dashed border-edge'}`}>{on && <Check size={14} strokeWidth={3} aria-hidden />}</span>}
              <span className="min-w-0 flex-1 break-words">{h.title}<span className="block text-sm text-soft">{h.perWeek < 7 ? `${count} of ${h.perWeek} this week` : h.source === 'tick' ? 'Every day' : SOURCE_LABEL[h.source]}</span></span>
              <span title={streakText(s)} aria-label={streakText(s)} role="img" className={`flex shrink-0 items-center gap-1 font-display text-lg font-bold tabular-nums ${s.now ? 'text-accent' : 'text-soft'}`}><Flame size={17} aria-hidden />{s.now}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
