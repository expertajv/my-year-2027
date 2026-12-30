import { useState } from 'react';
import { Briefcase, ChevronLeft, ChevronRight, Heart, Home, ImagePlus, Plane, Plus, Sparkles, Sprout, Users, type LucideIcon } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { CATEGORIES, newId, type GoalItem } from '../model';
import { addMonths, mediumDate, monthName, monthOf, monthYear, useToday } from '../lib/date';
import { openForm } from '../ui-store';
import { Board, PicturePicker } from '../components/Board';
import { Picture } from '../components/Picture';
import { Button, Card, Checkbox, EditDelete, Empty, IconButton, PageHead, Progress, QuickAdd, Stepper } from '../components/ui';

type Category = GoalItem['category'];
const ICONS: Record<Category, LucideIcon> = { Work: Briefcase, Health: Heart, Dreams: Sparkles, Home, Growth: Sprout, Travel: Plane, Relationships: Users };

function goalForm(category: Category, goal?: GoalItem) {
  openForm({
    title: goal ? 'Edit goal' : 'Add a goal',
    fields: [
      { name: 'title', label: 'Goal', required: true, value: goal?.title },
      { name: 'category', label: 'Category', type: 'select', options: CATEGORIES.map((c) => ({ value: c, label: c })), value: goal?.category ?? category },
      { name: 'nextStep', label: 'Next step', required: true, value: goal?.nextStep, hint: 'The smallest thing you could do this week.' },
      { name: 'progress', label: 'Progress %', type: 'number', required: true, whole: true, max: 100, value: goal?.progress ?? 0, half: true },
      { name: 'targetDate', label: 'Target date', type: 'date', value: goal?.targetDate, half: true },
    ],
    onSave: (v) => update((d) => {
      const next = { title: v.title!, category: v.category as Category, nextStep: v.nextStep!, progress: Number(v.progress), targetDate: v.targetDate || null };
      const found = goal && d.goals.find((g) => g.id === goal.id);
      if (found) Object.assign(found, next);
      else d.goals.push({ id: newId(), ...next });
    }),
  });
}

function TryList() {
  const today = useToday();
  const year = useData((d) => d.settings.year);
  // Before the year starts this shows January, after it ends December.
  const now = monthOf(today);
  const home = now < `${year}-01` ? `${year}-01` : now > `${year}-12` ? `${year}-12` : now;
  const [picked, setPicked] = useState<string | null>(null);
  const month = picked ?? home;
  const list = useData((d) => d.tryLists[month]) ?? [];
  const edit = (id: string, title: string) => openForm({
    title: 'Edit', fields: [{ name: 'title', label: 'Thing to try', required: true, value: title }],
    onSave: (v) => update((d) => { const x = d.tryLists[month]?.find((i) => i.id === id); if (x) x.title = v.title!; }),
  });
  return (
    <Card title={`Things to try in ${monthName(month)}`} className="lg:sticky lg:top-6" action={
      <div className="flex items-center gap-1">
        <IconButton label="Previous month" icon={ChevronLeft} disabled={month <= `${year}-01`} onClick={() => setPicked(addMonths(month, -1))} />
        <IconButton label="Next month" icon={ChevronRight} disabled={month >= `${year}-12`} onClick={() => setPicked(addMonths(month, 1))} />
      </div>}>
      {list.length === 0 && <Empty>Nothing here for {monthYear(month)} yet. Pick something you have never done.</Empty>}
      <ul>
        {list.map((i) => (
          <li key={i.id} className="flex items-start gap-3 py-1.5 pl-1">
            <span className="mt-1.5"><Checkbox checked={i.done} label={`Done: ${i.title}`} onChange={() => update((d) => { const x = d.tryLists[month]!.find((y) => y.id === i.id); if (x) x.done = !x.done; })} /></span>
            <span className={`min-w-0 flex-1 break-words pt-1.5 ${i.done ? 'text-soft line-through' : ''}`}>{i.title}</span>
            <EditDelete name={i.title} onEdit={() => edit(i.id, i.title)} onDelete={() => update((d) => removeById(d.tryLists[month]!, i.id))} />
          </li>
        ))}
      </ul>
      <QuickAdd label={`Add a thing to try in ${monthName(month)}`} placeholder="Something new" onAdd={(title) => update((d) => { (d.tryLists[month] ??= []).push({ id: newId(), title, done: false }); })} />
    </Card>
  );
}

