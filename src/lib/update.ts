// A home-screen app can stay open for days. When it comes back to the front and
// a newer version has been published, reload into it. Everything typed is
// already saved, so nothing is lost; it still waits if someone is mid-edit.
const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src;
let checked = Date.now();
async function check() {
  if (document.hidden || !mine || Date.now() - checked < 10 * 60_000) return;
  checked = Date.now();
  try {
    const page = await (await fetch(location.pathname, { cache: 'no-store' })).text();
    const latest = page.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    const busy = document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, select');
    if (latest && new URL(latest, location.href).href !== mine && !busy) location.reload();
  } catch { /* offline: try next time */ }
}
if (import.meta.env.PROD) document.addEventListener('visibilitychange', () => void check());
