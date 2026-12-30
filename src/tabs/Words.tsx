import { useState } from 'react';
import { Plus } from 'lucide-react';
import { removeById, update, useData } from '../store';
import { MAX_TOP_WORDS, newId, type WordItem } from '../model';
import { dailyIndex, useToday } from '../lib/date';
import { confirmDelete, openForm } from '../ui-store';
import { Button, Empty, PageHead } from '../components/ui';

const SIZES = ['clamp(1.1rem,2.4vw,1.6rem)', 'clamp(1.4rem,3.4vw,2.3rem)', 'clamp(1.8rem,4.6vw,3.2rem)', 'clamp(2.2rem,6.4vw,4.6rem)', 'clamp(2.9rem,9vw,6.6rem)'];
const SIZE_NAMES = ['Smallest', 'Small', 'Medium', 'Large', 'Largest'];

function wordForm(words: WordItem[], word?: WordItem) {
  openForm({
    title: word ? 'Edit word' : 'Add a word',
    fields: [
      { name: 'text', label: 'Word', required: true, maxLength: 24, value: word?.text },
      { name: 'size', label: 'Size', type: 'select', half: true, value: word?.size ?? 3, options: SIZE_NAMES.map((label, i) => ({ value: String(i + 1), label })) },
      { name: 'top', label: `One of my top ${MAX_TOP_WORDS}`, type: 'select', half: true, value: word?.top ? 'yes' : 'no', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes, in colour' }] },
    ],
    validate: (v) => {
      const errors: Record<string, string> = {};
      if (words.some((w) => w.id !== word?.id && w.text.toLowerCase() === v.text!.toLowerCase())) errors.text = 'That word is already here.';
      if (v.top === 'yes' && words.filter((w) => w.top && w.id !== word?.id).length >= MAX_TOP_WORDS) errors.top = `You already have ${MAX_TOP_WORDS}. Take one off first.`;
      return errors;
    },
    onSave: (v) => update((d) => {
      const next = { text: v.text!.toUpperCase(), size: Number(v.size), top: v.top === 'yes' };
      const found = word && d.words.find((w) => w.id === word.id);
      if (found) Object.assign(found, next);
      else d.words.push({ id: newId(), ...next });
    }),
    onDelete: word && (() => confirmDelete(word.text, () => update((d) => removeById(d.words, word.id)))),
  });
}

export function Words() {
  const words = useData((d) => d.words);
  const year = useData((d) => d.settings.year);
  const today = useToday();
  const [fewer, setFewer] = useState(false);
  const shown = fewer ? words.filter((w) => w.top) : words;
  const daily = words[dailyIndex(today, words.length)];
  return (
    <>
      <PageHead title={`Manifesting ${year}`} sub={daily ? <>Today’s word is <strong className="text-accent">{daily.text}</strong>. A new one comes up every day.</> : 'Add the words you want to live by.'} action={
        <div className="flex gap-2">
          <Button aria-pressed={fewer} onClick={() => setFewer(!fewer)}>{fewer ? 'Show all' : 'Fewer words'}</Button>
          <Button variant="primary" icon={Plus} onClick={() => wordForm(words)}>Add a word</Button>
        </div>} />
      {shown.length === 0
        ? <Empty>{words.length ? 'None of your words are in your top 6 yet. Show all, then pick one to mark it.' : 'No words yet.'}</Empty>
        : (
          <ul className="flex min-h-[55vh] flex-wrap content-center items-center justify-center gap-x-[0.35em] gap-y-2 lit rounded-2xl px-3 py-10 sm:gap-x-8 sm:px-8">
            {shown.map((w, i) => (
              <li key={w.id} className="word-float max-w-full" style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${7 + (i % 4) * 1.3}s` }}>
                <button type="button" aria-label={`Edit ${w.text}`} onClick={() => wordForm(words, w)} style={{ fontSize: SIZES[w.size - 1] }}
                  className={`max-w-full break-words rounded-lg px-1 font-display font-extrabold leading-none tracking-tight word transition ${w.top ? 'glow-text text-accent' : 'text-soft hover:text-ink'}`}>
                  {w.text}
                </button>
              </li>
            ))}
          </ul>
        )}
      <p className="mt-3 text-sm text-soft">Pick a word to change its size or colour, or to remove it.</p>
    </>
  );
}