export function Vision() {
  const today = useToday();
  const goals = useData((d) => d.goals);
  const board = useData((d) => d.board);
  const [choosing, setChoosing] = useState<GoalItem | null>(null);
  const [filter, setFilter] = useState<Category | null>(null);
  const shown = CATEGORIES.flatMap((c) => goals.filter((g) => g.category === c && (!filter || c === filter)));
  return (
    <>
      <PageHead title="Vision board" sub="What you want from the year, where you can see it." />
      {choosing && <PicturePicker goal={choosing} onClose={() => setChoosing(null)} />}
      <div role="group" aria-label="Filter by category" className="mb-5 flex flex-wrap gap-2">
        {[null, ...CATEGORIES].map((c) => (
          <button key={c ?? 'all'} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)} className={`min-h-10 rounded-full border px-4 text-sm transition ${filter === c ? 'border-accent font-semibold text-accent' : 'border-line text-soft hover:border-edge hover:text-ink'}`}>
            {c ?? 'All'} <span className="tabular-nums">{c ? goals.filter((g) => g.category === c).length : goals.length}</span>
          </button>
        ))}
      </div>
      <Board filter={filter} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Goals and next steps</h2>
        <Button icon={Plus} onClick={() => goalForm(filter ?? 'Work')}>Add a goal</Button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          {shown.length === 0 && <Empty>{filter ? `No ${filter.toLowerCase()} goals yet.` : 'No goals yet.'} Add one to start.</Empty>}
          <ul className="grid gap-4 sm:grid-cols-2">
            {shown.map((g) => {
              const Icon = ICONS[g.category];
              const cover = board.find((b) => b.goalId === g.id && b.picture);
              const late = g.targetDate && g.targetDate < today && g.progress < 100;
              return (
                <li key={g.id} className="flex min-w-0 flex-col lit rounded-2xl p-4 transition-colors hover:border-edge/60">
                  {cover
                    ? <button type="button" aria-label={`Change the picture for ${g.title}`} onClick={() => setChoosing(g)} className="-mx-4 -mt-4 mb-3 block h-40 overflow-hidden rounded-t-2xl transition hover:brightness-110"><Picture picture={cover.picture} alt="" /></button>
                    : <button type="button" onClick={() => setChoosing(g)} aria-label={`Add a picture for ${g.title}`} className="-mx-4 -mt-4 mb-3 flex h-16 items-center justify-center gap-2 rounded-t-2xl border-b border-dashed border-line text-sm text-soft transition hover:text-accent"><ImagePlus size={17} aria-hidden />Add a picture</button>}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm text-soft"><Icon size={16} className="text-accent" aria-hidden />{g.category}</span>
                    <EditDelete name={g.title} onEdit={() => goalForm(g.category, g)} onDelete={() => update((d) => removeById(d.goals, g.id))} />
                  </div>
                  <h3 className="mt-1 break-words text-xl font-semibold leading-snug">{g.title}</h3>
                  <p className="mb-4 mt-2 break-words text-soft"><span className="font-medium text-ink">Next step:</span> {g.nextStep}</p>
                  <div className="mt-auto">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-display text-xl font-bold tabular-nums">{g.progress}%</span>
                      <Stepper label={`progress on ${g.title}, percent`} value={g.progress} step={5} max={100} whole onChange={(n) => update((d) => { const x = d.goals.find((y) => y.id === g.id); if (x) x.progress = n; })} />
                    </div>
                    <Progress label={`${g.title} progress`} value={g.progress} />
                    <p className={`mt-2 text-sm ${late ? 'text-warn' : 'text-soft'}`}>{g.progress >= 100 ? 'Reached' : g.targetDate ? `${late ? 'Was due' : 'By'} ${mediumDate(g.targetDate)}` : 'No target date'}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <TryList />
      </div>
    </>
  );
}
