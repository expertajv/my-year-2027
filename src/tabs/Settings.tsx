import { useRef, useState, type ChangeEvent } from 'react';
import { Check, Download, RotateCcw, Upload } from 'lucide-react';
import { readBackup, replaceAll, RESCUE_KEY, resetToSeed, update, useData, useStore } from '../store';
import { TRACKER_KEYS, type TrackerKey } from '../model';
import { toISO } from '../lib/date';
import { contrast, plural } from '../lib/format';
import { askConfirm, toast } from '../ui-store';
import { asideCopy, cloudReady, showSignIn, myPictures, signOut, syncNow, useSync } from '../sync';
import { packPictures, unpackPictures, usePictures } from '../lib/images';
import { SKY_MODES } from '../model';
import { SheetCard } from '../sheet/SheetCard';
import { Button, Card, inputClass, NumberInput, PageHead } from '../components/ui';

const ACCENTS = [['Green', '#3be477'], ['Lime', '#b9f227'], ['Teal', '#2fe0c0'], ['Amber', '#ffbe3d'], ['Coral', '#ff8a6b'], ['White', '#f2f5f2']] as const;
const TARGETS: Record<TrackerKey, { label: string; max: number; whole?: boolean }> = {
  water: { label: 'Water, glasses a day', max: 50, whole: true },
  sleep: { label: 'Sleep, hours a night', max: 24 },
  training: { label: 'Training, days a week', max: 7, whole: true },
  reading: { label: 'Reading, minutes a day', max: 1440, whole: true },
  steps: { label: 'Steps a day', max: 200000, whole: true },
};

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Settings() {
  const { name, year, accent, targets, sky } = useData((d) => d.settings);
  const [nameDraft, setNameDraft] = useState(name);
  const [accentError, setAccentError] = useState('');
  const [importError, setImportError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const synced = useSync((s) => !!s.email);
  const aside = asideCopy();
  const rescue = localStorage.getItem(RESCUE_KEY);

  const setAccent = (hex: string) => {
    if (contrast(hex, '#121512') < 4.5) return setAccentError('Too dark to read on a black background. Try a brighter one.');
    setAccentError('');
    update((d) => { d.settings.accent = hex; });
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const result = readBackup(await picked.text());
    if ('error' in result) return setImportError(result.error);
    setImportError('');
    if (await askConfirm({ title: 'Replace everything with this backup?', body: `“${picked.name}” will take the place of what’s in the planner now. Export first if you want to keep it.`, action: 'Replace', danger: true })) {
      await unpackPictures(result.pictures).catch(() => toast('Some pictures could not be restored'));
      replaceAll(result.data);
      setNameDraft(result.data.settings.name);
      toast('Backup loaded');
    }
  };
  const reset = async () => {
    if (await askConfirm({ title: 'Start over with an empty planner?', body: 'Everything you’ve added or changed will be erased, including your letter, on every synced device. Export first if you want to keep it.', action: 'Erase and start over', danger: true })) {
      resetToSeed();
      setNameDraft(useStore.getState().data.settings.name);
      toast('Your planner is empty again');
    }
  };

  return (
    <>
      <PageHead title="Settings" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="You">
          <label htmlFor="name" className="mb-1 block text-sm font-medium">Name</label>
          <input id="name" value={nameDraft} maxLength={40} aria-invalid={!nameDraft.trim()} aria-describedby="name-note" className={inputClass}
            onChange={(e) => { setNameDraft(e.target.value); const v = e.target.value.trim(); if (v) update((d) => { d.settings.name = v; }); }}
            onBlur={() => setNameDraft(name)} />
          <p id="name-note" role="alert" className="mt-1 text-sm text-danger">{!nameDraft.trim() && 'Enter a name.'}</p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span><span className="block font-medium">Year</span><span className="text-sm text-soft">Months of other years are kept, not deleted.</span></span>
            <YearInput year={year} />
          </div>
        </Card>

        <Card title="Accent colour">
          <div role="group" aria-label="Accent colour" className="flex flex-wrap gap-3">
            {ACCENTS.map(([label, hex]) => (
              <button key={hex} type="button" aria-label={label} title={label} aria-pressed={accent === hex} onClick={() => setAccent(hex)} style={{ background: hex }} className={`grid size-11 place-items-center rounded-full text-ground transition hover:scale-110 ${accent === hex ? 'ring-2 ring-ink ring-offset-3 ring-offset-card' : ''}`}>
                {accent === hex && <Check size={20} strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
          <label className="mt-5 flex items-center justify-between gap-3">Your own colour
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-ground p-1" />
          </label>
          {accentError && <p role="alert" className="mt-2 text-sm text-danger">{accentError}</p>}
        </Card>

        <Card title="Background">
          <div role="group" aria-label="Background" className="grid grid-cols-3 gap-2">
            {SKY_MODES.map((m) => (
              <button key={m} type="button" aria-pressed={sky === m} onClick={() => update((d) => { d.settings.sky = m; })} className={`min-h-11 rounded-xl border text-sm transition ${sky === m ? 'border-accent font-semibold text-accent' : 'border-line text-soft hover:border-edge hover:text-ink'}`}>{{ full: 'Moving', calm: 'Still', off: 'Plain' }[m]}</button>
            ))}
          </div>
          <p className="mt-3 text-sm text-soft">The sky follows the time of day and gets brighter as you finish things. Still and Plain also turn off the sparks and save battery.</p>
        </Card>

        <SyncCard />

        <SheetCard />

        <Card title="Daily targets">
          <ul className="grid gap-2">
            {TRACKER_KEYS.map((k) => (
              <li key={k} className="flex items-center justify-between gap-3">
                <span>{TARGETS[k].label}</span>
                <NumberInput label={TARGETS[k].label} value={targets[k]} min={k === 'sleep' ? 0.5 : 1} max={TARGETS[k].max} whole={TARGETS[k].whole} className="w-24" onCommit={(n) => { update((d) => { d.settings.targets[k] = n; }); toast('Saved'); }} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Your data">
          <p className="mb-4 text-soft">{synced ? 'Your planner is kept in your own database. An exported file is still a good backup.' : 'Everything lives in this browser only. Clearing its site data erases the planner, so export a backup now and then.'} The file includes your letter and pictures, and isn’t locked.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={Download} onClick={async () => { const { data } = useStore.getState(); download(`planner-${year}-backup-${toISO(new Date())}.json`, JSON.stringify({ ...data, pictures: await packPictures(myPictures(data)).catch(() => ({})) }, null, 2)); toast('Backup downloaded'); }}>Export JSON</Button>
            <Button icon={Upload} onClick={() => file.current?.click()}>Import JSON</Button>
            <Button icon={RotateCcw} onClick={reset}>Start over</Button>
            {rescue && <Button icon={Download} onClick={() => download('planner-unreadable-copy.json', rescue)}>Download the unreadable copy</Button>}
            {aside && <Button icon={Download} onClick={() => download('planner-not-kept.json', aside)}>Download the planner you didn’t keep</Button>}
            <input ref={file} type="file" accept=".json,application/json" aria-label="Backup file" className="hidden" onChange={onFile} />
          </div>
          {importError && <p role="alert" className="mt-3 text-sm text-danger">{importError}</p>}
        </Card>
      </div>
    </>
  );
}

function SyncCard() {
  const { phase, email, message } = useSync();
  const waiting = usePictures((s) => s.waiting);
  if (!cloudReady) return <Card title="Sync"><p className="text-soft">Not connected to a database yet, so this planner stays on this device.</p></Card>;
  if (!email) return (
    <Card title="Sync">
      <p className="mb-4 text-soft">This planner is on this device only. Sign in to have it everywhere.</p>
      <Button variant="primary" onClick={showSignIn}>Sign in</Button>
    </Card>
  );
  return (
    <Card title="Sync">
      <p className="break-words">Signed in as <strong>{email}</strong></p>
      <p role="status" className={`mb-4 mt-1 ${message ? 'text-warn' : 'text-soft'}`}>{message || (phase === 'synced' ? 'Everything is up to date.' : 'Syncing…')}</p>
      {waiting > 0 && <p className="mb-4 text-warn">{plural(waiting, 'picture')} saved here but not uploaded yet. It will keep trying.</p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void syncNow()}>Sync now</Button>
        <Button onClick={async () => {
          if (await askConfirm({ title: 'Sign out of this browser?', body: 'Your planner stays safe in the database and is removed from this browser.', action: 'Sign out' })) {
            if (!(await signOut())) toast('Not signed out: some changes haven’t synced yet');
          }
        }}>Sign out</Button>
      </div>
    </Card>
  );
}

/** Years are shown without a thousands comma, so they get their own box. */
function YearInput({ year }: { year: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (!Number.isInteger(n) || n < 2020 || n > 2100) return setBad(true);
    setDraft(null);
    if (n !== year) { update((d) => { d.settings.year = n; }); toast('Saved'); }
  };
  return (
    <span className="text-right">
      <input aria-label="Year" inputMode="numeric" value={draft ?? year} aria-invalid={bad} onChange={(e) => { setDraft(e.target.value); setBad(false); }} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} className={`h-10 w-24 rounded-xl border bg-ground text-center tabular-nums ${bad ? 'border-danger' : 'border-line hover:border-edge'}`} />
      {bad && <span role="alert" className="block text-sm text-danger">Use 2020 to 2100</span>}
    </span>
  );
}
