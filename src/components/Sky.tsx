import { useEffect, useRef, useState } from 'react';
import { useData } from '../store';
import { sky } from '../lib/fx';
import { painter, rgb } from '../lib/scenes';
import { DIM, TONE_INFO } from '../data/themes';
import { Picture } from './Picture';

/** Horizon colour and how visible the stars are, by hour. */
const HOURS: [number, string, number][] = [
  [0, '#10261c', 1], [5, '#5a3a1c', 0.8], [6.5, '#ff9a4d', 0.3], [9, '#e8c873', 0.05], [12, '#cfe6b8', 0], [16, '#e8c873', 0.05], [18.5, '#ff7f4d', 0.35], [20, '#5c3a22', 0.85], [24, '#10261c', 1],
];
function hourLight(h: number) {
  const i = Math.max(1, HOURS.findIndex(([at]) => at >= h));
  const [a, ca, sa] = HOURS[i - 1]!, [b, cb, sb] = HOURS[i]!;
  const k = (h - a) / (b - a), x = rgb(ca), y = rgb(cb);
  return { dawn: x.map((v, n) => v + (y[n]! - v) * k), stars: sa + (sb - sa) * k };
}

export function Sky({ shift, energy }: { shift: number; energy: number }) {
  const mode = useData((d) => d.settings.sky);
  const look = useData((d) => d.look);
  if (mode === 'off') return <div aria-hidden className="fixed inset-0 -z-10" />;
  if (look.photo) return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden">
      <div className={`size-full ${mode === 'full' ? 'photo-drift' : ''}`}><Picture picture={look.photo} alt="" quiet /></div>
      <div className="absolute inset-0 bg-ground" style={{ opacity: look.dim ?? DIM }} />
    </div>
  );
  return <Live shift={shift} energy={energy} />;
}

function Live({ shift, energy }: { shift: number; energy: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mode = useData((d) => d.settings.sky);
  const accent = useData((d) => d.settings.accent);
  const scene = useData((d) => d.look.scene ?? 'aurora');
  const base = TONE_INFO[useData((d) => d.look.tone ?? 'moss')].ground;
  const [failed, setFailed] = useState(false);
  const goal = useRef({ shift, energy, accent, scene, base });
  const redraw = useRef(() => {});
  useEffect(() => { goal.current = { shift, energy, accent, scene, base }; redraw.current(); }, [shift, energy, accent, scene, base]);

  useEffect(() => {
    const el = canvas.current!;
    const paint = painter(el);
    if (!paint) return setFailed(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let frame = 0, last = 0, time = 40;
    const size = () => {
      // Soft shapes don't need full resolution, and this keeps the fan quiet.
      const scale = Math.min(1, 900 / Math.max(innerWidth, innerHeight));
      el.width = Math.round(innerWidth * scale);
      el.height = Math.round(innerHeight * scale);
    };
    const draw = (dt: number) => {
      const g = goal.current, ease = 1 - Math.exp(-dt * 1.6);
      sky.shift += (g.shift - sky.shift) * ease;
      sky.energy += (g.energy - sky.energy) * ease;
      sky.pulse *= Math.exp(-dt * 1.7);
      mouse.x += (mouse.tx - mouse.x) * ease;
      mouse.y += (mouse.ty - mouse.y) * ease;
      const now = new Date();
      paint({ ...hourLight(now.getHours() + now.getMinutes() / 60), scene: g.scene, accent: g.accent, base: g.base, time, energy: sky.energy, pulse: sky.pulse, shift: sky.shift, mouse: [mouse.x, mouse.y] });
    };
    const still = () => { sky.shift = goal.current.shift; sky.energy = goal.current.energy; sky.pulse = 0; draw(0); };
    const moving = () => mode === 'full' && !reduce.matches;
    const loop = (ms: number) => {
      frame = requestAnimationFrame(loop);
      if (ms - last < 32) return; // about 30 frames a second
      const dt = Math.min(0.1, (ms - last) / 1000);
      last = ms;
      time += dt;
      draw(dt);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (document.hidden) return;
      if (moving()) frame = requestAnimationFrame(loop);
      else still();
    };
    const resize = () => { size(); run(); };
    const point = (e: PointerEvent) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; };
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(frame); setFailed(true); };
    redraw.current = () => { if (!moving() && !document.hidden) still(); };
    const slow = setInterval(() => redraw.current(), 60_000);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', point, { passive: true });
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener('change', run);
    el.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(slow);
      redraw.current = () => {};
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', point);
      document.removeEventListener('visibilitychange', run);
      reduce.removeEventListener('change', run);
      el.removeEventListener('webglcontextlost', lost);
    };
  }, [mode]);

  return (
    <div aria-hidden className={`fixed inset-0 -z-10 ${failed ? 'sky-fallback' : ''}`}>
      {!failed && <canvas ref={canvas} className="size-full animate-sky" />}
    </div>
  );
}
