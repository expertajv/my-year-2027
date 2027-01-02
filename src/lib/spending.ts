import type { AppData, ExpenseItem, SpendMonthData } from '../model';
import { monthOf } from './date';

const key = (s: string) => s.trim().toLowerCase();
export interface ShownCategory { id: string; name: string; /** Everything, typed in and logged. */ amount: number; /** The part that came from dated expenses. */ logged: number }

/** What was typed in by hand. A fresh month starts from the last one's budget and category names, at zero. */
export function typedSpending(all: AppData['money']['spending'], month: string): SpendMonthData {
  if (all[month]) return all[month];
  const earlier = Object.keys(all).filter((m) => m < month).sort().at(-1);
  return earlier ? { budget: all[earlier]!.budget, categories: all[earlier]!.categories.map((c) => ({ ...c, amount: 0 })) } : { budget: 0, categories: [] };
}
export const sum = (list: { amount: number }[]) => Math.round(list.reduce((n, x) => n + x.amount, 0) * 100) / 100;
export const expensesIn = (d: Pick<AppData, 'expenses'>, month: string) => d.expenses.filter((e) => monthOf(e.date) === month);

/** A month's budget and categories, with dated expenses added to the category of the same name. */
export function spendingIn(d: Pick<AppData, 'money' | 'expenses'>, month: string): { budget: number; categories: ShownCategory[] } {
  const typed = typedSpending(d.money.spending, month);
  const categories: ShownCategory[] = typed.categories.map((c) => ({ ...c, logged: 0 }));
  for (const e of expensesIn(d, month)) {
    let c = categories.find((x) => key(x.name) === key(e.category));
    if (!c) categories.push((c = { id: `logged:${key(e.category)}`, name: e.category, amount: 0, logged: 0 }));
    c.amount = Math.round((c.amount + e.amount) * 100) / 100;
    c.logged = Math.round((c.logged + e.amount) * 100) / 100;
  }
  return { budget: typed.budget, categories };
}
export const inCategory = (e: ExpenseItem, name: string) => key(e.category) === key(name);
