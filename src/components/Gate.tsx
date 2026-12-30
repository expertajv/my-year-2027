import { useState, type FormEvent } from 'react';
import { choose, signIn, signUp, stayLocal, useSync } from '../sync';
import { Button, inputClass } from './ui';

function Account() {
  const [joining, setJoining] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setNote('');
    if (joining && !name.trim()) return setError('Enter your name.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your email address.');
    if (!password) return setError('Enter your password.');
    if (joining && password.length < 8) return setError('Use a password of at least 8 characters.');
    setBusy(true);
    if (joining) {
      const result = await signUp(name.trim(), email.trim(), password);
      setError(result.error ?? '');
      if (result.confirm) { setNote('Check your email for a link to confirm your account, then sign in.'); setJoining(false); }
    } else setError((await signIn(email.trim(), password)) ?? '');
    setBusy(false);
  };
  const type = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setError(''); };
  const title = joining ? 'Create your account' : 'Sign in';
  return (
    <form onSubmit={submit} noValidate className="lit rounded-2xl p-5 sm:p-6">
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      <div className="grid gap-4">
        {joining && <div>
          <label htmlFor="your-name" className="mb-1 block text-sm font-medium">Your name</label>
          <input id="your-name" autoComplete="given-name" maxLength={40} value={name} onChange={type(setName)} className={inputClass} />
        </div>}
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={type(setEmail)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium">Password</label>
          <input id="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} value={password} onChange={type(setPassword)} aria-describedby={joining ? 'password-hint' : undefined} className={inputClass} />
          {joining && <p id="password-hint" className="mt-1 text-sm text-soft">At least 8 characters. Save it somewhere safe: there’s no reset link yet.</p>}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {note && <p role="status" className="mt-3 text-sm text-accent">{note}</p>}
      <Button type="submit" variant="primary" disabled={busy} className="mt-5 min-h-12 w-full text-base">{busy ? 'One moment…' : joining ? 'Create account' : 'Sign in'}</Button>
      <Button variant="text" className="mt-2 w-full" onClick={() => { setJoining(!joining); setError(''); setNote(''); }}>{joining ? 'I already have an account' : 'New here? Create an account'}</Button>
      <Button variant="text" className="w-full" onClick={stayLocal}>Use it on this device only</Button>
    </form>
  );
}
function Choose() {
  const message = useSync((s) => s.message);
  const [busy, setBusy] = useState(false);
  const pick = async (keep: 'cloud' | 'here') => { setBusy(true); await choose(keep); setBusy(false); };
  return (
    <section className="lit rounded-2xl p-5 sm:p-6">
      <h2 className="text-xl font-semibold">Which planner do you want to keep?</h2>
      <p className="mt-2 text-soft">You already have a synced planner, and this browser has its own. The other one is kept as a file you can download in Settings on this browser.</p>
      <div className="mt-5 grid gap-2">
        <Button variant="primary" disabled={busy} className="min-h-12" onClick={() => pick('cloud')}>Keep the synced planner</Button>
        <Button disabled={busy} className="min-h-12" onClick={() => pick('here')}>Keep the one in this browser</Button>
      </div>
      {message && <p role="alert" className="mt-3 text-sm text-danger">{message}</p>}
    </section>
  );
}
export function Gate({ year }: { year: number }) {
  const phase = useSync((s) => s.phase);
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-8 px-4 py-10">
      <h1 className="font-display leading-none">
        <span className="glow-text block text-8xl font-extrabold tracking-tight text-accent sm:text-9xl">{year}</span>
        <span className="mt-2 block text-3xl font-semibold">is my year</span>
      </h1>
      {phase === 'choose' ? <Choose /> : <Account />}
    </main>
  );
}
