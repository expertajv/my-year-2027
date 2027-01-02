// Keeps this browser and the database the same. The app always reads and writes
// its local copy first, so it stays fast and works offline; this file carries
// changes both ways.
import type { SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { CLOUD } from './cloud-config';
import { AppDataSchema, type AppData } from './model';
import { DEFAULT_NAME } from './data/seed';
import { clearLocal, isFresh, onLocalChange, replaceAll, update, useStore } from './store';
import { allUploaded, cloud, forgetPictures, syncPictures } from './lib/images';
import { fromParts, merge3, same, toParts, trimPart } from './lib/merge';

const META_KEY = 'my-year-planner-sync';
const ASIDE_KEY = 'my-year-planner-before-sync';
const LOCAL_ONLY_KEY = 'my-year-planner-local-only';

interface Meta { userId: string; parts: Record<string, { rev: number; value: unknown }> }
type Phase = 'starting' | 'local' | 'signedOut' | 'choose' | 'syncing' | 'synced' | 'waiting' | 'error';
interface SyncState { phase: Phase; email: string | null; message: string }
export const useSync = create<SyncState>(() => ({ phase: CLOUD.url ? 'starting' : 'local', email: null, message: '' }));
const set = (s: Partial<SyncState>) => useSync.setState(s);
export const cloudReady = !!(CLOUD.url && CLOUD.key);

let client: SupabaseClient | null = null;
let userId: string | null = null;

const readMeta = (): Meta | null => {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as Meta | null;
    return m && m.userId === userId ? m : null;
  } catch {
    return null;
  }
};
/**
 * People can share a browser. A planner belonging to another account is put
 * away under that account before anyone else sees this browser's planner, and
 * brought back when its owner signs in again.
 */
const STASH = 'my-year-planner-of-';
function switchOwner(next: string | null) {
  const raw = localStorage.getItem(META_KEY);
  let owner: string | null = null;
  try { owner = (JSON.parse(raw ?? 'null') as Meta | null)?.userId ?? null; } catch { /* unreadable: treat as none */ }
  if (owner && owner !== next) {
    localStorage.setItem(STASH + owner, JSON.stringify({ data: useStore.getState().data, meta: raw, aside: localStorage.getItem(ASIDE_KEY) }));
    localStorage.removeItem(META_KEY);
    localStorage.removeItem(ASIDE_KEY);
    clearLocal();
  }
  const kept = next && isFresh() ? localStorage.getItem(STASH + next) : null;
  if (!kept) return;
  const { data, meta, aside } = JSON.parse(kept) as { data: unknown; meta: string; aside: string | null };
  const checked = AppDataSchema.safeParse(data);
  if (checked.success) {
    replaceAll(checked.data, false);
    localStorage.setItem(META_KEY, meta);
    if (aside) localStorage.setItem(ASIDE_KEY, aside);
  }
  localStorage.removeItem(STASH + next);
}
const writeMeta = (m: Meta) => localStorage.setItem(META_KEY, JSON.stringify(m));

interface Row { part: string; rev: number; value: unknown }
async function listRevs(): Promise<{ part: string; rev: number }[]> {
  const out: { part: string; rev: number }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client!.from('planner_parts').select('part,rev').order('part').range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
async function fetchParts(names: string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < names.length; i += 100) {
    const { data, error } = await client!.from('planner_parts').select('part,rev,value').in('part', names.slice(i, i + 100));
    if (error) throw error;
    out.push(...data);
  }
  return out;
}

/**
 * A copy of the app from before a section existed drops that section when it
 * syncs. Whole sections are never deleted on purpose, so an emptied one is put
 * back, but slowly: an old tab left open would otherwise empty it again at once.
 */
const SECTIONS = new Set(Object.keys(AppDataSchema.shape));
const PUT_BACK_EVERY = 10 * 60_000;
const putBack = new Map<string, number>();

const blank = (v: unknown) => typeof v === 'object' && v !== null && Object.keys(v).length === 0;
export const myPictures = (d: AppData) => [...new Set([...d.board.map((b) => b.picture), d.look.photo ?? ''].filter((p) => p.startsWith('mine:')).map((p) => p.slice(5)))];

