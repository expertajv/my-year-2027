import { useState, type FormEvent } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { update, useData } from '../store';
import { askConfirm, toast } from '../ui-store';
import { Button, Card, Checkbox, inputClass } from '../components/ui';
import { forgetSheet, sendToSheet, tryConnect, useSheet } from './send';
import script from './script.gs?raw';

const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function SheetCard() {
  const sheet = useData((d) => d.sheet);
  const { state, at, message } = useSheet();
  if (!sheet.url) return <Connect />;
  return (
    <Card title="Google Sheet">
      <p role="status" className={state === 'failed' ? 'text-warn' : 'text-soft'}>
        {state === 'sending' ? 'Sending…' : state === 'failed' ? `${message} It will keep trying.` : at ? `Up to date. Last sent from this device ${when.format(at)}.` : 'Connected. Changes are sent within about a minute.'}
      </p>
      <p className="mt-2 text-sm text-soft">Changes go from the planner to the sheet only. Your letter and pictures are never sent.</p>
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
  const copy = async () => {
    try { await navigator.clipboard.writeText(script); toast('Script copied'); } catch { toast('Could not copy. Select the script below and copy it.'); }
  };
  return (
    <Card title="Google Sheet">
      <p className="mb-4 text-soft">Keep a copy of your tasks, habits, goals, money and trips in your own Google Sheet, updated as you go. Your letter and pictures are never sent. Easiest on a laptop.</p>
      <ol className="mb-4 grid list-decimal gap-2.5 pl-5 marker:text-accent">
        <li>Open a <a href="https://sheets.new" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">new Google Sheet</a> and give it a name.</li>
        <li>In its menu choose <strong>Extensions</strong>, then <strong>Apps Script</strong>. Delete what’s there, paste this script and save.
          <div className="mt-2"><Button icon={Copy} onClick={copy}>Copy the script</Button></div>
          <details className="mt-2 text-sm"><summary className="cursor-pointer text-soft">Show the script</summary><pre className="mt-2 max-h-56 overflow-auto rounded-xl border border-line bg-ground p-3 text-xs">{script}</pre></details>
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
      <p className="mt-3 text-sm text-soft">Keep this link to yourself: anyone who has it could write to the sheet. It’s saved in your planner, not in the app.</p>
    </Card>
  );
}
