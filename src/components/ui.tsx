import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from 'react';
import { Check, Minus, MoreHorizontal, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { num, parseNumber } from '../lib/format';
import { confirmDelete } from '../ui-store';
import { celebrate } from '../lib/fx';

export const inputClass =
  'w-full min-h-11 rounded-xl border border-edge/60 bg-ground px-3 py-2 text-base text-ink transition-colors hover:border-edge focus:border-accent';

export function Card({ title, action, children, className = '' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 lit rounded-2xl p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, sub, action }: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="on-sky min-w-0">
        <h1 className="h1-glow text-3xl font-bold sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1 max-w-prose text-soft">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

type Variant = 'primary' | 'quiet' | 'danger' | 'text';
const variants: Record<Variant, string> = {
  primary: 'btn-glow bg-accent text-on-accent font-semibold',
  quiet: 'border border-line bg-raised text-ink hover:border-edge',
  danger: 'bg-danger text-ground font-semibold hover:brightness-110',
  text: 'text-accent hover:bg-raised',
};
export function Button({ variant = 'quiet', icon: Icon, children, className = '', ...rest }: { variant?: Variant; icon?: LucideIcon } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-medium transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${className}`}>
      {Icon && <Icon size={17} aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({ label, icon: Icon, className = '', ...rest }: { label: string; icon: LucideIcon } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={`grid size-9 shrink-0 place-items-center rounded-lg text-soft transition hover:bg-raised hover:text-ink active:scale-90 disabled:opacity-35 ${className}`}>
      <Icon size={17} aria-hidden />
    </button>
  );
}
export function EditDelete({ name, onEdit, onDelete, note }: { name: string; onEdit: () => void; onDelete: () => void; note?: string }) {
  return (
    <div className="flex shrink-0">
      <IconButton label={`Edit ${name}`} icon={Pencil} onClick={onEdit} />
      <IconButton label={`Delete ${name}`} icon={Trash2} onClick={() => confirmDelete(name, onDelete, note)} />
    </div>
  );
}

export function Progress({ value, label, warn }: { value: number; label: string; warn?: boolean }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} className="h-2 overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full transition-[width] duration-500 ease-out ${warn ? 'bg-warn' : 'bar bg-accent'}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={(e) => { if (!checked) celebrate(e.currentTarget); onChange(); }} className="-m-1.5 grid size-9 shrink-0 place-items-center rounded-lg">
      <span className={`grid size-[22px] place-items-center rounded-md border transition ${checked ? 'border-accent bg-accent text-on-accent' : 'border-edge hover:border-accent'}`}>
        {checked && <Check size={15} strokeWidth={3} className="animate-pop" aria-hidden />}
      </span>
    </button>
  );
}

/** A number you can type or nudge. Commits on Enter or when you leave the box. */
export function NumberInput({ value, onCommit, label, min = 0, max = 1e6, whole, className = '' }: { value: number; onCommit: (n: number) => void; label: string; min?: number; max?: number; whole?: boolean; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState('');
  const errorId = useId();
  const commit = () => {
    if (draft === null) return;
    const n = parseNumber(draft);
    if (n === null) return setError('Enter a number');
    if (n < min || n > max) return setError(`Use ${num(min)} to ${num(max)}`);
    if (whole && !Number.isInteger(n)) return setError('Use a whole number');
    setError('');
    setDraft(null);
    if (n !== value) onCommit(n);
  };
  return (
    <span className="relative inline-block">
      <input
        inputMode="decimal" aria-label={label} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        value={draft ?? num(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => { setDraft(e.target.value); setError(''); }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') { setDraft(null); setError(''); }
        }}
        className={`h-9 rounded-lg border bg-ground px-1 text-center tabular-nums ${error ? 'border-danger' : 'border-line hover:border-edge'} ${className || 'w-16'}`}
      />
      {error && <span id={errorId} role="alert" className="absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2 whitespace-nowrap rounded-md border border-danger bg-card px-2 py-0.5 text-xs text-danger">{error}</span>}
    </span>
  );
}
export function Stepper({ value, step, onChange, label, max = 1e6, whole }: { value: number; step: number; onChange: (n: number) => void; label: string; max?: number; whole?: boolean }) {
  const tidy = (n: number) => Math.round(Math.max(0, Math.min(max, n)) * 100) / 100;
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <IconButton label={`Less ${label}`} icon={Minus} disabled={value <= 0} onClick={() => onChange(tidy(value - step))} className="border border-line" />
      <NumberInput label={label} value={value} max={max} whole={whole} onCommit={onChange} />
      <IconButton label={`More ${label}`} icon={Plus} disabled={value >= max} onClick={() => onChange(tidy(value + step))} className="border border-line" />
    </span>
  );
}

export function QuickAdd({ placeholder, label, onAdd }: { placeholder: string; label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return setError(true);
    onAdd(text.trim());
    setText('');
  };
  return (
    <form onSubmit={submit} className="mt-2" noValidate>
      <div className="flex gap-2">
        <input value={text} maxLength={200} aria-label={label} aria-invalid={error} placeholder={placeholder} onChange={(e) => { setText(e.target.value); setError(false); }} onBlur={() => setError(false)} className={inputClass} />
        <Button type="submit" icon={Plus} aria-label={label} className="shrink-0">Add</Button>
      </div>
      {error && <p role="alert" className="mt-1 text-sm text-danger">Write something first.</p>}
    </form>
  );
}

export interface MenuItem { label: string; icon: LucideIcon; run: () => void; disabled?: boolean; danger?: boolean }
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const buttons = () => [...root.current!.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)')];
    buttons()[0]?.focus();
    const close = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      const list = buttons();
      const at = list.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape' || e.key === 'Tab') {
        if (e.key === 'Escape') root.current?.querySelector('button')?.focus();
        setOpen(false);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div ref={root} className="relative shrink-0">
      <IconButton label={label} icon={MoreHorizontal} aria-haspopup="menu" aria-expanded={open} onClick={(e) => {
        setUp(e.currentTarget.getBoundingClientRect().bottom + items.length * 42 + 90 > window.innerHeight);
        setOpen(!open);
      }} />
      {open && (
        <div role="menu" aria-label={label} className={`absolute right-0 z-30 w-52 animate-rise rounded-xl border border-line bg-raised p-1 shadow-2xl shadow-black/60 ${up ? 'bottom-full' : 'top-full'}`}>
          {items.map(({ label: text, icon: Icon, run, disabled, danger }) => (
            <button key={text} type="button" role="menuitem" disabled={disabled} onClick={() => { setOpen(false); run(); }} className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-line disabled:opacity-40 ${danger ? 'text-danger' : ''}`}>
              <Icon size={16} aria-hidden />{text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-xl border border-dashed border-line px-4 py-5 text-soft">{children}</p>
);

export function ExampleNote({ children, onHide }: { children: ReactNode; onHide: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-warn/40 px-4 py-2 text-sm">
      <p><span className="font-semibold text-warn">Example numbers.</span> {children}</p>
      <Button variant="text" onClick={onHide}>Got it, hide this</Button>
    </div>
  );
}
