import { Pencil, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { updateDay, useData, useDay } from '../store';
import { focusFor } from '../data/daily';
import { openForm } from '../ui-store';
import { celebrate } from '../lib/fx';
import { Checkbox, IconButton } from './ui';

export function DailyFocus({ iso, isToday }: { iso: string; isToday: boolean }) {
  const { focus } = useDay(iso);
  const goals = useData((d) => d.goals);
  const [skip, setSkip] = useState(0);
  const text = focus?.text ?? focusFor(iso, goals, skip);
  const done = focus?.done ?? false;
  const goal = goals.find((g) => g.nextStep === text);
  return (
    <section aria-label="One thing to focus on" className={`focus-card lit rounded-2xl p-5 ${done ? 'is-done' : ''}`}>
      <div className="flex items-start gap-4">
        <span className="mt-1"><Checkbox checked={done} label={`Done: ${text}`} onChange={() => {
          updateDay(iso, (d) => { d.focus = { text, done: !done }; });
          if (!done) celebrate(document.querySelector('.focus-card'), true);
        }} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-sm font-semibold tracking-normal text-accent">{isToday ? 'One thing to focus on today' : 'One thing for this day'}</h2>
          <p key={text} className={`mt-1 animate-rise break-words font-display text-xl font-semibold leading-snug sm:text-2xl ${done ? 'text-soft line-through' : ''}`}>{text}</p>
          {goal && <p className="mt-1 text-sm text-soft">Next step for “{goal.title}”</p>}
        </div>
        <span className="flex shrink-0">
          {!done && <IconButton label="Suggest another" icon={Shuffle} onClick={() => {
            const n = skip + 1;
            setSkip(n);
            updateDay(iso, (d) => { d.focus = { text: focusFor(iso, goals, n), done: false }; });
          }} />}
          <IconButton label="Write my own focus" icon={Pencil} onClick={() => openForm({
            title: 'One thing to focus on', fields: [{ name: 'text', label: 'Focus', required: true, value: text }],
            onSave: (v) => updateDay(iso, (d) => { d.focus = { text: v.text!, done: false }; }),
          })} />
        </span>
      </div>
    </section>
  );
}
