import { Cake, CalendarDays, Plane, Plus, RefreshCw, type LucideIcon } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { EVENT_TYPES, MAX_MONTH_FOCUS, newId, type EventItem } from '../model';
import { longDate, monthName, monthOf, useToday, yearMonths } from '../lib/date';
import { pct } from '../lib/format';
import { confirmDelete, go, openForm } from '../ui-store';
import { Button, Checkbox, PageHead, Progress } from '../components/ui';

type EventType = EventItem['type'];
const EVENTS: Record<EventType, { label: string; icon: LucideIcon }> = {
  birthday: { label: 'Birthday', icon: Cake }, renewal: { label: 'Renewal or deadline', icon: RefreshCw }, trip: { label: 'Trip', icon: Plane }, other: { label: 'Something else', icon: CalendarDays },
};

function focusForm(month: string, item?: { id: string; title: string }) {
  openForm({
    title: `${item ? 'Edit' : 'Add a'} focus for ${monthName(month)}`,
    fields: [{ name: 'title', label: 'Focus', required: true, value: item?.title }],
    onSave: (v) => update((d) => {
      const list = (d.monthFocus[month] ??= []);
      const found = item && list.find((x) => x.id === item.id);
      if (found) found.title = v.title!;
      else if (list.length < MAX_MONTH_FOCUS) list.push({ id: newId(), title: v.title!, done: false });
    }),
    onDelete: item && (() => confirmDelete(item.title, () => update((d) => removeById(d.monthFocus[month]!, item.id)))),
  });
}
function eventForm(year: number, date: string, event?: EventItem) {
  openForm({
    title: event ? 'Edit date' : 'Add a date',
    fields: [
      { name: 'title', label: 'What', required: true, value: event?.title, placeholder: 'Mum’s birthday' },
      { name: 'date', label: 'Date', type: 'date', required: true, value: event?.date ?? date, half: true },
      { name: 'type', label: 'Type', type: 'select', value: event?.type ?? 'birthday', half: true, options: EVENT_TYPES.map((t) => ({ value: t, label: EVENTS[t].label })) },
    ],
    validate: (v): Record<string, string> => (v.date && !v.date.startsWith(`${year}-`) ? { date: `Pick a date in ${year}.` } : {}),
    onSave: (v) => update((d) => {
      const next = { title: v.title!, date: v.date!, type: v.type as EventType };
      const found = event && d.events.find((e) => e.id === event.id);
      if (found) Object.assign(found, next);
      else d.events.push({ id: newId(), ...next });
    }),
    onDelete: event && (() => confirmDelete(event.title, () => update((d) => removeById(d.events, event.id)))),
  });
}

export function Year() {
  const today = useToday();
  const year = useData((d) => d.settings.year);
  const focus = useData((d) => d.monthFocus);
  const events = useData((d) => d.events);
  const trips = useData((d) => d.trips);
  const months = yearMonths(year);
  const all = months.flatMap((m) => focus[m] ?? []);
  const now = monthOf(today);
  const upcoming = events.filter((e) => e.date >= today && e.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const row = 'flex w-full items-start gap-2.5 rounded-lg py-1 text-left hover:text-accent';
  return (
    <>
      <PageHead title={`${year}, month by month`} sub={<>{all.filter((f) => f.done).length} of {all.length} focus items done.{upcoming && ` Next date: ${upcoming.title}, ${longDate(upcoming.date)}.`}</>}
        action={<Button variant="primary" icon={Plus} onClick={() => eventForm(year, today.startsWith(`${year}-`) ? today : `${year}-01-01`)}>Add a date</Button>} />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {months.map((m) => {
          const items = focus[m] ?? [];
          const done = items.filter((i) => i.done).length;
          const dates = events.filter((e) => monthOf(e.date) === m).sort((a, b) => a.date.localeCompare(b.date));
          const going = trips.filter((t) => t.month === m);
          return (
            <li key={m} className={`flex min-w-0 flex-col lit rounded-2xl p-4 ${m === now ? 'is-now' : ''}`}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-xl font-semibold">{monthName(m)}</h2>
                <span className="text-sm tabular-nums text-soft">{items.length ? `${done} of ${items.length}` : 'No focus yet'}</span>
              </div>
              <Progress label={`${monthName(m)} progress`} value={pct(done, items.length)} />
              <ul className="mt-3">
                {items.map((i) => (
                  <li key={i.id} className="flex items-start gap-3 py-1 pl-1">
                    <Checkbox checked={i.done} label={`Done: ${i.title}`} onChange={() => update((d) => { const x = d.monthFocus[m]!.find((y) => y.id === i.id); if (x) x.done = !x.done; })} />
                    <button type="button" aria-label={`Edit ${i.title}`} onClick={() => focusForm(m, i)} className={`min-w-0 flex-1 break-words rounded text-left hover:text-accent ${i.done ? 'text-soft line-through' : ''}`}>{i.title}</button>
                  </li>
                ))}
              </ul>
              {(dates.length > 0 || going.length > 0) && (
                <ul className="mt-2 border-t border-line pt-2 text-sm">
                  {dates.map((e) => {
                    const { icon: Icon, label } = EVENTS[e.type];
                    return (
                      <li key={e.id}><button type="button" onClick={() => eventForm(year, e.date, e)} className={row} aria-label={`Edit ${e.title}, ${longDate(e.date)}`}>
                        <span className="w-5 shrink-0 text-right font-semibold tabular-nums">{Number(e.date.slice(8))}</span>
                        <Icon size={15} className="mt-0.5 shrink-0 text-accent" aria-label={label} />
                        <span className="min-w-0 break-words">{e.title}</span>
                      </button></li>
                    );
                  })}
                  {going.map((t) => (
                    <li key={t.id}><button type="button" onClick={() => go('places')} className={row}>
                      <span className="w-5 shrink-0" /><Plane size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                      <span className="min-w-0 break-words">{t.city} <span className="text-soft">({t.status})</span></span>
                    </button></li>
                  ))}
                </ul>
              )}
              <div className="-mx-2 mt-auto flex flex-wrap pt-2">
                {items.length < MAX_MONTH_FOCUS && <Button variant="text" icon={Plus} aria-label={`Add a focus for ${monthName(m)}`} onClick={() => focusForm(m)}>Focus</Button>}
                <Button variant="text" icon={Plus} aria-label={`Add a date in ${monthName(m)}`} onClick={() => eventForm(year, `${m}-01`)}>Date</Button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
