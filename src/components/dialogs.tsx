import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { useUI, toast, type Field, type FormRequest, type Values } from '../ui-store';
import { parseNumber, num, rupees } from '../lib/format';
import { COUNTRY_NAMES, findCountry } from '../data/cities';
import { DAY_NAMES } from '../lib/repeats';
import { Button, inputClass } from './ui';

function Dialog({ labelledBy, onClose, children }: { labelledBy: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    el.showModal();
    return () => { el.close(); before?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={labelledBy} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink sm:p-6">
      {children}
    </dialog>
  );
}

function check(f: Field, raw: string): string {
  const v = raw.trim();
  if (!v && f.required && f.type === 'days') return 'Pick at least one day.';
  if (!v) return f.required ? `Fill in ${f.label.toLowerCase()}.` : '';
  if (f.type === 'number' || f.type === 'money') {
    const n = parseNumber(v);
    if (n === null) return 'Use digits only, like 25000 or 25,000.';
    if (f.whole && !Number.isInteger(n)) return 'Use a whole number.';
    const min = f.min ?? 0;
    const max = f.max ?? 1e12;
    if (n < min) return `Use ${num(min)} or more.`;
    if (n > max) return `Use ${num(max)} or less.`;
  }
  if (f.type === 'country' && !findCountry(v)) return 'Pick a country from the list.';
  return '';
}

function FormDialog({ form }: { form: FormRequest }) {
  const uid = useId();
  const [values, setValues] = useState<Values>(() => Object.fromEntries(form.fields.map((f) => [f.name, String(f.value ?? '')])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const close = () => useUI.setState({ form: null });

  const setValue = (name: string, v: string) => {
    setValues((old) => ({ ...old, [name]: v }));
    setErrors((old) => ({ ...old, [name]: '' }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    for (const f of form.fields) {
      const problem = check(f, values[f.name]!);
      if (problem) found[f.name] = problem;
    }
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]));
    const all = { ...(form.validate?.(clean) ?? {}), ...found };
    setErrors(all);
    const first = form.fields.find((f) => all[f.name]);
    if (first) return document.getElementById(`${uid}-${first.name}`)?.focus();
    form.onSave(clean);
    close();
    toast('Saved');
  };

  return (
    <Dialog labelledBy={`${uid}:heading`} onClose={close}>
      <form onSubmit={submit} noValidate>
        <h2 id={`${uid}:heading`} className="mb-4 text-xl font-semibold">{form.title}</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          {form.fields.map((f) => {
            const id = `${uid}-${f.name}`;
            const money = f.type === 'money' ? parseNumber(values[f.name]!) : null;
            const hint = money !== null ? rupees(money) : f.hint;
            const props = {
              id, value: values[f.name], placeholder: f.placeholder, required: f.required,
              'aria-invalid': !!errors[f.name], 'aria-describedby': errors[f.name] || hint ? `${id}-note` : undefined,
              className: `${inputClass} ${errors[f.name] ? 'border-danger' : ''}`,
              onChange: (e: { target: { value: string } }) => {
                setValues({ ...values, [f.name]: e.target.value });
                setErrors({ ...errors, [f.name]: '' });
              },
            };
            if (f.type === 'days') {
              const on = values[f.name] ? values[f.name]!.split(',').map(Number) : [];
              const put = (list: number[]) => setValue(f.name, [...list].sort((a, b) => a - b).join(','));
              return (
                <fieldset key={f.name} className="col-span-2">
                  <legend className="mb-1 text-sm font-medium">{f.label}{!f.required && <span className="font-normal text-soft"> (optional)</span>}</legend>
                  <div className="grid grid-cols-7 gap-1">
                    {DAY_NAMES.map((d, i) => (
                      <button key={d} id={i === 0 ? id : undefined} type="button" aria-pressed={on.includes(i)} onClick={() => put(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}
                        className={`min-h-11 rounded-lg border text-sm transition active:scale-95 ${on.includes(i) ? 'border-accent bg-accent font-semibold text-on-accent' : 'border-edge/60 hover:border-accent'}`}>{d}</button>
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap">
                    <Button variant="text" onClick={() => put([0, 1, 2, 3, 4, 5, 6])}>Every day</Button>
                    <Button variant="text" onClick={() => put([0, 1, 2, 3, 4])}>Weekdays</Button>
                    {on.length > 0 && <Button variant="text" onClick={() => put([])}>Clear</Button>}
                  </div>
                  {errors[f.name] ? <p role="alert" className="text-sm text-danger">{errors[f.name]}</p> : f.hint && <p className="text-sm text-soft">{f.hint}</p>}
                </fieldset>
              );
            }
            return (
              <div key={f.name} className={f.half ? 'col-span-2 min-[420px]:col-span-1' : 'col-span-2'}>
                <label htmlFor={id} className="mb-1 block text-sm font-medium">
                  {f.label}{!f.required && f.type !== 'select' && <span className="font-normal text-soft"> (optional)</span>}
                </label>
                {f.type === 'textarea' ? <textarea {...props} rows={3} maxLength={f.maxLength ?? 2000} />
                  : f.type === 'select' ? <select {...props}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  : f.type === 'country' ? <><input {...props} list={`${id}-list`} autoComplete="off" /><datalist id={`${id}-list`}>{COUNTRY_NAMES.map((c) => <option key={c} value={c} />)}</datalist></>
                  : <><input {...props} list={f.suggest?.length ? `${id}-list` : undefined} maxLength={f.maxLength ?? 200} autoComplete="off"
                      type={f.type === 'date' || f.type === 'time' ? f.type : 'text'}
                      inputMode={f.type === 'number' || f.type === 'money' ? 'decimal' : undefined} />{f.suggest && <datalist id={`${id}-list`}>{f.suggest.map((s) => <option key={s} value={s} />)}</datalist>}</>}
                {errors[f.name] ? <p id={`${id}-note`} role="alert" className="mt-1 text-sm text-danger">{errors[f.name]}</p>
                  : hint && <p id={`${id}-note`} className="mt-1 text-sm text-soft">{hint}</p>}
              </div>
            );
          })}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          {form.onDelete && <Button icon={Trash2} className="mr-auto" onClick={() => { close(); form.onDelete!(); }}>Delete</Button>}
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary">{form.submit ?? 'Save'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function DialogHost() {
  const { form, confirm, toast: note } = useUI();
  const uid = useId();
  const answer = (ok: boolean) => { useUI.setState({ confirm: null }); confirm!.resolve(ok); };
  return (
    <>
      {form && <FormDialog key={form.title} form={form} />}
      {confirm && (
        <Dialog labelledBy={uid} onClose={() => answer(false)}>
          <h2 id={uid} className="text-xl font-semibold">{confirm.title}</h2>
          <p className="mt-2 text-soft">{confirm.body}</p>
          <div className="mt-6 flex justify-end gap-2">
            <Button autoFocus onClick={() => answer(false)}>Cancel</Button>
            <Button variant={confirm.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{confirm.action}</Button>
          </div>
        </Dialog>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
        {note && <p key={note.id} className="animate-rise rounded-xl border border-line bg-raised px-4 py-2.5 text-sm shadow-xl shadow-black/50">{note.text}</p>}
      </div>
    </>
  );
}