class NewerData extends Error {}
function applyRemote(rows: Row[], meta: Meta) {
  const local = toParts(useStore.getState().data);
  const next = { ...local };
  for (const r of rows) {
    if (r.value === null && SECTIONS.has(r.part)) continue;
    const merged = merge3(meta.parts[r.part]?.value ?? undefined, local[r.part], r.value ?? undefined);
    next[r.part] = trimPart(r.part, merged);
  }
  if (!same(next, local)) {
    const checked = AppDataSchema.safeParse(fromParts(next));
    if (!checked.success) throw new NewerData();
    replaceAll(checked.data as AppData, false);
  }
  for (const r of rows) meta.parts[r.part] = { rev: r.rev, value: r.value };
}

async function round(meta: Meta) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const revs = await listRevs();
    const stale = revs.filter((r) => meta.parts[r.part]?.rev !== r.rev).map((r) => r.part);
    if (stale.length) {
      applyRemote(await fetchParts(stale), meta);
      writeMeta(meta);
    }
    const local = toParts(useStore.getState().data);
    const names = new Set([...Object.keys(local), ...Object.keys(meta.parts)]);
    const changes = [...names]
      .filter((p) => !same(local[p] ?? undefined, meta.parts[p]?.value ?? undefined))
      // Leave alone anything a newer version added that this one doesn't know.
      .filter((p) => p.includes(':') || SECTIONS.has(p))
      .filter((p) => !(SECTIONS.has(p) && meta.parts[p]?.value === null && (blank(local[p]) || Date.now() - (putBack.get(p) ?? 0) < PUT_BACK_EVERY)))
      .map((part) => ({ part, value: local[part] ?? null, base_rev: meta.parts[part]?.rev ?? 0 }));
    if (!changes.length) return;
    for (const c of changes) if (meta.parts[c.part]?.value === null) putBack.set(c.part, Date.now());
    const { data, error } = await client!.rpc('save_parts', { changes });
    if (error) throw error;
    let clash = false;
    for (const r of data as (Row & { saved: boolean })[]) {
      if (r.saved) meta.parts[r.part] = { rev: r.rev, value: changes.find((c) => c.part === r.part)!.value };
      else clash = true;
    }
    writeMeta(meta);
    if (!clash) return;
  }
}

