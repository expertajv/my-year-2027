import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { MOODS, type AppData } from '../model';
import { useData } from '../store';
import { useToday } from '../lib/date';
import { num, plural, rupees } from '../lib/format';
import { ENOUGH, moodWhen, RANGES, rangeStart, ticks, trend, type Measure, type Range } from '../lib/trends';
import { Card, PageHead } from '../components/ui';
import { MOOD_INFO } from './Today';

const RANGE_LABEL: Record<Range, string> = { '30d': '30 days', '12w': '12 weeks', year: 'This year' };
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const moodName = (v: number) => MOOD_INFO[MOODS[Math.max(0, Math.min(4, Math.round(v) - 1))]!].label;
const days = (n: number) => plural(n, 'day');

interface Look { title: string; say: (n: number) => string; tick?: (n: number) => string; empty: string; target?: (t: AppData['settings']['targets'], r: Range) => number }
const LOOK: Record<Measure, Look> = {
  sleep: { title: 'Sleep', say: (n) => `${num(n)} h`, empty: 'No sleep logged in this time.', target: (t) => t.sleep },
  mood: { title: 'Mood', say: (n) => `${moodName(n)} (${num(n)} of 5)`, empty: 'No moods picked in this time.' },
  training: { title: 'Training', say: days, empty: 'No training logged in this time.', target: (t, r) => (r === 'year' ? 0 : t.training) },
  spending: { title: 'Spending', say: rupees, tick: (n) => `₹${compact.format(n)}`, empty: 'No expenses in this time.' },
  water: { title: 'Water', say: (n) => plural(Math.round(n * 10) / 10, 'glass', 'glasses'), empty: 'No water logged in this time.', target: (t) => t.water },
  reading: { title: 'Reading', say: (n) => `${num(Math.round(n))} min`, empty: 'No reading logged in this time.', target: (t) => t.reading },
  steps: { title: 'Steps', say: (n) => num(Math.round(n)), tick: (n) => compact.format(n), empty: 'No steps logged in this time.', target: (t) => t.steps },
};

