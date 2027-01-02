import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { newId, SPLIT_KEYS, type JarItem, type SpendMonthData, type SplitKey } from '../model';
import { addMonths, monthName, monthOf, monthYear, useToday, yearMonths } from '../lib/date';
import { parseNumber, pct, rupees } from '../lib/format';
import { celebrate } from '../lib/fx';
import { openForm, toast } from '../ui-store';
import { Button, Card, Checkbox, EditDelete, Empty, ExampleNote, IconButton, PageHead, Progress, QuickAdd } from '../components/ui';

const SPLIT_LABEL: Record<SplitKey, string> = { index: 'Index funds', stocks: 'Stocks', retirement: 'Retirement', gold: 'Gold' };
const amount = (s: string | undefined) => parseNumber(s ?? '') ?? 0;

function jarForm(jar?: JarItem) {
  openForm({
    title: jar ? 'Edit jar' : 'Add a savings jar',
    fields: [
      { name: 'name', label: 'Name', required: true, value: jar?.name, placeholder: 'New laptop' },
      { name: 'saved', label: 'Saved so far (₹)', type: 'money', required: true, value: jar?.saved ?? 0, half: true },
      { name: 'target', label: 'Target (₹)', type: 'money', required: true, min: 1, value: jar?.target, half: true },
    ],
    onSave: (v) => update((d) => {
      const next = { name: v.name!, saved: amount(v.saved), target: amount(v.target) };
      const found = jar && d.money.jars.find((j) => j.id === jar.id);
      if (found) Object.assign(found, next);
      else d.money.jars.push({ id: newId(), ...next });
    }),
  });
}
const addMoney = (jar: JarItem) => openForm({
  title: `Add money to ${jar.name}`, submit: 'Add',
  fields: [{ name: 'add', label: 'Amount (₹)', type: 'money', required: true, min: 1 }],
  onSave: (v) => {
    update((d) => { const x = d.money.jars.find((j) => j.id === jar.id); if (x) x.saved += amount(v.add); });
    celebrate(null, jar.saved < jar.target && jar.saved + amount(v.add) >= jar.target);
  },
});

