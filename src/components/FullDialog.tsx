import { useEffect, useRef, type ReactNode } from 'react';
/** A dialog that isn't one of the standard forms. `full` covers the screen. */
export function FullDialog({ label, onClose, full, children }: { label: string; onClose: () => void; full?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    el.showModal();
    return () => { el.close(); before?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={full ? 'm-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black text-ink' : 'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-line bg-card p-5 text-ink sm:p-6'}>
      {children}
    </dialog>
  );
}
