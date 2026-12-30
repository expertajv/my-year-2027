import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, ImagePlus, Pause, Pencil, Play, Plus, Trash2, Wand2, X } from 'lucide-react';
import { move, removeById, update, useData } from '../store';
import { CATEGORIES, MAX_BOARD, newId, TILE_SIZES, type BoardTile, type Category, type GoalItem } from '../model';
import { LIBRARY, photoFor } from '../data/library';
import { savePicture } from '../lib/images';
import { celebrate, effectsOn } from '../lib/fx';
import { plural } from '../lib/format';
import { confirmDelete, openForm, toast } from '../ui-store';
import { Button, IconButton, inputClass, Menu, Progress } from './ui';
import { FullDialog } from './FullDialog';
import { Picture } from './Picture';

type Size = BoardTile['size'];
const SIZE_LABEL: Record<Size, string> = { small: 'Small', wide: 'Wide', tall: 'Tall', large: 'Large' };
const SPAN: Record<Size, string> = { small: '', wide: 'col-span-2', tall: 'row-span-2', large: 'col-span-2 row-span-2' };
// A mix that packs neatly, so a new board looks arranged without any effort.
const RHYTHM: Size[] = ['large', 'small', 'tall', 'small', 'wide', 'small', 'small', 'tall', 'wide', 'small'];

type NewTile = { picture: string; words?: string; category?: Category; goalId?: string | null };
/** Returns how many fitted. */
function addTiles(tiles: NewTile[]) {
  let added = 0;
  update((d) => {
    for (const t of tiles.slice(0, MAX_BOARD - d.board.length)) {
      const photos = d.board.length;
      d.board.push({ id: newId(), picture: t.picture, words: t.words ?? '', category: t.category ?? 'Dreams', size: t.picture ? RHYTHM[photos % RHYTHM.length]! : 'wide', goalId: t.goalId ?? null });
      added++;
    }
  });
  if (added < tiles.length) toast(`The board holds ${MAX_BOARD}. Remove some to add more.`);
  return added;
}
/** A goal shows one picture at a time, so a new one takes over from the old. */
export const linkToGoal = (tile: NewTile, goal: GoalItem) => {
  update((d) => { for (const b of d.board) if (b.goalId === goal.id) b.goalId = null; });
  addTiles([{ ...tile, category: goal.category, goalId: goal.id, words: goal.title.slice(0, 200) }]);
};

async function addFiles(files: Iterable<File>, use: (tiles: NewTile[]) => void) {
  const tiles: NewTile[] = [];
  let failed = 0;
  for (const f of files) {
    if (!f.type.startsWith('image/') && !/\.(heic|heif|avif)$/i.test(f.name)) { failed++; continue; }
    try { tiles.push({ picture: `mine:${await savePicture(f)}` }); } catch { failed++; }
  }
  if (tiles.length) use(tiles);
  if (failed) toast(`${plural(failed, 'file')} couldn’t be opened as a picture. Try JPG or PNG.`);
}

