import { Cloud, CloudAlert, CloudCheck, CloudOff, RefreshCw } from 'lucide-react';
import { useSync } from '../sync';
import { go } from '../ui-store';

const LOOK = {
  starting: [RefreshCw, 'Connecting'], syncing: [RefreshCw, 'Syncing'], synced: [CloudCheck, 'Synced'], waiting: [CloudOff, 'Offline'],
  error: [CloudAlert, 'Not synced'], local: [Cloud, 'This device only'], signedOut: [Cloud, 'Signed out'], choose: [Cloud, 'Choose a planner'],
} as const;
export function SyncBadge({ compact }: { compact?: boolean }) {
  const { phase, message } = useSync();
  const [Icon, label] = LOOK[phase];
  const bad = phase === 'error' || phase === 'waiting';
  return (
    <button type="button" onClick={() => go('settings')} title={message || label} aria-label={`Sync: ${label}`} className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm transition hover:text-ink ${bad ? 'text-warn' : 'text-soft'} ${compact ? 'border border-line bg-card/80' : ''}`}>
      <Icon size={17} aria-hidden className={phase === 'syncing' || phase === 'starting' ? 'animate-spin' : phase === 'synced' ? 'text-accent' : ''} />{label}
    </button>
  );
}
