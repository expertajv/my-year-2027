import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { update, useData } from '../store';
import { askConfirm, toast } from '../ui-store';
import { Button, Card, Checkbox, inputClass } from '../components/ui';
import { forgetSheet, SCRIPT_VERSION, sendToSheet, tryConnect, useSheet } from './send';
import script from './script.gs?raw';

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const copy = async (text: string, what: string) => {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied`); } catch { toast('Could not copy. Select the text and copy it.'); }
};
const Script = () => <details className="mt-2 text-sm"><summary className="cursor-pointer text-soft">Show the script</summary><pre className="mt-2 max-h-56 overflow-auto rounded-xl border border-line bg-ground p-3 text-xs">{script}</pre></details>;

const FOR_ASSISTANT = (link: string) => `You can update my planner through my Google Sheet: ${link || '(paste the sheet link here)'}

To change something, add one new row at the bottom of the tab called "Inbox" for each thing. Fill in Action, Task and Date. Leave Status and ID empty.

Action | what goes in Task
Add | the new task's name. Priority can be High, Medium or Low
Done, Not done | the task's exact name from the "Tasks" tab
Move | the task's exact name. Date is the new date
Spent | amount, category and a note, like: 250 Food: lunch. Use the categories in the "Money" tab when one fits
Water | total glasses for the whole day, not just the last one, like: 6
Sleep | hours slept, like: 7.5. Date is the day I woke up
Reading | total minutes that day, like: 20
Steps | total steps that day, like: 8000
Training | Yes
Mood | Rough, Low, Okay, Good or Great
Habit, Habit not done | the habit's exact name from the "Habits" tab

Date is written like 2027-01-31. Leave it empty for today.
Read my numbers back to me and wait for my yes before adding a row. Never guess a number.
My planner does the request the next time it is open and writes the result in Status. If Status says something went wrong, add a new corrected row.
Never edit the other tabs, because the planner writes over them. You can read them to see my tasks, habits, goals and money.`;

export function SheetCard() {
  const sheet = useData((d) => d.sheet);
  const { state, at, message, v } = useSheet();
  if (!sheet.url) return <Connect />;
  return (
    <Card title="Google Sheet">
      <p role="status" className={state === 'failed' ? 'text-warn' : 'text-soft'}>
        {state === 'sending' ? 'Sending…' : state === 'failed' ? `${message} It will keep trying.` : at ? `Up to date. Last sent from this device ${when.format(at)}.` : 'Connected. Changes are sent within about a minute.'}
      </p>
      <p className="mt-2 text-sm text-soft">Your letter and pictures are never sent.</p>
      {v > 0 && v < SCRIPT_VERSION && (
        <div className="mt-4 rounded-xl border border-warn p-4">
          <h3 className="text-base font-semibold">Update the script to use the sheet’s Inbox</h3>
          <ol className="my-3 grid list-decimal gap-2 pl-5 marker:text-accent">
            <li>In the sheet, open <strong>Extensions</strong>, then <strong>Apps Script</strong>. Replace everything with the new script and save.
              <div className="mt-2"><Button icon={Copy} onClick={() => copy(script, 'Script')}>Copy the new script</Button></div><Script /></li>
            <li>Choose <strong>Deploy</strong>, then <strong>Manage deployments</strong>. Press the pencil, set Version to <strong>New version</strong>, and press <strong>Deploy</strong>. The link stays the same.</li>
          </ol>
          <Button variant="primary" disabled={state === 'sending'} onClick={() => void sendToSheet(true)}>I’ve updated it</Button>
        </div>
      )}
      {v >= 2 && (
        <div className="mt-4 rounded-xl border border-line p-4">
          <h3 className="text-base font-semibold">Update the planner from the sheet</h3>
          <p className="mt-1 text-sm text-soft">Write a row in the sheet’s <strong className="text-ink">Inbox</strong> tab. It can add, finish or move a task, add an expense, or log water, sleep, training and habits. It reaches the planner within about a minute while the planner is open. The other tabs are written by the planner, so changes there don’t stick.</p>
          <p className="mb-3 mt-2 text-sm text-soft">An AI assistant that can edit your Google Sheets can do this for you. Give it these instructions.</p>
          <Button icon={Copy} onClick={() => copy(FOR_ASSISTANT(sheet.open ?? ''), 'Instructions')}>Copy instructions for an assistant</Button>
        </div>
      )}
      <div className="my-4 flex items-center gap-3">
        <Checkbox label="Include my daily journal lines" checked={!!sheet.journal} onChange={() => update((d) => { d.sheet.journal = !d.sheet.journal; })} />
        <span aria-hidden>Include my daily journal lines</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {sheet.open && <a href={sheet.open} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-raised px-3.5 text-sm font-medium hover:border-edge"><ExternalLink size={17} aria-hidden />Open the sheet</a>}
        <Button disabled={state === 'sending'} onClick={() => void sendToSheet(true)}>Send everything now</Button>
        <Button onClick={async () => {
          if (await askConfirm({ title: 'Disconnect the sheet?', body: 'The planner stops sending to it. Everything already in the sheet stays there.', action: 'Disconnect' })) {
            update((d) => { d.sheet = {}; });
            forgetSheet();
          }
        }}>Disconnect</Button>
      </div>
    </Card>
  );
}

function Connect() {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const link = url.trim();
      const { name, open } = await tryConnect(link);
      forgetSheet();
      update((d) => { d.sheet = { url: link, ...(open.startsWith('https://docs.google.com/') ? { open } : {}) }; });
      toast(`Connected to “${name}”`);
      void sendToSheet(true);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  return (
    <Card title="Google Sheet">
      <p className="mb-4 text-soft">Keep a copy of your tasks, habits, goals, money and trips in your own Google Sheet, updated as you go. Your letter and pictures are never sent. Easiest on a laptop.</p>
      <ol className="mb-4 grid list-decimal gap-2.5 pl-5 marker:text-accent">
        <li>Open a <a href="https://sheets.new" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">new Google Sheet</a> and give it a name.</li>
        <li>In its menu choose <strong>Extensions</strong>, then <strong>Apps Script</strong>. Delete what’s there, paste this script and save.
          <div className="mt-2"><Button icon={Copy} onClick={() => copy(script, 'Script')}>Copy the script</Button></div>
          <Script />
        </li>
        <li>Choose <strong>Deploy</strong>, then <strong>New deployment</strong>. Pick the type <strong>Web app</strong>, run it as <strong>Me</strong>, and give access to <strong>Anyone</strong>.</li>
        <li>Press <strong>Deploy</strong> and allow access. If Google says the app isn’t verified, choose <strong>Advanced</strong>, then go to the project. It’s your own script.</li>
        <li>Copy the <strong>Web app URL</strong> and paste it here.</li>
      </ol>
      <form onSubmit={submit} noValidate>
        <label htmlFor="sheet-url" className="mb-1 block text-sm font-medium">Web app URL</label>
        <div className="flex gap-2">
          <input id="sheet-url" type="url" value={url} placeholder="https://script.google.com/macros/s/…/exec" onChange={(e) => { setUrl(e.target.value); setError(''); }} className={inputClass} />
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Checking…' : 'Connect'}</Button>
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </form>
      <p className="mt-3 text-sm text-soft">Keep this link to yourself: anyone who has it could write to the sheet and read what’s waiting in its Inbox. It’s saved in your planner, not in the app.</p>
    </Card>
  );
}
