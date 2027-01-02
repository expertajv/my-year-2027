/* ============================================================================
   STARTING DATA. What a brand new planner looks like: empty.

   Used the first time someone opens the planner, and by "Start over" in
   Settings. This file is public, so nothing personal belongs here. What people
   write is kept in their own account.
   ========================================================================== */
import { newId, type AppData } from '../model';

export const DEFAULT_NAME = 'there'; // "Good morning, there"

const check = (title: string) => ({ id: newId(), title, done: false });

export function createSeed(_today: string): AppData {
  return {
    version: 1,
    settings: {
      name: DEFAULT_NAME,
      year: 2027,
      accent: '#3be477',
      targets: { water: 8, sleep: 8, training: 5, reading: 20, steps: 8000 },
      sky: 'full',
    },
    days: {},
    later: [],
    usualDay: { schedule: [], tasks: [] },
    weeks: {},
    goals: [],
    tryLists: {},
    words: [],
    letter: { body: '', sealedOn: null, opensOn: null },
    trips: [],
    money: {
      jars: [],
      investing: { monthlyTarget: 0, split: { index: 25, stocks: 25, retirement: 25, gold: 25 }, done: {} },
      spending: {},
      safetyNet: [check('Emergency fund'), check('Health insurance'), check('Life insurance'), check('Nominees'), check('Papers in one place')],
    },
    monthFocus: {},
    events: [],
    habits: [],
    habitLog: {},
    repeats: [],
    repeatMade: {},
    reviews: {},
    board: [],
    sheet: {},
    look: {},
    expenses: [],
    hiddenNotes: { week: true, money: true },
  };
}
