import { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus } from 'lucide-react';
import { update, useData } from '../store';
import { SCENES, TONES, type Scene } from '../model';
import { DIM, SCENE_LABEL, THEMES, TONE_INFO } from '../data/themes';
import { LIBRARY } from '../data/library';
import { painter, rgb } from '../lib/scenes';
import { savePicture } from '../lib/images';
import { contrast } from '../lib/format';
import { toast } from '../ui-store';
import { Button, Card } from './ui';
import { Picture } from './Picture';

const ACCENTS = [['Green', '#3be477'], ['Lime', '#b9f227'], ['Teal', '#2fe0c0'], ['Amber', '#ffbe3d'], ['Coral', '#ff8a6b'], ['White', '#f2f5f2']] as const;
const chip = (on: boolean) => `min-h-11 rounded-xl border text-sm transition ${on ? 'border-accent font-semibold text-accent' : 'border-line text-soft hover:border-edge hover:text-ink'}`;
const tile = (on: boolean) => `relative block aspect-[8/5] w-full overflow-hidden rounded-xl transition active:scale-95 ${on ? 'ring-3 ring-accent' : 'ring-1 ring-line hover:ring-edge'}`;
const Tick = () => <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-accent text-on-accent"><Check size={15} strokeWidth={3} aria-hidden /></span>;

/** Small real pictures of each background, drawn once by the same shader. */
function useShots(wanted: { key: string; scene: Scene; accent: string; base: string }[]) {
  const [shots, setShots] = useState<Record<string, string>>({});
  const want = JSON.stringify(wanted);
  useEffect(() => {
    const el = document.createElement('canvas');
    el.width = 240; el.height = 150;
    const paint = painter(el);
    if (!paint) return;
    const out: Record<string, string> = {};
    for (const w of JSON.parse(want) as typeof wanted) {
      paint({ ...w, time: 40, energy: 0.6, pulse: 0, shift: 0, stars: 1, dawn: rgb('#5c3a22'), mouse: [0, 0] });
      out[w.key] = el.toDataURL('image/webp', 0.8);
    }
    setShots(out);
    el.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  }, [want]);
  return shots;
}
const Shot = ({ src }: { src?: string }) => (src ? <img src={src} alt="" className="size-full object-cover" /> : <span className="sky-fallback block size-full" />);

