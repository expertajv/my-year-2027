import { useEffect, useState } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date, never UTC: at 2am in India the UTC date is still yesterday. */
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s: string) => {
  const [y = 1970, m = 1, d = 1] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
export const weekStart = (iso: string) => addDays(iso, -((fromISO(iso).getDay() + 6) % 7));
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

export const monthOf = (iso: string) => iso.slice(0, 7);
export const monthKey = (year: number, index: number) => `${year}-${pad(index + 1)}`;
export const addMonths = (key: string, n: number) => {
  const d = fromISO(`${key}-01`);
  d.setMonth(d.getMonth() + n);
  return monthOf(toISO(d));
};
export const yearMonths = (year: number) => Array.from({ length: 12 }, (_, i) => monthKey(year, i));

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-IN', o);
  return (iso: string) => f.format(fromISO(iso.length === 7 ? `${iso}-01` : iso));
};
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const mediumDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const shortDate = fmt({ day: 'numeric', month: 'short' });
export const weekdayShort = fmt({ weekday: 'short' });
export const monthName = fmt({ month: 'long' });
export const monthYear = fmt({ month: 'long', year: 'numeric' });

export const clock = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`;
};
export const greeting = (hour: number) =>
  hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : 'Good evening';

/** Current time, refreshed every `ms` and whenever the tab is shown again. */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ms]);
  return now;
}
export const useToday = () => toISO(useNow(15_000));

/** Same day in, same number out. Used to pick the daily word and letter line. */
export const dailyIndex = (iso: string, length: number, salt = 0) => {
  if (length <= 0) return 0;
  const n = daysBetween('2020-01-01', iso) + salt;
  return ((n % length) + length) % length;
};
