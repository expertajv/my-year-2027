import { useStore } from '../store';

/** Read by the sky every frame. `pulse` is a flash of light that fades. */
export const sky = { pulse: 0, energy: 0, shift: 0 };

export const effectsOn = () =>
  useStore.getState().data.settings.sky === 'full' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sparks from a finished thing, and the sky answers. */
export function celebrate(from: Element | null, big = false) {
  if (!effectsOn()) return;
  sky.pulse = Math.min(1.6, sky.pulse + (big ? 1.4 : 0.7));
  if (!from) return;
  const box = from.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'sparks';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${box.left + box.width / 2}px`;
  layer.style.top = `${box.top + box.height / 2}px`;
  document.body.append(layer);
  const n = big ? 34 : 14, reach = big ? 190 : 62;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    const angle = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const r = reach * (0.45 + Math.random() * 0.55);
    layer.append(s);
    s.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(angle) * r}px), calc(-50% + ${Math.sin(angle) * r + (big ? 40 : 12)}px)) scale(0)`, opacity: 0 },
    ], { duration: (big ? 1100 : 600) + Math.random() * 300, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
  }
  const ring = document.createElement('b');
  layer.append(ring);
  ring.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0.9 }, { transform: `translate(-50%,-50%) scale(${big ? 9 : 3})`, opacity: 0 }], { duration: big ? 900 : 550, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => layer.remove(), 1500);
}

// Cards light up at the edge nearest the pointer.
if (window.matchMedia('(hover: hover)').matches) {
  window.addEventListener('pointermove', (e) => {
    const card = (e.target as Element | null)?.closest?.<HTMLElement>('.lit');
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - box.left}px`);
    card.style.setProperty('--my', `${e.clientY - box.top}px`);
  }, { passive: true });
}
