import { useEffect, useState, type ComponentType } from 'react';
import { CalendarCheck, CalendarDays, CalendarRange, ChartColumn, Flame, Globe, House, Mail, Menu as MenuIcon, Settings as Cog, Target, Type, Wallet, type LucideIcon } from 'lucide-react';
import { useData, useStore, useTasks } from './store';
import { TABS, go, useRoute, type Tab } from './ui-store';
import { contrast } from './lib/format';
import { Gate } from './components/Gate';
import { Sky } from './components/Sky';
import { SyncBadge } from './components/SyncBadge';
import { useSync } from './sync';
import { useToday } from './lib/date';
import { DialogHost } from './components/dialogs';
import { Button } from './components/ui';
import { Home } from './tabs/Home';
import { TONE_INFO } from './data/themes';
import { Today } from './tabs/Today';
import { Week } from './tabs/Week';
import { Habits } from './tabs/Habits';
import { Trends } from './tabs/Trends';
import { Vision } from './tabs/Vision';
import { Words } from './tabs/Words';
import { Letter } from './tabs/Letter';
import { Places } from './tabs/Places';
import { Money } from './tabs/Money';
import { Year } from './tabs/Year';
import { Settings } from './tabs/Settings';

const INFO: Record<Tab, { label: string; icon: LucideIcon; view: ComponentType }> = {
  home: { label: 'Home', icon: House, view: Home },
  today: { label: 'Today', icon: CalendarCheck, view: Today },
  week: { label: 'Week', icon: CalendarRange, view: Week },
  habits: { label: 'Habits', icon: Flame, view: Habits },
  trends: { label: 'Trends', icon: ChartColumn, view: Trends },
  vision: { label: 'Vision', icon: Target, view: Vision },
  words: { label: 'Words', icon: Type, view: Words },
  letter: { label: 'Letter', icon: Mail, view: Letter },
  places: { label: 'Places', icon: Globe, view: Places },
  money: { label: 'Money', icon: Wallet, view: Money },
  year: { label: 'Year', icon: CalendarDays, view: Year },
  settings: { label: 'Settings', icon: Cog, view: Settings },
};
const MOBILE: Tab[] = ['home', 'today', 'vision', 'money'];
const REST = TABS.filter((t) => !MOBILE.includes(t));

export function App() {
  const { tab, arg } = useRoute();
  const { year, accent, sky } = useData((d) => d.settings);
  const tone = TONE_INFO[useData((d) => d.look.tone ?? 'moss')];
  const saveFailed = useStore((s) => s.saveFailed);
  const rescued = useStore((s) => s.rescued);
  const [more, setMore] = useState(false);
  const View = INFO[tab].view;
  const phase = useSync((s) => s.phase);
  const gated = phase === 'signedOut' || phase === 'choose';
  const today = useToday();
  const day = useData((d) => d.days[today]);
  const targets = useData((d) => d.settings.targets);
  // How much of today is done, from 0 to 1. The sky gets brighter with it.
  const tasks = useTasks(today);
  const marks = day ? [
    ...tasks.map((t) => Number(t.done)), Number(day.focus?.done ?? false),
    ...(['water', 'sleep', 'reading', 'steps'] as const).map((k) => Math.min(1, day.trackers[k] / Math.max(1, targets[k]))),
  ] : [0];
  const energy = marks.reduce((a, b) => a + b, 0) / marks.length;

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--accent', accent);
    root.setProperty('--on-accent', contrast(accent, '#0a0c0a') >= 4.5 ? '#0a0c0a' : '#ffffff');
    document.documentElement.dataset.sky = sky;
    for (const k of ['ground', 'card', 'raised', 'line'] as const) root.setProperty(`--color-${k}`, tone[k]);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tone.ground);
  }, [accent, sky, tone]);
  useEffect(() => {
    document.title = tab === 'home' ? `${year} is my year` : `${INFO[tab].label} · ${year} is my year`;
  }, [tab, year]);
  useEffect(() => { window.scrollTo(0, 0); setMore(false); }, [tab, arg]);
  useEffect(() => {
    if (!more) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMore(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [more]);

  if (gated) return <><Sky shift={0} energy={0.6} /><Gate year={year} /></>;
  return (
    <>
    <Sky shift={TABS.indexOf(tab) * 0.35} energy={energy} />
    <div className="overflow-x-clip lg:grid lg:grid-cols-[228px_minmax(0,1fr)]">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-ground/60 px-3 py-6 lg:flex">
        <p className="mb-8 px-3 font-display leading-none">
          <span className="block glow-text text-5xl font-extrabold tracking-tight text-accent">{year}</span>
          <span className="mt-1.5 block text-xl font-semibold">is my year</span>
        </p>
        <nav aria-label="Main" className="grid gap-0.5">
          {TABS.map((t) => {
            const { label, icon: Icon } = INFO[t];
            const on = t === tab;
            return (
              <a key={t} href={`#/${t}`} aria-current={on ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors ${on ? 'bg-raised text-ink' : 'text-soft hover:bg-card hover:text-ink'}`}>
                <Icon size={19} aria-hidden className={on ? 'text-accent' : ''} />{label}
              </a>
            );
          })}
        </nav>
        <div className="mt-auto pt-4"><SyncBadge /></div>
      </aside>

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-32 pt-3 outline-none sm:px-6 lg:px-10 lg:pb-16 lg:pt-10">
        {saveFailed && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger px-4 py-3 text-sm">
            <p>Your last change could not be saved in this browser. Export a backup now so nothing is lost.</p>
            <Button onClick={() => go('settings')}>Open Settings</Button>
          </div>
        )}
        {rescued && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn px-4 py-3 text-sm">
            <p>The saved planner could not be read, so it opened empty. The old copy is kept, and you can download it in Settings.</p>
            <Button onClick={() => useStore.setState({ rescued: false })}>Hide</Button>
          </div>
        )}
        <div className="mb-3 flex justify-end lg:hidden"><SyncBadge compact /></div>
        <div key={tab} className="tab-in"><View /></div>
      </main>

      {more && <button type="button" aria-label="Close menu" onClick={() => setMore(false)} className="fixed inset-0 z-30 bg-black/60 lg:hidden" />}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] lg:hidden">
        {more && (
          <div id="more-tabs" className="grid animate-rise grid-cols-3 gap-2 border-b border-line p-3">
            {REST.map((t) => {
              const { label, icon: Icon } = INFO[t];
              return (
                <a key={t} href={`#/${t}`} onClick={() => setMore(false)} aria-current={t === tab ? 'page' : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border border-line bg-card text-sm ${t === tab ? 'text-accent' : ''}`}>
                  <Icon size={20} aria-hidden />{label}
                </a>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-5">
          {MOBILE.map((t) => {
            const { label, icon: Icon } = INFO[t];
            return (
              <a key={t} href={`#/${t}`} aria-current={t === tab ? 'page' : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${t === tab ? 'text-accent' : 'text-soft'}`}>
                <Icon size={21} aria-hidden />{label}
              </a>
            );
          })}
          <button type="button" aria-expanded={more} aria-controls="more-tabs" onClick={() => setMore(!more)} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${more || REST.includes(tab) ? 'text-accent' : 'text-soft'}`}>
            <MenuIcon size={21} aria-hidden />{REST.includes(tab) ? INFO[tab].label : 'More'}
          </button>
        </div>
      </nav>
      <DialogHost />
    </div>
    </>
  );
}
