import { Plus } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { newId, TRIP_STATUSES, type TripItem, type TripStatus } from '../model';
import { LAND_DOTS, MAP } from '../data/world';
import { findCountry, locate } from '../data/cities';
import { monthYear, yearMonths } from '../lib/date';
import { parseNumber, rupees } from '../lib/format';
import { openForm } from '../ui-store';
import { Button, EditDelete, Empty, PageHead } from '../components/ui';

export const STATUS_LABEL: Record<TripStatus, string> = { dreaming: 'Dreaming', planning: 'Planning', booked: 'Booked', done: 'Done' };
type Kind = 'visited' | 'planned' | 'someday';
const kindOf = (s: TripStatus): Kind => (s === 'done' ? 'visited' : s === 'dreaming' ? 'someday' : 'planned');
const KINDS: { key: Kind; label: string; note: string }[] = [
  { key: 'visited', label: 'Visited', note: 'done' }, { key: 'planned', label: 'Planned', note: 'planning or booked' }, { key: 'someday', label: 'Someday', note: 'dreaming' },
];
const PIN: Record<Kind, { fill: string; stroke: string }> = {
  visited: { fill: 'var(--accent)', stroke: 'var(--accent)' },
  planned: { fill: 'var(--color-card)', stroke: 'var(--accent)' },
  someday: { fill: 'var(--color-card)', stroke: 'var(--color-ink)' },
};

function tripForm(year: number, trip?: TripItem) {
  const months = yearMonths(year);
  if (trip?.month && !months.includes(trip.month)) months.unshift(trip.month);
  openForm({
    title: trip ? 'Edit trip' : 'Add a trip',
    fields: [
      { name: 'country', label: 'Country', type: 'country', required: true, value: trip?.country, half: true, placeholder: 'Start typing' },
      { name: 'city', label: 'City', required: true, value: trip?.city, half: true },
      { name: 'month', label: 'Month', type: 'select', value: trip?.month, half: true, options: [{ value: '', label: 'Not decided' }, ...months.map((m) => ({ value: m, label: monthYear(m) }))] },
      { name: 'status', label: 'Status', type: 'select', value: trip?.status ?? 'dreaming', half: true, options: TRIP_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] })) },
      { name: 'budget', label: 'Budget (₹)', type: 'money', required: true, value: trip?.budget ?? 0 },
      { name: 'notes', label: 'Notes', type: 'textarea', value: trip?.notes },
    ],
    onSave: (v) => update((d) => {
      const next = { country: findCountry(v.country!)!, city: v.city!, month: v.month || null, status: v.status as TripStatus, budget: parseNumber(v.budget!)!, notes: v.notes ?? '' };
      const found = trip && d.trips.find((t) => t.id === trip.id);
      if (found) Object.assign(found, next);
      else d.trips.push({ id: newId(), ...next });
    }),
  });
}

function Pin({ kind, r = 2.6 }: { kind: Kind; r?: number }) {
  return <circle r={r} {...PIN[kind]} strokeWidth={r * 0.42} strokeDasharray={kind === 'someday' ? `${r * 0.6} ${r * 0.45}` : undefined} />;
}

export function Places() {
  const trips = useData((d) => d.trips);
  const year = useData((d) => d.settings.year);
  const sorted = [...trips].sort((a, b) => (a.month ?? '9999').localeCompare(b.month ?? '9999'));
  const budget = trips.filter((t) => t.status !== 'done').reduce((n, t) => n + t.budget, 0);
  return (
    <>
      <PageHead title={`Places in ${year}`} sub={trips.length ? `${rupees(budget)} budgeted for trips still to come.` : undefined} action={<Button variant="primary" icon={Plus} onClick={() => tripForm(year)}>Add a trip</Button>} />
      <section aria-label="Map of trips" className="mb-5 lit rounded-2xl p-3 sm:p-6">
        <svg viewBox={`0 -2 361 ${MAP.height + 2}`} className="block w-full" role="group" aria-label="World map with a pin for each trip">
          <path d={LAND_DOTS} stroke="#414b44" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          {sorted.map((t) => {
            const spot = locate(t.country, t.city);
            if (!spot) return null;
            const text = `${t.city}, ${t.country}. ${STATUS_LABEL[t.status]}${t.month ? `, ${monthYear(t.month)}` : ''}`;
            const open = () => tripForm(year, t);
            return (
              <g key={t.id} transform={`translate(${spot.at[0] + 180} ${MAP.top - spot.at[1]})`} role="button" tabIndex={0} aria-label={`Edit ${text}`} className="group cursor-pointer outline-none"
                onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}>
                <title>{text}</title>
                <circle r="6" fill="transparent" />
                {t.status !== 'dreaming' && <circle r="3" fill="var(--accent)" className="pin-pulse" />}
                <circle r="5" fill="none" stroke="var(--accent)" strokeWidth="0.9" className="opacity-0 transition-opacity group-hover:opacity-60 group-focus-visible:opacity-100" />
                <Pin kind={kindOf(t.status)} />
              </g>
            );
          })}
        </svg>
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
          {KINDS.map(({ key, label, note }) => (
            <div key={key} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-soft"><span className="flex items-center gap-1.5 text-ink"><svg viewBox="-4 -4 8 8" className="size-3.5" aria-hidden><Pin kind={key} r={3} /></svg>{label}</span>{note}</dt>
              <dd className="font-display text-3xl font-bold tabular-nums">{trips.filter((t) => kindOf(t.status) === key).length}</dd>
            </div>
          ))}
        </dl>
      </section>
      {trips.length === 0 && <Empty>No trips yet. Add one, even if it is only a dream for now.</Empty>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((t) => (
          <li key={t.id} className="flex min-w-0 flex-col lit rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 pt-1">
                <h2 className="break-words text-xl font-semibold leading-tight">{t.city}</h2>
                <p className="text-soft">{t.country}</p>
              </div>
              <EditDelete name={t.city} onEdit={() => tripForm(year, t)} onDelete={() => update((d) => removeById(d.trips, t.id))} />
            </div>
            <p className="mt-3">{t.month ? monthYear(t.month) : 'Month not decided'} <span className="text-soft">· {rupees(t.budget)}</span></p>
            {t.notes && <p className="mt-2 whitespace-pre-wrap break-words text-soft">{t.notes}</p>}
            {locate(t.country, t.city)?.exact === false && <p className="mt-2 text-sm text-soft">Pinned at the middle of {t.country}.</p>}
            <label className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm text-soft">Status
              <select value={t.status} onChange={(e) => update((d) => { const x = d.trips.find((y) => y.id === t.id); if (x) x.status = e.target.value as TripStatus; })} className={`h-10 rounded-xl border border-line bg-ground px-3 ${t.status === 'dreaming' ? 'text-ink' : 'text-accent'}`}>
                {TRIP_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