const OFFLINE = 'Offline. Changes are saved here and will sync when you’re back.';
let running: Promise<void> | null = null;
let again = false;
export function syncNow(): Promise<void> {
  if (!client || !userId || useSync.getState().phase === 'choose') return Promise.resolve();
  if (running) { again = true; return running; }
  if (!navigator.onLine) {
    set({ phase: 'waiting', message: OFFLINE });
    return Promise.resolve();
  }
  running = (async () => {
    do {
      again = false;
      set({ phase: 'syncing' });
      try {
        // One tab at a time, so tabs share the record of what was last synced.
        await navigator.locks.request('my-year-planner-sync', async () => {
          let meta = readMeta();
          if (!meta) {
            const cloud = await listRevs();
            if (cloud.length && !isFresh()) return set({ phase: 'choose' });
            if (cloud.length) await takeCloud(cloud.map((r) => r.part));
            meta = readMeta() ?? { userId: userId!, parts: {} };
          }
          await round(meta);
          // Only tidy when the board and background really are what the account holds.
          void syncPictures(myPictures(useStore.getState().data), meta.parts.board?.value != null && meta.parts.look?.value != null);
        });
        if (useSync.getState().phase === 'choose') return;
        set({ phase: 'synced', message: '' });
      } catch (e) {
        const offline = !navigator.onLine || /fetch|network|load failed/i.test(String((e as Error)?.message ?? ''));
        if (e instanceof NewerData) set({ phase: 'error', message: 'The synced planner was saved by a newer version of this app. Reload the page to update.' });
        else if (offline) set({ phase: 'waiting', message: OFFLINE });
        else set({ phase: 'error', message: 'Sync hit a problem. Changes are saved here, and it will keep trying.' });
        if (!offline) console.warn('Sync failed', e);
        again = false;
      }
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

/** Replace this browser's copy with the database's. */
async function takeCloud(names: string[]) {
  const rows = await fetchParts(names);
  const checked = AppDataSchema.safeParse(fromParts(Object.fromEntries(rows.map((r) => [r.part, r.value]))));
  if (!checked.success) throw new NewerData();
  replaceAll(checked.data, false);
  writeMeta({ userId: userId!, parts: Object.fromEntries(rows.map((r) => [r.part, { rev: r.rev, value: r.value }])) });
}
/** Both this browser and the database have a planner. The person picks one. */
export async function choose(keep: 'cloud' | 'here') {
  try {
    const revs = await listRevs();
    if (keep === 'cloud') {
      localStorage.setItem(ASIDE_KEY, JSON.stringify(useStore.getState().data));
      await takeCloud(revs.map((r) => r.part));
    } else {
      // Knowing every current revision but not its content makes this copy win.
      const rows = await fetchParts(revs.map((r) => r.part));
      localStorage.setItem(ASIDE_KEY, JSON.stringify(fromParts(Object.fromEntries(rows.map((r) => [r.part, r.value])))));
      writeMeta({ userId: userId!, parts: Object.fromEntries(rows.map((r) => [r.part, { rev: r.rev, value: r.value }])) });
    }
    set({ phase: 'syncing', message: '' });
    await syncNow();
  } catch {
    set({ phase: 'choose', message: 'Could not reach the database. Check your connection and try again.' });
  }
}
export const asideCopy = () => localStorage.getItem(ASIDE_KEY);

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await client!.auth.signInWithPassword({ email, password });
  if (!error) return null;
  if (/invalid login/i.test(error.message)) return 'That email and password don’t match.';
  if (/fetch|network/i.test(error.message)) return 'Could not reach the server. Check your connection.';
  return error.message;
}
export async function signUp(name: string, email: string, password: string): Promise<{ error?: string; confirm?: boolean }> {
  const { data, error } = await client!.auth.signUp({ email, password });
  if (error) {
    if (/already registered/i.test(error.message)) return { error: 'That email already has an account. Sign in instead.' };
    if (/fetch|network/i.test(error.message)) return { error: 'Could not reach the server. Check your connection.' };
    if (/rate limit/i.test(error.message)) return { error: 'Too many new accounts right now. Try again in a while.' };
    return { error: error.message };
  }
  if (!data.session) return { confirm: true };
  if (useStore.getState().data.settings.name === DEFAULT_NAME) update((d) => { d.settings.name = name; });
  return {};
}
/** Returns false if something is still unsynced, so nothing is lost by accident. */
export async function signOut(): Promise<boolean> {
  await syncNow();
  if (useSync.getState().phase !== 'synced') return false;
  const mine = myPictures(useStore.getState().data);
  await syncPictures(mine, false);
  if (!(await allUploaded(mine).catch(() => true))) return false;
  await client!.auth.signOut({ scope: 'local' });
  localStorage.removeItem(META_KEY);
  localStorage.removeItem(ASIDE_KEY);
  clearLocal();
  await forgetPictures().catch(() => {});
  return true;
}
export const stayLocal = () => { switchOwner(null); localStorage.setItem(LOCAL_ONLY_KEY, '1'); set({ phase: 'local' }); };
export const showSignIn = () => { localStorage.removeItem(LOCAL_ONLY_KEY); set({ phase: 'signedOut' }); };

let timer: ReturnType<typeof setTimeout> | undefined;
const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), ms); };

async function start() {
  if (!cloudReady) return set({ phase: 'local' });
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(CLOUD.url, CLOUD.key, { auth: { storageKey: 'my-year-planner-auth', detectSessionInUrl: false } });
  let channel: ReturnType<SupabaseClient['channel']> | null = null;

  client.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.id ?? null;
    if (next && next === userId) return;
    userId = next;
    cloud.client = client;
    cloud.uid = next;
    if (channel) { void client!.removeChannel(channel); channel = null; }
    if (!next) {
      set({ phase: localStorage.getItem(LOCAL_ONLY_KEY) ? 'local' : 'signedOut', email: null, message: '' });
      return;
    }
    localStorage.removeItem(LOCAL_ONLY_KEY);
    switchOwner(next);
    set({ phase: 'syncing', email: session!.user.email ?? null });
    // Supabase asks that no other calls are made inside this callback.
    setTimeout(() => {
      void syncNow();
      channel = client!.channel('planner')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'planner_parts', filter: `user_id=eq.${next}` }, (e) => {
          const row = e.new as Partial<Row>;
          if (!row.part || readMeta()?.parts[row.part]?.rev !== row.rev) soon(150);
        })
        .subscribe();
    }, 0);
  });

  onLocalChange(() => soon(700));
  window.addEventListener('offline', () => void syncNow());
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => void syncNow());
  window.addEventListener('focus', () => void syncNow());
  // Live updates do the work; this catches anything they missed.
  setInterval(() => { if (!document.hidden) void syncNow(); }, 60_000);
}
void start();
