import { useEffect, useState } from 'react';
import { create } from 'zustand';

export type Values = Record<string, string>;
export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'money' | 'date' | 'time' | 'select' | 'country' | 'days';
  value?: string | number | null;
  options?: { value: string; label: string }[];
  /** Offered while typing in a text field. */
  suggest?: string[];
  required?: boolean;
  min?: number;
  max?: number;
  whole?: boolean;
  maxLength?: number;
  hint?: string;
  placeholder?: string;
  half?: boolean;
}
export interface FormRequest {
  title: string;
  fields: Field[];
  submit?: string;
  /** Extra checks. Return messages by field name. */
  validate?: (v: Values) => Record<string, string>;
  onSave: (v: Values) => void;
  onDelete?: () => void;
}
interface ConfirmRequest { title: string; body: string; action: string; danger?: boolean; resolve: (ok: boolean) => void }
interface Toast { id: number; text: string }

interface UI { form: FormRequest | null; confirm: ConfirmRequest | null; toast: Toast | null }
export const useUI = create<UI>(() => ({ form: null, confirm: null, toast: null }));

export const openForm = (form: FormRequest) => useUI.setState({ form });
export const askConfirm = (r: Omit<ConfirmRequest, 'resolve'>) =>
  new Promise<boolean>((resolve) => useUI.setState({ confirm: { ...r, resolve } }));
export const confirmDelete = async (what: string, run: () => void, note = '') => {
  if (await askConfirm({ title: `Delete “${what}”?`, body: `${note}This can’t be undone.`, action: 'Delete', danger: true })) {
    run();
    toast('Deleted');
  }
};
let timer: ReturnType<typeof setTimeout>;
export const toast = (text: string) => {
  clearTimeout(timer);
  useUI.setState({ toast: { id: Date.now(), text } });
  timer = setTimeout(() => useUI.setState({ toast: null }), 3000);
};

export const TABS = ['home', 'today', 'week', 'habits', 'trends', 'vision', 'words', 'letter', 'places', 'money', 'year', 'settings'] as const;
export type Tab = (typeof TABS)[number];
// "#/today/2027-03-04" opens Today on that date.
const readHash = (): { tab: Tab; arg: string | null } => {
  const [tab, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { tab: TABS.find((t) => t === tab) ?? 'home', arg: arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : null };
};
export const go = (tab: Tab, arg?: string) => { location.hash = `/${tab}${arg ? `/${arg}` : ''}`; };
export function useRoute() {
  const [route, setRoute] = useState(readHash);
  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
