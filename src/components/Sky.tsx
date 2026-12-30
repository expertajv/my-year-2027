import { useEffect, useRef, useState } from 'react';
import { useData } from '../store';
import { sky } from '../lib/fx';

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
// An aurora over a dark horizon. The curtains take the accent colour, the
// horizon takes the hour, and u_energy is how much of today is done.
const FRAG = `precision highp float;
uniform vec2 u_size; uniform float u_time, u_energy, u_pulse, u_shift, u_night; uniform vec3 u_accent, u_dawn; uniform vec2 u_mouse;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 7.1; a *= .5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / u_size; float wide = u_size.x / u_size.y;
  vec2 q = vec2(uv.x * wide, uv.y); q.x += u_shift + u_mouse.x * .05;
  vec3 col = vec3(.031, .040, .033);
  float t = u_time * .05;
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float x = q.x * (.75 + n * .28) + n * 4.7;
    float path = .56 + n * .13 + (fbm(vec2(x * 1.1 - t * (1. + n * .4), t * .7 + n * 9.)) - .5) * .62 + u_mouse.y * .03;
    float d = uv.y - path;
    // A crisp lower hem with light streaming up from it.
    float curtain = d > 0. ? exp(-d * (4.4 - u_energy * 1.3)) : exp(d * 46.);
    float fold = fbm(vec2(x * 2.3 - t * 1.6, t + n * 3.));
    float fine = noise(vec2(x * 34. + fold * 16., t * 5. + n * 11.));
    float rays = mix(.34, 1.25, pow(fine, 1.5)) * mix(.45, 1.3, smoothstep(.3, .7, fold));
    float sway = smoothstep(.26, .62, fbm(vec2(x * .75 + t * 1.3, n * 5. + t)));
    vec3 tint = mix(u_accent, mix(u_accent, u_dawn, .6), clamp(d * 2.2 + n * .1, 0., 1.));
    tint = mix(tint, vec3(.86, 1., .9), exp(-abs(d) * 48.) * .4);
    col += tint * curtain * rays * sway * (.95 - n * .2) * (.62 + u_energy * .5 + u_pulse * .8);
  }
  col += u_dawn * exp(-uv.y * 4.6) * .30 * (1. + u_pulse * .4);
  vec2 g = gl_FragCoord.xy / u_size.y * 58.; vec2 cell = floor(g); float s = hash(cell + 3.);
  if (s > .945) { vec2 c = fract(g) - vec2(hash(cell+1.), hash(cell+2.)) * .6 - .2;
    col += vec3(.85, 1., .9) * smoothstep(.085, 0., length(c)) * (.35 + .65 * sin(u_time * (.6 + s) + s * 90.) * .5 + .3) * u_night * smoothstep(.12, .55, uv.y); }
  col = col / (1. + max(col.g, max(col.r, col.b)) * .95);
  col += (hash(gl_FragCoord.xy + fract(u_time)) - .5) * .014;
  gl_FragColor = vec4(col, 1.);
}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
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
  const canvas = useRef<HTMLCanvasElement>(null);
  const mode = useData((d) => d.settings.sky);
  const accent = useData((d) => d.settings.accent);
  const [failed, setFailed] = useState(false);
  const goal = useRef({ shift, energy, accent });
  useEffect(() => { goal.current = { shift, energy, accent }; }, [shift, energy, accent]);

  useEffect(() => {
    if (mode === 'off') return;
    const el = canvas.current!;
    const gl = el.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return setFailed(true);
    const program = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setFailed(true);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
    const at = (n: string) => gl.getUniformLocation(program, n);
    const u = { size: at('u_size'), time: at('u_time'), energy: at('u_energy'), pulse: at('u_pulse'), shift: at('u_shift'), night: at('u_night'), accent: at('u_accent'), dawn: at('u_dawn'), mouse: at('u_mouse') };

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let frame = 0, last = 0, time = 40;
    const size = () => {
      // Soft shapes don't need full resolution, and this keeps the fan quiet.
      const scale = Math.min(1, 900 / Math.max(innerWidth, innerHeight));
      el.width = Math.round(innerWidth * scale);
      el.height = Math.round(innerHeight * scale);
      gl.viewport(0, 0, el.width, el.height);
    };
    const draw = (dt: number) => {
      const g = goal.current, ease = 1 - Math.exp(-dt * 1.6);
      sky.shift += (g.shift - sky.shift) * ease;
      sky.energy += (g.energy - sky.energy) * ease;
      sky.pulse *= Math.exp(-dt * 1.7);
      mouse.x += (mouse.tx - mouse.x) * ease;
      mouse.y += (mouse.ty - mouse.y) * ease;
      const now = new Date(), light = hourLight(now.getHours() + now.getMinutes() / 60);
      gl.uniform2f(u.size, el.width, el.height);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.energy, sky.energy);
      gl.uniform1f(u.pulse, sky.pulse);
      gl.uniform1f(u.shift, sky.shift);
      gl.uniform1f(u.night, light.stars);
      gl.uniform3fv(u.accent, rgb(g.accent));
      gl.uniform3fv(u.dawn, light.dawn);
      gl.uniform2f(u.mouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const still = () => { sky.shift = goal.current.shift; sky.energy = goal.current.energy; sky.pulse = 0; draw(0); };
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
      if (mode === 'full' && !reduce.matches) frame = requestAnimationFrame(loop);
      else still();
    };
    const resize = () => { size(); run(); };
    const point = (e: PointerEvent) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; };
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(frame); setFailed(true); };
    const slow = setInterval(() => { if (mode === 'calm' || reduce.matches) run(); }, 60_000);
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', point, { passive: true });
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener('change', run);
    el.addEventListener('webglcontextlost', lost);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(slow);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', point);
      document.removeEventListener('visibilitychange', run);
      reduce.removeEventListener('change', run);
      el.removeEventListener('webglcontextlost', lost);
    };
  }, [mode]);

  return (
    <div aria-hidden className={`fixed inset-0 -z-10 ${failed && mode !== 'off' ? 'sky-fallback' : ''}`}>
      {mode !== 'off' && !failed && <canvas ref={canvas} className="size-full animate-sky" />}
    </div>
  );
}
