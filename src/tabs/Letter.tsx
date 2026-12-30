import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { update, useData } from '../store';
import { fromISO, mediumDate, toISO, useNow } from '../lib/date';
import { letterState } from '../lib/letter';
import { plural } from '../lib/format';
import { askConfirm, toast } from '../ui-store';
import { Button, PageHead } from '../components/ui';

function Countdown({ to, now }: { to: string; now: Date }) {
  const s = Math.max(0, Math.floor((fromISO(to).getTime() - now.getTime()) / 1000));
  const parts: [number, string][] = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hours'], [Math.floor(s / 60) % 60, 'minutes'], [s % 60, 'seconds']];
  return (
    <dl role="timer" aria-label={`${parts[0]![0]} days until the letter opens`} className="mx-auto grid max-w-xl grid-cols-4 gap-2 sm:gap-4">
      {parts.map(([n, label]) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-sm text-soft">{label}</dt>
          <dd className="font-display text-4xl font-bold tabular-nums sm:text-6xl">{String(n).padStart(2, '0')}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Letter() {
  const letter = useData((d) => d.letter);
  const year = useData((d) => d.settings.year);
  const now = useNow(1000);
  const today = toISO(now);
  const state = letterState(letter, today);
  const opensOn = `${year}-12-31`;
  const words = letter.body.trim() ? letter.body.trim().split(/\s+/).length : 0;
  const tooLate = today >= opensOn;

  const seal = async () => {
    if (await askConfirm({ title: `Seal it until ${mediumDate(opensOn)}?`, body: 'You won’t be able to read or change it until then, unless you unseal it early.', action: 'Seal the letter' })) {
      update((d) => { d.letter.sealedOn = today; d.letter.opensOn = opensOn; });
      toast('Sealed. A line from it will greet you on Today.');
    }
  };
  const unseal = async () => {
    if (await askConfirm({ title: 'Unseal the letter early?', body: `You planned to wait until ${mediumDate(letter.opensOn!)}. It will become readable and editable again.`, action: 'Unseal early', danger: true })) {
      update((d) => { d.letter.sealedOn = null; d.letter.opensOn = null; });
    }
  };

  if (state === 'sealed') return (
    <>
      <PageHead title="A letter to myself" sub={`Sealed on ${mediumDate(letter.sealedOn!)}.`} />
      <div className="lit rounded-2xl px-4 py-12 text-center sm:py-16">
        <span className="seal mx-auto mb-6 grid size-20 place-items-center rounded-full text-accent"><LockKeyhole size={34} aria-hidden /></span>
        <h2 className="mb-8 text-2xl font-semibold">Opens on {mediumDate(letter.opensOn!)}</h2>
        <Countdown to={letter.opensOn!} now={now} />
        <p className="mx-auto mt-8 max-w-sm text-soft">Until then, one line from it greets you on Today each morning.</p>
        <Button className="mt-6" onClick={unseal}>Unseal early</Button>
      </div>
    </>
  );

  if (state === 'open') return (
    <>
      <PageHead title="Your letter is open" sub={`You sealed this on ${mediumDate(letter.sealedOn!)}.`} />
      <article className="max-w-2xl whitespace-pre-wrap break-words rounded-2xl border border-accent bg-card p-6 text-lg leading-relaxed sm:p-10">{letter.body}</article>
      <Button className="mt-5" onClick={async () => {
        if (await askConfirm({ title: 'Edit this letter?', body: 'It goes back to being a draft. The words stay as they are until you change them.', action: 'Edit letter' })) update((d) => { d.letter.sealedOn = null; d.letter.opensOn = null; });
      }}>Edit letter</Button>
    </>
  );

  return (
    <>
      <PageHead title="A letter to myself" sub={`Write to the you of 31 December ${year}. It saves as you type, and it’s yours to change until you seal it.`} />
      <div className="max-w-3xl">
        <textarea aria-label="Your letter" value={letter.body} maxLength={50000} placeholder="Dear me," onChange={(e) => update((d) => { d.letter.body = e.target.value; })}
          className="min-h-[52vh] w-full lit rounded-2xl p-5 text-lg leading-relaxed hover:border-edge focus:border-accent sm:p-8" />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-soft">{tooLate ? `31 December ${year} has already come. Change the year in Settings to seal a new letter.` : words < 5 ? 'Write a sentence or two before you seal it.' : plural(words, 'word')}</p>
          <Button variant="primary" icon={tooLate ? LockKeyholeOpen : LockKeyhole} disabled={tooLate || words < 5} onClick={seal}>Seal until 31 December {year}</Button>
        </div>
      </div>
    </>
  );
}