function Jars() {
  const jars = useData((d) => d.money.jars);
  const saved = jars.reduce((n, j) => n + j.saved, 0);
  const target = jars.reduce((n, j) => n + j.target, 0);
  return (
    <Card title="Savings jars" action={<Button icon={Plus} onClick={() => jarForm()}>Jar</Button>}>
      <p className="font-display text-4xl font-bold tabular-nums sm:text-5xl">{rupees(saved)}</p>
      <p className="mb-3 mt-1 text-soft">{jars.length ? `saved of ${rupees(target)}, ${pct(saved, target)}% of the way` : 'saved so far'}</p>
      <Progress label="Total saved" value={pct(saved, target)} />
      {jars.length === 0 && <div className="mt-5"><Empty>No jars yet. Add one for the next thing you’re saving for.</Empty></div>}
      <ul className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2">
        {jars.map((j) => (
          <li key={j.id} className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 break-words text-base font-semibold">{j.name}</h3>
              <EditDelete name={j.name} onEdit={() => jarForm(j)} onDelete={() => update((d) => removeById(d.money.jars, j.id))} />
            </div>
            <p className="mb-2 tabular-nums"><span className="font-semibold">{rupees(j.saved)}</span> <span className="text-soft">of {rupees(j.target)}</span></p>
            <Progress label={j.name} value={pct(j.saved, j.target)} />
            <div className="mt-2 flex items-center justify-between">
              <span className={`text-sm tabular-nums ${j.saved >= j.target ? 'text-accent' : 'text-soft'}`}>{j.saved >= j.target ? 'Full' : `${pct(j.saved, j.target)}%, ${rupees(j.target - j.saved)} to go`}</span>
              <Button variant="text" icon={Plus} onClick={() => addMoney(j)}>Add money</Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Investing() {
  const today = useToday();
  const year = useData((d) => d.settings.year);
  const { monthlyTarget, split, done } = useData((d) => d.money.investing);
  const months = yearMonths(year);
  const now = monthOf(today);
  const invested = months.reduce((n, m) => n + (done[m] ?? 0), 0);
  const open = months.filter((m) => done[m] === undefined && m >= now).length;
  const missed = months.filter((m) => done[m] === undefined && m < now).length;
  const doneCount = months.filter((m) => done[m] !== undefined).length;

  const edit = () => openForm({
    title: 'Edit monthly investing',
    fields: [
      { name: 'target', label: 'Amount each month (₹)', type: 'money', required: true, value: monthlyTarget },
      ...SPLIT_KEYS.map((k) => ({ name: k, label: `${SPLIT_LABEL[k]} %`, type: 'number' as const, required: true, max: 100, value: split[k], half: true })),
    ],
    validate: (v) => {
      const sum = SPLIT_KEYS.reduce((n, k) => n + amount(v[k]), 0);
      return Math.abs(sum - 100) > 0.01 ? { index: `The four parts add up to ${Math.round(sum * 100) / 100}%. They need to make 100%.` } : ({} as Record<string, string>);
    },
    onSave: (v) => update((d) => {
      d.money.investing.monthlyTarget = amount(v.target);
      for (const k of SPLIT_KEYS) d.money.investing.split[k] = amount(v[k]);
    }),
  });

  return (
    <Card title="Monthly investing" action={<Button icon={Pencil} onClick={edit}>Edit plan</Button>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="font-display text-3xl font-bold tabular-nums">{rupees(invested)}</p>
          <p className="text-soft">invested so far, {doneCount} of 12 months</p>
        </div>
        <div>
          <p className="font-display text-3xl font-bold tabular-nums">{rupees(invested + open * monthlyTarget)}</p>
          <p className="text-soft">by December if you never skip{missed ? ` from here (${missed} missed)` : ''}</p>
        </div>
      </div>
      <p className="mb-2 mt-5">{monthlyTarget ? `${rupees(monthlyTarget)} a month. Tick each month once it’s invested.` : 'Set how much you want to invest each month to start.'}</p>
      <div role="group" aria-label={`Months invested in ${year}`} className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
        {months.map((m) => {
          const on = done[m] !== undefined;
          return (
            <button key={m} type="button" aria-pressed={on} title={on ? `${monthName(m)}: ${rupees(done[m]!)}` : monthName(m)} aria-label={`${monthName(m)} invested`}
              onClick={(e) => { if (!on && !monthlyTarget) return edit(); update((d) => { const x = d.money.investing.done; if (on) delete x[m]; else x[m] = monthlyTarget; }); if (!on) celebrate(e.currentTarget, doneCount === 11); }}
              className={`grid h-12 place-items-center rounded-lg border font-semibold transition active:scale-90 ${on ? 'border-accent bg-accent text-on-accent' : m === now ? 'border-accent text-ink' : 'border-line text-soft hover:border-edge hover:text-ink'}`}>
              {on ? <span className="flex animate-pop flex-col items-center leading-none">{monthName(m)[0]}<Check size={12} strokeWidth={4} aria-hidden /></span> : monthName(m)[0]}
            </button>
          );
        })}
      </div>
      <h3 className="mb-3 mt-6 text-base font-semibold">Where each month goes</h3>
      <ul className="grid gap-3">
        {SPLIT_KEYS.map((k) => (
          <li key={k} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
            <span>{SPLIT_LABEL[k]}</span>
            <Progress label={SPLIT_LABEL[k]} value={split[k]} />
            <span className="min-w-28 text-right text-sm tabular-nums"><span className="text-soft">{split[k]}%</span> {rupees((monthlyTarget * split[k]) / 100)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-soft">Counts only what you put in. Market gains and losses are not guessed.</p>
    </Card>
  );
}

/** A fresh month starts from the last one's budget and category names, at zero. */
export function spendingIn(all: Record<string, SpendMonthData>, month: string): SpendMonthData {
  if (all[month]) return all[month];
  const earlier = Object.keys(all).filter((m) => m < month).sort().at(-1);
  return earlier ? { budget: all[earlier]!.budget, categories: all[earlier]!.categories.map((c) => ({ ...c, amount: 0 })) } : { budget: 0, categories: [] };
}

function Spending() {
  const today = useToday();
  const [picked, setPicked] = useState<string | null>(null);
  const month = picked ?? monthOf(today);
  const all = useData((d) => d.money.spending);
  const data = spendingIn(all, month);
  const change = (recipe: (m: SpendMonthData) => void) => update((d) => {
    d.money.spending[month] ??= structuredClone(data);
    recipe(d.money.spending[month]!);
  });
  const spent = data.categories.reduce((n, c) => n + c.amount, 0);
  const left = data.budget - spent;
  const top = [...data.categories].sort((a, b) => b.amount - a.amount);
  const most = Math.max(...top.map((c) => c.amount), 1);

  const categoryForm = (c?: SpendMonthData['categories'][number]) => openForm({
    title: c ? 'Edit category' : 'Add a category',
    fields: [
      { name: 'name', label: 'Category', required: true, value: c?.name },
      { name: 'amount', label: `Spent in ${monthName(month)} (₹)`, type: 'money', required: true, value: c?.amount ?? 0 },
    ],
    onSave: (v) => change((m) => {
      const next = { name: v.name!, amount: amount(v.amount) };
      const found = c && m.categories.find((x) => x.id === c.id);
      if (found) Object.assign(found, next);
      else m.categories.push({ id: newId(), ...next });
    }),
  });
  const addSpend = (id: string, name: string) => openForm({
    title: `Add to ${name}`, submit: 'Add', fields: [{ name: 'add', label: 'Amount spent (₹)', type: 'money', required: true, min: 1 }],
    onSave: (v) => change((m) => { const x = m.categories.find((y) => y.id === id); if (x) x.amount += amount(v.add); }),
  });
  const budgetForm = () => openForm({
    title: `Budget for ${monthYear(month)}`, fields: [{ name: 'budget', label: 'Budget (₹)', type: 'money', required: true, value: data.budget }],
    onSave: (v) => change((m) => { m.budget = amount(v.budget); }),
  });

  return (
    <Card title={`Spending in ${monthYear(month)}`} action={
      <div className="flex">
        <IconButton label="Previous month" icon={ChevronLeft} onClick={() => setPicked(addMonths(month, -1))} />
        <IconButton label="Next month" icon={ChevronRight} onClick={() => setPicked(addMonths(month, 1))} />
      </div>}>
      <dl className="mb-4 grid grid-cols-3 gap-2">
        {([['Budget', data.budget], ['Spent', spent], [left < 0 ? 'Over by' : 'Remaining', Math.abs(left)]] as const).map(([k, n], i) => (
          <div key={k} className="min-w-0">
            <dt className="text-sm text-soft">{k}</dt>
            <dd className={`break-words font-display text-lg font-bold tabular-nums sm:text-2xl ${i === 2 && left < 0 ? 'text-warn' : ''}`}>{rupees(n)}</dd>
          </div>
        ))}
      </dl>
      <Progress label="Budget used" value={data.budget ? (spent / data.budget) * 100 : 0} warn={left < 0} />
      <div className="my-3 flex flex-wrap gap-2">
        <Button icon={Pencil} onClick={budgetForm}>Budget</Button>
        <Button icon={Plus} onClick={() => categoryForm()}>Category</Button>
      </div>
      <h3 className="mb-1 mt-5 text-base font-semibold">Top categories</h3>
      {top.length === 0 && <Empty>No categories yet. Add where the money goes.</Empty>}
      <ul>
        {top.map((c) => (
          <li key={c.id} className="py-2">
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 break-words">{c.name}</span>
              <span className="mr-1 font-semibold tabular-nums">{rupees(c.amount)}</span>
              <IconButton label={`Add spending to ${c.name}`} icon={Plus} onClick={() => addSpend(c.id, c.name)} />
              <EditDelete name={c.name} onEdit={() => categoryForm(c)} onDelete={() => change((m) => removeById(m.categories, c.id))} />
            </div>
            <div className="h-1.5" title={`${c.name}: ${rupees(c.amount)}, ${pct(c.amount, spent)}% of spending`}><div className="h-full bar rounded-r bg-accent transition-[width] duration-500" style={{ width: `${(c.amount / most) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SafetyNet() {
  const items = useData((d) => d.money.safetyNet);
  const done = items.filter((i) => i.done).length;
  return (
    <Card title="Safety net" action={<span className="text-soft"><span className="font-semibold text-ink">{done} of {items.length}</span> in place</span>}>
      <Progress label="Safety net" value={pct(done, items.length)} />
      <ul className="mt-3">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-1 pl-1">
            <Checkbox checked={i.done} label={`In place: ${i.title}`} onChange={() => update((d) => { const x = d.money.safetyNet.find((y) => y.id === i.id); if (x) x.done = !x.done; })} />
            <span className={`min-w-0 flex-1 break-words ${i.done ? 'text-soft' : ''}`}>{i.title}</span>
            <EditDelete name={i.title} onDelete={() => update((d) => removeById(d.money.safetyNet, i.id))} onEdit={() => openForm({
              title: 'Edit item', fields: [{ name: 'title', label: 'Item', required: true, value: i.title }],
              onSave: (v) => update((d) => { const x = d.money.safetyNet.find((y) => y.id === i.id); if (x) x.title = v.title!; }),
            })} />
          </li>
        ))}
      </ul>
      <QuickAdd label="Add a safety net item" placeholder="Add your own" onAdd={(title) => { update((d) => { d.money.safetyNet.push({ id: newId(), title, done: false }); }); toast('Added'); }} />
    </Card>
  );
}

export function Money() {
  const hidden = useData((d) => d.hiddenNotes.money);
  return (
    <>
      <PageHead title="Money" sub="What you’re saving, investing and spending." />
      {!hidden && <ExampleNote onHide={() => update((d) => { d.hiddenNotes.money = true; })}>Every amount here is a stand-in. Put in your own, then hide this.</ExampleNote>}
      <div className="grid gap-5">
        <Jars />
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="grid min-w-0 gap-5"><Investing /><SafetyNet /></div>
          <Spending />
        </div>
      </div>
    </>
  );
}