/** Choose pictures: your own, the built-in set, or words. With `goal`, picks one for that goal. */
export function PicturePicker({ goal, onClose }: { goal?: GoalItem; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [filter, setFilter] = useState<Category | null>(goal?.category ?? null);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const finish = (tiles: NewTile[]) => {
    if (goal) linkToGoal(tiles[0]!, goal);
    else if (addTiles(tiles)) toast(`Added ${plural(tiles.length, 'item')} to your board`);
    onClose();
  };
  const own = async (files: File[]) => { setBusy(true); await addFiles(goal ? files.slice(0, 1) : files, finish); setBusy(false); };
  const submitWords = (e: FormEvent) => {
    e.preventDefault();
    if (!words.trim()) return setError('Write something first.');
    finish([{ picture: '', words: words.trim() }]);
  };
  const board = useData((d) => d.board);
  const shown = LIBRARY.filter((p) => (!filter || p.category === filter) && (goal || !board.some((b) => b.picture === `library:${p.name}`)));
  return (
    <FullDialog label={goal ? `Picture for ${goal.title}` : 'Add to your board'} onClose={onClose}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-xl font-semibold">{goal ? `Picture for “${goal.title}”` : 'Add to your board'}</h2>
        <IconButton label="Close" icon={X} onClick={onClose} />
      </div>
      <button type="button" disabled={busy} onClick={() => file.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void own([...e.dataTransfer.files]); }}
        className="grid min-h-32 w-full place-items-center content-center gap-2 rounded-2xl border-2 border-dashed border-edge/60 p-4 text-center transition hover:border-accent">
        <ImagePlus size={28} className="text-accent" aria-hidden />
        <span className="font-semibold">{busy ? 'Getting them ready…' : goal ? 'Choose your own photo' : 'Choose your own photos'}</span>
        <span className="text-sm text-soft">Or drop them here. Private to your account.</span>
      </button>
      <input ref={file} type="file" accept="image/*" multiple={!goal} aria-label="Your photos" className="hidden" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) void own(files); }} />

      {!goal && (
        <form onSubmit={submitWords} noValidate className="mt-5">
          <label htmlFor="board-words" className="mb-1 block text-sm font-medium">Or put words on the board</label>
          <div className="flex gap-2">
            <input id="board-words" value={words} maxLength={160} placeholder="I am calm with money" onChange={(e) => { setWords(e.target.value); setError(''); }} className={inputClass} />
            <Button type="submit" icon={Plus}>Add</Button>
          </div>
          {error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}
        </form>
      )}

      <h3 className="mb-2 mt-6 text-base font-semibold">Or pick from these</h3>
      <div role="group" aria-label="Filter pictures" className="mb-3 flex flex-wrap gap-1.5">
        {[null, ...CATEGORIES].map((c) => <button key={c ?? 'all'} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)} className={`min-h-9 rounded-full border px-3 text-sm ${filter === c ? 'border-accent font-semibold text-accent' : 'border-line text-soft hover:text-ink'}`}>{c ?? 'All'}</button>)}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {shown.map((p) => {
          const on = picked.includes(p.name);
          return (
            <li key={p.name}>
              <button type="button" aria-pressed={goal ? undefined : on} aria-label={p.alt} onClick={() => goal ? finish([{ picture: `library:${p.name}` }]) : setPicked(on ? picked.filter((x) => x !== p.name) : [...picked, p.name])}
                className={`relative block aspect-[4/3] w-full overflow-hidden rounded-xl transition active:scale-95 ${on ? 'ring-3 ring-accent' : 'hover:brightness-110'}`}>
                <Picture picture={`library:${p.name}`} alt="" />
                {on && <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-accent text-on-accent"><Check size={17} strokeWidth={3} aria-hidden /></span>}
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="text-soft">These are all on your board already.</p>}
      {picked.length > 0 && (
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-4 flex justify-end border-t border-line bg-card p-4 sm:-mx-6 sm:-mb-6">
          <Button variant="primary" onClick={() => finish(picked.map((name) => ({ picture: `library:${name}`, category: LIBRARY.find((p) => p.name === name)!.category })))}>Add {plural(picked.length, 'picture')}</Button>
        </div>
      )}
    </FullDialog>
  );
}

function editTile(tile: BoardTile, goals: GoalItem[]) {
  openForm({
    title: tile.picture ? 'Edit picture' : 'Edit words',
    fields: [
      { name: 'words', label: tile.picture ? 'Caption' : 'Words', value: tile.words, required: !tile.picture, maxLength: 160 },
      { name: 'size', label: 'Size', type: 'select', half: true, value: tile.size, options: TILE_SIZES.map((s) => ({ value: s, label: SIZE_LABEL[s] })) },
      { name: 'category', label: 'Category', type: 'select', half: true, value: tile.category, options: CATEGORIES.map((c) => ({ value: c, label: c })) },
      { name: 'goalId', label: 'Belongs to a goal', type: 'select', value: tile.goalId, options: [{ value: '', label: 'No goal' }, ...goals.map((g) => ({ value: g.id, label: g.title }))] },
    ],
    onSave: (v) => update((d) => {
      const x = d.board.find((b) => b.id === tile.id);
      if (!x) return;
      if (v.goalId && tile.picture) for (const b of d.board) if (b.goalId === v.goalId && b.picture) b.goalId = null;
      Object.assign(x, { words: v.words ?? '', size: v.size as Size, category: v.category as Category, goalId: v.goalId || null });
    }),
    onDelete: () => removeTile(tile),
  });
}
const removeTile = (t: BoardTile) => confirmDelete(t.words || 'this picture', () => update((d) => removeById(d.board, t.id)));

/** Full screen, one at a time, moving on by itself until paused. */
function Viewer({ start, onClose }: { start: number; onClose: () => void }) {
  const board = useData((d) => d.board);
  const goals = useData((d) => d.goals);
  const [at, setAt] = useState(start);
  const [playing, setPlaying] = useState(effectsOn);
  const n = board.length;
  const tile = board[at % Math.max(1, n)];
  const step = (by: number) => setAt((x) => (x + by + n) % n);
  useEffect(() => {
    if (!playing || n < 2) return;
    const t = setTimeout(() => step(1), 7000);
    return () => clearTimeout(t);
  });
  if (!tile) return null;
  const goal = goals.find((g) => g.id === tile.goalId);
  const round = 'bg-black/55 text-white hover:bg-black/80 hover:text-white size-11 rounded-full';
  return (
    <FullDialog full label="Your vision board" onClose={onClose}>
      <div className="relative size-full" onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
        <div key={tile.id + at} className={`viewer absolute inset-0 ${playing ? 'is-playing' : ''}`}>
          {tile.picture ? <Picture picture={tile.picture} alt={tile.words || undefined} /> : <span className="words-tile block size-full" />}
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/40" />
        <div className={`absolute inset-x-0 p-6 sm:p-12 ${tile.picture ? 'bottom-0 pb-24' : 'inset-y-0 grid content-center text-center'}`} aria-live={playing ? 'off' : 'polite'}>
          {tile.words && <p key={tile.id} className="word-in max-w-4xl break-words whitespace-normal! font-display text-4xl font-bold leading-tight text-white sm:text-6xl" style={{ marginInline: tile.picture ? undefined : 'auto' }}>{tile.words}</p>}
          {goal && <div className="mt-4 max-w-md text-left"><p className="mb-2 text-white/85">Next step: {goal.nextStep}</p><Progress label={`${goal.title} progress`} value={goal.progress} /></div>}
        </div>
        <div className="absolute right-4 top-4 flex gap-2">
          {n > 1 && <IconButton label={playing ? 'Pause' : 'Play'} icon={playing ? Pause : Play} className={round} onClick={() => setPlaying(!playing)} />}
          <IconButton label="Close" icon={X} className={round} onClick={onClose} autoFocus />
        </div>
        {n > 1 && <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-4 text-white">
          <IconButton label="Previous" icon={ChevronLeft} className={round} onClick={() => step(-1)} />
          <span className="tabular-nums">{(at % n) + 1} of {n}</span>
          <IconButton label="Next" icon={ChevronRight} className={round} onClick={() => step(1)} />
        </div>}
      </div>
    </FullDialog>
  );
}

export function Board({ filter }: { filter: Category | null }) {
  const board = useData((d) => d.board);
  const goals = useData((d) => d.goals);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const dragId = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const shown = board.filter((b) => !filter || b.category === filter);

  const fill = () => {
    const used = new Set(board.map((b) => b.picture.replace('library:', '')));
    const tiles: NewTile[] = [];
    const from = goals.length ? goals.filter((g) => !board.some((b) => b.goalId === g.id && b.picture)) : [];
    for (const g of from) {
      const p = photoFor(g.title, g.category, used);
      if (!p) break;
      used.add(p.name);
      tiles.push({ picture: `library:${p.name}`, words: g.title.slice(0, 160), category: g.category, goalId: g.id });
    }
    if (!goals.length) for (const c of CATEGORIES) {
      const p = photoFor('', c, used);
      if (p) { used.add(p.name); tiles.push({ picture: `library:${p.name}`, category: c }); }
    }
    addTiles(tiles);
    celebrate(document.querySelector('.board'), true);
  };
  const bare = goals.some((g) => !board.some((b) => b.goalId === g.id && b.picture));

  return (
    <section aria-label="Your board" className="board mb-10">
      {board.length === 0 ? (
        <div className="relative overflow-hidden rounded-3xl border border-line">
          <div aria-hidden className="grid h-[26rem] grid-cols-3 gap-1 opacity-45 sm:grid-cols-4">{LIBRARY.slice(0, 20).map((p, i) => <div key={p.name} className={`overflow-hidden ${i % 5 === 0 ? 'row-span-2' : ''}`}><Picture picture={`library:${p.name}`} alt="" /></div>)}</div>
          <div className="absolute inset-0 grid content-center justify-items-center gap-4 bg-ground/60 p-6 text-center">
            <h2 className="h1-glow text-3xl font-bold sm:text-4xl">See the year you want</h2>
            <p className="max-w-md">Fill this wall with your own photos, pictures from the set, and words that mean something to you.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" icon={Wand2} onClick={fill}>{goals.length ? 'Make a board from my goals' : 'Start with a few pictures'}</Button>
              <Button icon={ImagePlus} onClick={() => setAdding(true)}>Choose my own</Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            {goals.length > 0 && bare && <Button variant="text" icon={Wand2} onClick={fill}>Add pictures for my other goals</Button>}
            <Button icon={Play} onClick={() => setViewing(0)}>Play full screen</Button>
            <Button variant="primary" icon={ImagePlus} onClick={() => setAdding(true)}>Add to board</Button>
          </div>
          {shown.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-5 text-soft">Nothing on the board for {filter?.toLowerCase()} yet.</p>}
          <ul className="grid auto-rows-[42vw] grid-flow-dense grid-cols-2 gap-2 sm:auto-rows-[11.5rem] sm:gap-3 md:grid-cols-4" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
            onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addFiles(e.dataTransfer.files, (t) => { addTiles(t); toast(`Added ${plural(t.length, 'picture')}`); }); } }}>
            {shown.map((t) => {
              const i = board.indexOf(t);
              const goal = goals.find((g) => g.id === t.goalId);
              const name = t.words || (t.picture ? 'picture' : 'words');
              return (
                <li key={t.id} draggable className={`tile group relative min-w-0 focus-within:z-20 ${SPAN[t.size]} ${over === t.id ? 'is-over' : ''}`}
                  onDragStart={(e) => { dragId.current = t.id; e.dataTransfer.setData('text/plain', name); }}
                  onDragOver={(e) => { if (dragId.current) { e.preventDefault(); if (over !== t.id) setOver(t.id); } }}
                  onDragEnd={() => { dragId.current = null; setOver(null); }}
                  onDrop={(e) => { if (!dragId.current) return; e.preventDefault(); const from = board.findIndex((b) => b.id === dragId.current); update((d) => move(d.board, from, i)); setOver(null); }}>
                  <button type="button" aria-label={`Open ${name}`} onClick={() => setViewing(i)} className={`relative block size-full overflow-hidden rounded-2xl text-left ${t.picture ? '' : 'words-tile'}`}>
                    {t.picture && <span className="tile-picture block size-full"><Picture picture={t.picture} alt="" /></span>}
                    {t.picture && (t.words || goal) && <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />}
                    {t.words && <span className={`absolute inset-x-0 break-words font-display font-bold leading-tight text-white ${t.picture ? `bottom-0 p-3 sm:p-4 ${t.size === 'large' ? 'text-xl sm:text-3xl' : 'text-base sm:text-lg'}` : `inset-y-0 grid place-items-center overflow-hidden p-4 text-center ${t.size === 'large' ? 'text-3xl sm:text-5xl' : t.size === 'wide' ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'}`}`}>
                      <span className={goal ? 'mb-1.5 block' : 'block'}>{t.words}</span>
                    </span>}
                    {goal && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50" title={`${goal.progress}%`}><span className="bar block h-full bg-accent" style={{ width: `${goal.progress}%` }} /></span>}
                  </button>
                  <span className="absolute right-1.5 top-1.5 rounded-lg bg-black/60 text-white transition-opacity pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                    <Menu label={`Options for ${name}`} items={[
                      { label: 'Edit', icon: Pencil, run: () => editTile(t, goals) },
                      { label: 'Move earlier', icon: ArrowLeft, disabled: i === 0, run: () => update((d) => move(d.board, i, i - 1)) },
                      { label: 'Move later', icon: ArrowRight, disabled: i === board.length - 1, run: () => update((d) => move(d.board, i, i + 1)) },
                      { label: 'Remove', icon: Trash2, danger: true, run: () => removeTile(t) },
                    ]} />
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {adding && <PicturePicker onClose={() => setAdding(false)} />}
      {viewing !== null && <Viewer start={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}
