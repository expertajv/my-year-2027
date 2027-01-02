// Copies the planner into the person's Google Sheet through a small script they
// add to that sheet, and carries out what is written in its Inbox tab. Whole tabs are sent and matched by row ID, so
// sending twice, or from two devices, changes nothing.
import { create } from 'zustand';
import { SHEET_SCRIPT, type AppData } from '../model';
import { useStore } from '../store';
import { useSync } from '../sync';
import { toISO } from '../lib/date';
import { sheetTabs } from './rows';
import { answer, type Ask } from './inbox';
import { toast } from '../ui-store';

const KEY = 'my-year-planner-sheet';
const WAIT = 6_000; // after the last change
const GAP = 20_000; // between sends
const FULL_EVERY = 12 * 3_600_000; // puts right anything two devices sent out of order

/** `told` holds answers for the Inbox until the sheet has them. */
interface Sent { url: string; tabs: Record<string, string>; fullAt: number; at: number; v?: number; told?: { id: string; text: string }[] }
export const SCRIPT_VERSION = 2;
export const useSheet = create<{ state: 'idle' | 'sending' | 'failed'; at: number; message: string; v: number }>(() => ({ state: 'idle', at: readSent('').at, message: '', v: readSent('').v ?? 0 }));

function readSent(url: string): Sent {
  const none = { url, tabs: {}, fullAt: 0, at: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Sent | null;
    return s && (!url || s.url === url) ? s : none;
  } catch { return none; }
}
/** Short fingerprint of a tab, to tell whether it changed. */
function print(s: string) {
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; }
  return `${s.length}.${a >>> 0}.${b >>> 0}`;
}

interface Reply { ok: boolean; error?: string; name: string; open: string; done: string[]; problems: string[]; v?: number; inbox?: Ask[] }
async function post(url: string, body: unknown): Promise<Reply> {
  let text: string;
  try {
    // Plain text, because Google's scripts can't answer the check browsers make before sending JSON.
    text = await (await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) })).text();
  } catch {
    throw new Error(navigator.onLine ? 'The sheet didn’t answer. Check that the script’s access is set to “Anyone”.' : 'You’re offline. It will send when you’re back.');
  }
  let r: Reply;
  try { r = JSON.parse(text) as Reply; } catch { throw new Error('That link opened a Google page instead of the script. Check that access is set to “Anyone”, and that you allowed it to run.'); }
  if (!r.ok) throw new Error(`The sheet reported a problem: ${r.error ?? 'unknown'}`);
  return r;
}
/** Checks the link works before it is saved. */
export async function tryConnect(url: string): Promise<{ name: string; open: string }> {
  if (!SHEET_SCRIPT.test(url)) throw new Error('That isn’t the script’s link. It starts with https://script.google.com/ and ends in /exec.');
  const { name, open } = await post(url, { tabs: [], inbox: true });
  return { name, open };
}

let timer: ReturnType<typeof setTimeout> | undefined;
let lastTry = 0;
const mayRun = () => ['synced', 'local'].includes(useSync.getState().phase);

export async function sendToSheet(everything = false): Promise<void> {
  const url = useStore.getState().data.sheet.url;
  if (!url || !mayRun() || !navigator.onLine) return;
  await navigator.locks.request('my-year-planner-sheet', { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    const data: AppData = useStore.getState().data;
    const sent = readSent(url);
    const all = everything || Date.now() - sent.fullAt > FULL_EVERY;
    const tabs = sheetTabs(data, toISO(new Date())).map((t) => ({ t, mark: print(JSON.stringify(t)) })).filter(({ t, mark }) => all || sent.tabs[t.name] !== mark);
    const told = sent.told ?? [];
    // Only the newer script has an Inbox to look in.
    if (!tabs.length && (sent.v ?? 0) < 2) return;
    lastTry = Date.now();
    if (tabs.length) useSheet.setState({ state: 'sending' });
    try {
      const r = await post(url, { tabs: tabs.map((x) => x.t), inbox: true, results: told });
      if (useStore.getState().data.sheet.url !== url) return useSheet.setState({ state: 'idle', message: '' });
      for (const { t, mark } of tabs) if (r.done.includes(t.name)) sent.tabs[t.name] = mark;
      if (all) sent.fullAt = Date.now();
      sent.at = Date.now();
      sent.v = r.v ?? 1;
      const keep = () => localStorage.setItem(KEY, JSON.stringify(sent));
      sent.told = [];
      keep();
      useSheet.setState({ state: r.problems.length ? 'failed' : 'idle', at: sent.at, message: r.problems.join(' '), v: sent.v });
      const asks = r.inbox ?? [];
      for (const ask of asks) {
        // Something already done here but not yet marked in the sheet is not done twice.
        const before = told.find((x) => x.id === ask.id);
        sent.told.push(before ?? { id: ask.id, text: answer(ask, toISO(new Date())) });
        keep();
      }
      if (asks.length) {
        toast(asks.length === 1 ? `From your sheet: ${sent.told[0]!.text}` : `${asks.length} requests from your sheet`);
        clearTimeout(timer);
        timer = setTimeout(() => void sendToSheet(), 2_500);
      }
    } catch (e) {
      useSheet.setState({ state: 'failed', message: (e as Error).message });
    }
  });
}
const soon = () => { clearTimeout(timer); timer = setTimeout(() => void sendToSheet(), Math.max(WAIT, lastTry + GAP - Date.now())); };
export const forgetSheet = () => { localStorage.removeItem(KEY); useSheet.setState({ state: 'idle', at: 0, message: '', v: 0 }); };

useStore.subscribe((s, old) => { if (s.data !== old.data && s.data.sheet.url) soon(); });
useSync.subscribe((s, old) => { if (s.phase !== old.phase && s.phase === 'synced') { if (Date.now() - lastTry > GAP) soon(); } });
window.addEventListener('online', soon);
// Looks in the Inbox, retries after a failure, and picks up a new day.
setInterval(() => { if (!document.hidden && Date.now() - lastTry > 55_000) void sendToSheet(); }, 60_000);
soon();
