import { memo } from 'react';
import { daysBetween } from '../lib/date';

/** Every day of the year as one dot. Lived days are filled, today is ringed. */
export const YearDots = memo(function YearDots({ year, today }: { year: number; today: string }) {
  const total = daysBetween(`${year}-01-01`, `${year + 1}-01-01`);
  const at = daysBetween(`${year}-01-01`, today);
  const COLS = 28, GAP = 10;
  const rows = Math.ceil(total / COLS);
  const passed = Math.max(0, Math.min(total, at));
  const path = (from: number, to: number) => {
    let d = '';
    for (let i = from; i < to; i++) d += `M${(i % COLS) * GAP + 5} ${Math.floor(i / COLS) * GAP + 5}h0`;
    return d;
  };
  const inYear = at >= 0 && at < total;
  return (
    <svg viewBox={`0 0 ${COLS * GAP} ${rows * GAP}`} className="block w-full" role="img" aria-label={`${passed} of ${total} days of ${year} have passed`}>
      <path d={path(passed, total)} stroke="#39423c" strokeWidth="5" strokeLinecap="round" />
      <path d={path(0, passed)} className="dots-lit" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
      {inYear && <circle cx={(at % COLS) * GAP + 5} cy={Math.floor(at / COLS) * GAP + 5} r="3.6" fill="var(--color-card)" stroke="var(--accent)" strokeWidth="2" />}
      {inYear && <circle cx={(at % COLS) * GAP + 5} cy={Math.floor(at / COLS) * GAP + 5} r="3.6" fill="none" stroke="var(--accent)" className="pin-pulse" />}
    </svg>
  );
});
