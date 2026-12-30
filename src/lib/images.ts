// The person's own pictures. Kept in IndexedDB (localStorage is far too small)
// and copied to a private folder in their account so other devices have them.
import type { SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { newId } from '../model';

interface Saved { key: string; blob: Blob; upFor: string | null }
const BUCKET = 'vision';
export const cloud: { client: SupabaseClient | null; uid: string | null } = { client: null, uid: null };
export const usePictures = create<{ waiting: number }>(() => ({ waiting: 0 }));

let opening: Promise<IDBDatabase> | null = null;
const open = () => (opening ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('my-year-planner', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('pictures', { keyPath: 'key' });
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => { opening = null; reject(r.error); };
}));
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pictures', mode);
    const r = act(tx.objectStore('pictures'));
    tx.oncomplete = () => resolve(r.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const read = (key: string) => run<Saved | undefined>('readonly', (s) => s.get(key));
const write = (p: Saved) => run('readwrite', (s) => s.put(p));

/** Shrinks a photo and drops its hidden data, such as where it was taken. */
async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#121512';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const make = (type: string, q: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, q));
  let out = await make('image/webp', 0.82);
  if (!out || out.type !== 'image/webp') out = await make('image/jpeg', 0.84); // Safari has no WebP encoder
  if (out && out.size > 2_000_000) out = await make('image/jpeg', 0.6);
  if (!out || out.size > 2_097_152) throw new Error('too big');
  return out;
}
export async function savePicture(file: Blob): Promise<string> {
  const key = newId();
  await write({ key, blob: await shrink(file), upFor: null });
  return key;
}

const urls = new Map<string, string>();
async function load(key: string): Promise<string | null> {
  if (urls.has(key)) return urls.get(key)!;
  let saved = await read(key);
  if (!saved && cloud.client && cloud.uid) {
    const uid = cloud.uid;
    const { data } = await cloud.client.storage.from(BUCKET).download(`${uid}/${key}`);
    if (data) await write((saved = { key, blob: data, upFor: uid }));
  }
  if (!saved) return null;
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(saved.blob));
  return urls.get(key)!;
}
/** undefined while loading, null if this device can't get it yet. */
export function usePictureUrl(key: string | null) {
  const [got, setGot] = useState<{ key: string | null; url: string | null | undefined }>({ key: null, url: undefined });
  useEffect(() => {
    if (!key) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const go = () => load(key).catch(() => null).then((url) => {
      if (!live) return;
      setGot({ key, url });
      if (!url) timer = setTimeout(go, 15_000); // perhaps still uploading elsewhere
    });
    void go();
    return () => { live = false; clearTimeout(timer); };
  }, [key]);
  return got.key === key ? got.url : undefined;
}

let tidied = false;
let busy = false;
/** Upload what the board uses, and once a visit clear out what it no longer does. */
export async function syncPictures(keys: string[], mayTidy: boolean) {
  const { client, uid } = cloud;
  if (!client || !uid || busy) return;
  busy = true;
  try {
    let waiting = 0;
    for (const key of keys) {
      const saved = await read(key);
      if (!saved || saved.upFor === uid) continue;
      const { error } = await client.storage.from(BUCKET).upload(`${uid}/${key}`, saved.blob, { contentType: saved.blob.type });
      if (error && !/exists|duplicate/i.test(error.message)) waiting++;
      else await write({ ...saved, upFor: uid });
    }
    usePictures.setState({ waiting });
    if (mayTidy && !tidied) {
      tidied = true;
      const { data } = await client.storage.from(BUCKET).list(uid, { limit: 1000 });
      // A day's grace, in case another device added one this device hasn't heard about.
      const old = (data ?? []).filter((f) => !keys.includes(f.name) && Date.now() - Date.parse(f.created_at ?? '') > 86_400_000);
      if (old.length) await client.storage.from(BUCKET).remove(old.map((f) => `${uid}/${f.name}`));
    }
  } catch { /* offline: the next sync tries again */ } finally {
    busy = false;
  }
}
export async function allUploaded(keys: string[]) {
  for (const key of keys) {
    const saved = await read(key);
    if (saved && saved.upFor !== cloud.uid) return false;
  }
  return true;
}
export async function forgetPictures() {
  await run('readwrite', (s) => s.clear());
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
  tidied = false;
}

/** For backup files. */
export async function packPictures(keys: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const key of keys) {
    await load(key).catch(() => null);
    const saved = await read(key);
    if (saved) out[key] = await new Promise((done, fail) => {
      const r = new FileReader();
      r.onload = () => done(r.result as string);
      r.onerror = () => fail(r.error);
      r.readAsDataURL(saved.blob);
    });
  }
  return out;
}
export async function unpackPictures(all: unknown) {
  if (typeof all !== 'object' || !all) return;
  for (const [key, data] of Object.entries(all)) {
    if (!/^[a-z0-9]{6,40}$/.test(key) || typeof data !== 'string' || !/^data:image\/(webp|jpeg);base64,/.test(data)) continue;
    if (await read(key)) continue;
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    await write({ key, blob: new Blob([bytes], { type: data.slice(5, data.indexOf(';')) }), upFor: null });
  }
}