function Chart({ measure, range, today, note }: { measure: Measure; range: Range; today: string; note?: ReactNode }) {
  const data = useData((d) => d);
  const look = LOOK[measure];
  const t = trend(data, measure, range, today);
  const [at, setAt] = useState<number | null>(null);
  const { points } = t;
  const mood = measure === 'mood', total = measure === 'training' || measure === 'spending';
  const target = look.target?.(data.settings.targets, range) ?? 0;
  const values = points.map((p) => p.value ?? 0);
  const lines = mood ? [1, 2, 3, 4, 5] : ticks(Math.max(...values, target));
  const top = mood ? 5.5 : lines.at(-1)!;
  const low = mood ? 0.5 : 0;
  const y = (v: number) => ((v - low) / (top - low)) * 100;
  const last = points.findLastIndex((p) => !p.ahead);
  const picked = at === null ? null : points[Math.min(at, last)];
  const gap = t.overall !== null && t.before !== null ? t.overall - t.before : null;
  const size = (n: number) => (mood ? num(n) : look.say(n));
  const change = gap === null ? '' : size(Math.abs(gap)) === size(0) ? 'Same as the time before' : `${size(Math.abs(gap))} ${gap > 0 ? 'more' : 'less'} than the time before`.replace(mood ? / (more|less) than/ : /$^/, gap > 0 ? ' points better than' : ' points lower than');
  const every = points.length === 30 ? 7 : points.length === 12 && range === '12w' ? 3 : 1;
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.floor(((e.clientX - box.left) / box.width) * points.length))));
  };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (at ?? last + 1) - 1, ArrowRight: (at ?? last - 1) + 1, Home: 0, End: last }[e.key];
    if (e.key === 'Escape') setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(last, to)));
  };
  const say = (v: number | null) => (v === null ? 'nothing logged' : look.say(v));
  return (
    <Card title={look.title}>
      {points.every((p) => p.value === null) ? <p className="py-6 text-soft">{look.empty}</p> : <>
        <p className="font-display text-3xl font-bold tabular-nums">{t.overall === null ? '–' : look.say(t.overall)}</p>
        <p className="min-h-6 text-sm text-soft">
          {t.overall === null ? 'The average starts tomorrow' : total ? 'in total' : `average over ${days(t.logged)}`}{change && `. ${change}`}
        </p>
        <p aria-live="polite" className="mb-2 mt-3 min-h-6 text-sm tabular-nums">{picked ? <><span className="text-soft">{picked.label}:</span> <span className="font-semibold">{say(picked.value)}</span></> : <span className="text-soft">Point at or tap the chart for details</span>}</p>
        <div className="flex gap-2">
          <div aria-hidden className={`relative h-40 shrink-0 text-right text-xs tabular-nums text-soft ${mood ? 'w-10' : 'w-9'}`}>
            {lines.map((v) => <span key={v} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${y(v)}%` }}>{mood ? moodName(v) : (look.tick ?? num)(v)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div role="group" tabIndex={0} aria-label={`${look.title} chart. Use the left and right arrow keys to read each ${range === 'year' ? 'month' : points.length === 30 ? 'day' : 'week'}.`}
              onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }} onKeyDown={key} onBlur={() => setAt(null)} className="relative h-40 touch-pan-y rounded">
              {lines.map((v) => <span key={v} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${y(v)}%` }} />)}
              <div aria-hidden className="absolute inset-0 flex">
                {points.map((p, i) => (
                  <span key={p.key} className={`relative h-full min-w-0 flex-1 px-px ${i === at ? 'bg-ink/10' : ''}`}>
                    {p.value !== null && (mood
                      ? <span className="absolute left-1/2 size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-accent" style={{ bottom: `${y(p.value)}%` }} />
                      : <span className="absolute inset-x-px bottom-0 mx-auto max-w-7 rounded-t bg-accent transition-[height] duration-500" style={{ height: `max(2px, ${y(p.value)}%)` }} />)}
                  </span>
                ))}
              </div>
              {target > 0 && <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-ink/70" style={{ bottom: `${y(target)}%` }} />}
            </div>
            <div aria-hidden className="mt-1.5 flex text-xs text-soft">
              {points.map((p, i) => <span key={p.key} className="relative h-4 min-w-0 flex-1">{(points.length - 1 - i) % every === 0 && <span className={`absolute whitespace-nowrap ${every > 1 && i === points.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{p.short}</span>}</span>)}
            </div>
          </div>
        </div>
        {target > 0 && <p className="mt-2 text-sm text-soft">Dashed line: your target, {look.say(target)}{measure === 'training' ? ' a week' : ''}.</p>}
        {note && <p className="mt-2 text-sm text-soft">{note}</p>}
        <details className="mt-2 text-sm">
          <summary className="inline-block rounded py-2 text-accent">See the numbers</summary>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full"><caption className="sr-only">{look.title}</caption>
              <thead className="sr-only"><tr><th scope="col">When</th><th scope="col">{look.title}</th></tr></thead>
              <tbody>{points.filter((p) => p.value !== null).reverse().map((p) => <tr key={p.key} className="border-t border-line"><th scope="row" className="py-1.5 pr-3 text-left font-normal text-soft">{p.label}</th><td className="py-1.5 text-right tabular-nums">{look.say(p.value!)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </>}
    </Card>
  );
}

function Links({ range, today }: { range: Range; today: string }) {
  const data = useData((d) => d);
  const { targets } = data.settings;
  const from = rangeStart(range, today);
  const rows = [
    { on: 'days you trained', off: 'days you didn’t', link: moodWhen(data, from, today, (d) => d.trackers.training > 0) },
    { on: `${num(targets.sleep)} hours of sleep or more`, off: 'less sleep', link: moodWhen(data, from, today, (d) => (d.trackers.sleep > 0 ? d.trackers.sleep >= targets.sleep : null)) },
    { on: `${num(targets.steps)} steps or more`, off: 'fewer steps', link: moodWhen(data, from, today, (d) => (d.trackers.steps > 0 ? d.trackers.steps >= targets.steps : null)) },
  ];
  return (
    <Card title="What your mood goes with" className="lg:col-span-2">
      <ul className="grid gap-5 md:grid-cols-3">
        {rows.map(({ on, off, link }) => {
          const ready = link.yesDays >= ENOUGH && link.noDays >= ENOUGH;
          const gap = link.yes - link.no;
          return (
            <li key={on} className="min-w-0">
              <p className="font-semibold">{!ready ? 'Not enough days yet' : Math.abs(gap) < 0.3 ? 'About the same' : gap > 0 ? 'Better mood' : 'Lower mood'}</p>
              <p className="text-sm text-soft">{ready ? `${num(link.yes)} of 5 with ${on}, ${num(link.no)} with ${off}.`.replace('with days', 'on days').replace('with days', 'on days')
                : `Needs ${ENOUGH} days of each with a mood. So far: ${link.yesDays} with ${on}, ${link.noDays} with ${off}.`.replace('with days', 'on days').replace('with days', 'on days')}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-soft">These things happened together. That doesn’t prove one caused the other.</p>
    </Card>
  );
}

export function Trends() {
  const today = useToday();
  const [range, setRange] = useState<Range>('30d');
  const undated = useData((d) => Object.values(d.money.spending).some((m) => m.categories.some((c) => c.amount > 0)));
  const notes: Partial<Record<Measure, string>> = {
    spending: range !== 'year' && undated ? 'Counts expenses with a date. Amounts typed in for a whole month show under This year.' : undefined,
    ...Object.fromEntries((['water', 'reading', 'steps'] as const).map((k) => [k, 'Averages leave out today until it’s over.'])),
  };
  const chart = (m: Measure) => <Chart key={`${m}${range}`} measure={m} range={range} today={today} note={notes[m]} />;
  return (
    <>
      <PageHead title="Trends" sub="How your days add up. Days with nothing logged are left out, not counted as zero."
        action={<div role="group" aria-label="Time shown" className="flex gap-1 rounded-xl border border-line bg-card p-1">
          {RANGES.map((r) => <button key={r} type="button" aria-pressed={r === range} onClick={() => setRange(r)} className={`min-h-10 rounded-lg px-3 text-sm font-medium transition ${r === range ? 'bg-accent text-on-accent' : 'text-soft hover:text-ink'}`}>{RANGE_LABEL[r]}</button>)}
        </div>} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {chart('sleep')}{chart('mood')}
        <Links range={range} today={today} />
        {chart('training')}{chart('spending')}{chart('water')}{chart('reading')}{chart('steps')}
      </div>
    </>
  );
}