export function Look() {
  const { accent, sky } = useData((d) => d.settings);
  const look = useData((d) => d.look);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const scene = look.scene ?? 'aurora', tone = look.tone ?? 'moss', dim = look.dim ?? DIM;
  const live = sky !== 'off' && !look.photo;
  const shots = useShots([
    ...THEMES.map((t) => ({ key: t.name, scene: t.scene, accent: t.accent, base: TONE_INFO[t.tone].ground })),
    ...SCENES.map((s) => ({ key: s, scene: s, accent, base: TONE_INFO[tone].ground })),
  ]);

  const setAccent = (hex: string) => {
    if (contrast(hex, TONE_INFO[tone].card) < 4.5) return setError('Too dark to read on a black background. Try a brighter one.');
    setError('');
    update((d) => { d.settings.accent = hex; });
  };
  const pickScene = (s: Scene) => update((d) => { d.look.scene = s; delete d.look.photo; if (d.settings.sky === 'off') d.settings.sky = 'full'; });
  const pickPhoto = (picture: string) => update((d) => { d.look.photo = picture; if (d.settings.sky === 'off') d.settings.sky = 'full'; });
  const own = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { pickPhoto(`mine:${await savePicture(f)}`); } catch { toast('That file couldn’t be opened as a picture. Try JPG or PNG.'); }
    setBusy(false);
  };

  return (
    <Card title="Look" className="lg:col-span-2">
      <h3 className="mb-2 text-base font-semibold">Themes</h3>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {THEMES.map((t) => {
          const on = live && t.scene === scene && t.tone === tone && t.accent === accent;
          return (
            <li key={t.name}>
              <button type="button" aria-pressed={on} onClick={() => { setError(''); update((d) => { d.settings.accent = t.accent; d.look.tone = t.tone; }); pickScene(t.scene); }} className="block w-full rounded-xl text-left">
                <span className={tile(on)}><Shot src={shots[t.name]} />{on && <Tick />}</span>
                <span className="mt-1.5 flex items-center gap-2 text-sm"><span className="size-3 shrink-0 rounded-full" style={{ background: t.accent }} />{t.name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 text-soft">Or mix your own.</p>
      <h3 className="mb-2 mt-4 text-base font-semibold">Background</h3>
      <div role="group" aria-label="Background" className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {SCENES.map((s) => (
          <button key={s} type="button" aria-pressed={live && s === scene} onClick={() => pickScene(s)} className="block rounded-xl text-left text-sm">
            <span className={tile(live && s === scene)}><Shot src={shots[s]} />{live && s === scene && <Tick />}</span><span className="mt-1 block">{SCENE_LABEL[s]}</span>
          </button>
        ))}
        <button type="button" aria-pressed={sky === 'off'} onClick={() => update((d) => { d.settings.sky = 'off'; })} className="block rounded-xl text-left text-sm">
          <span className={`${tile(sky === 'off')} bg-ground`}>{sky === 'off' && <Tick />}</span><span className="mt-1 block">Plain</span>
        </button>
      </div>

      <h3 className="mb-2 mt-6 text-base font-semibold">Or a photo</h3>
      <div role="group" aria-label="Photo background" className="-mx-1 flex gap-3 overflow-x-auto p-1 pb-3">
        <button type="button" disabled={busy} onClick={() => file.current?.click()} className="grid aspect-[8/5] w-32 shrink-0 place-items-center content-center gap-1 rounded-xl border-2 border-dashed border-edge/60 text-sm transition hover:border-accent"><ImagePlus size={20} className="text-accent" aria-hidden />{busy ? 'Adding…' : 'Your photo'}</button>
        {look.photo?.startsWith('mine:') && <div className="w-32 shrink-0"><button type="button" aria-label="Your photo" aria-pressed={sky !== 'off'} onClick={() => pickPhoto(look.photo!)} className={tile(sky !== 'off')}><Picture picture={look.photo} alt="" />{sky !== 'off' && <Tick />}</button></div>}
        {LIBRARY.map((p) => {
          const on = sky !== 'off' && look.photo === `library:${p.name}`;
          return <div key={p.name} className="w-32 shrink-0"><button type="button" aria-label={p.alt} aria-pressed={on} onClick={() => pickPhoto(`library:${p.name}`)} className={tile(on)}><Picture picture={`library:${p.name}`} alt="" />{on && <Tick />}</button></div>;
        })}
      </div>
      <input ref={file} type="file" accept="image/*" aria-label="Background photo" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void own(f); }} />
      {look.photo && sky !== 'off' && (
        <label className="mt-1 flex max-w-md items-center gap-3 text-sm"><span className="shrink-0">Darken the photo</span>
          <input type="range" min={30} max={90} step={5} value={Math.round(dim * 100)} onChange={(e) => update((d) => { d.look.dim = Number(e.target.value) / 100; })} className="min-w-0 flex-1 accent-[var(--accent)]" />
        </label>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <div>
          <h3 className="mb-2 text-base font-semibold">Accent colour</h3>
          <div role="group" aria-label="Accent colour" className="flex flex-wrap gap-2.5">
            {ACCENTS.map(([label, hex]) => (
              <button key={hex} type="button" aria-label={label} title={label} aria-pressed={accent === hex} onClick={() => setAccent(hex)} style={{ background: hex }} className={`grid size-10 place-items-center rounded-full text-ground transition hover:scale-110 ${accent === hex ? 'ring-2 ring-ink ring-offset-3 ring-offset-card' : ''}`}>
                {accent === hex && <Check size={18} strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center justify-between gap-3 text-sm">Your own colour
            <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-ground p-1" />
          </label>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </div>
        <div>
          <h3 className="mb-2 text-base font-semibold">Page and cards</h3>
          <div role="group" aria-label="Page and cards" className="grid grid-cols-2 gap-2">
            {TONES.map((t) => (
              <button key={t} type="button" aria-pressed={tone === t} onClick={() => update((d) => { d.look.tone = t; })} className={`${chip(tone === t)} flex items-center gap-2 px-3`}>
                <span className="size-5 shrink-0 rounded-md border border-edge" style={{ background: `linear-gradient(135deg, ${TONE_INFO[t].line} 50%, ${TONE_INFO[t].ground} 50%)` }} />{TONE_INFO[t].label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-base font-semibold">Motion</h3>
          <div role="group" aria-label="Motion" className="grid grid-cols-2 gap-2">
            {(['full', 'calm'] as const).map((m) => <Button key={m} disabled={sky === 'off'} aria-pressed={sky === m} className={sky === m ? 'border-accent! text-accent!' : ''} onClick={() => update((d) => { d.settings.sky = m; })}>{{ full: 'Moving', calm: 'Still' }[m]}</Button>)}
          </div>
          <p className="mt-2 text-sm text-soft">Live backgrounds get brighter as you finish things. Still saves battery and turns off the sparks.</p>
        </div>
      </div>
    </Card>
  );
}
