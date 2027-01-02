// The one data model for the whole app. Types are derived from these schemas,
// and the same schemas check imported files and whatever is in localStorage.
import { z } from 'zod';

export const CATEGORIES = ['Work', 'Health', 'Dreams', 'Home', 'Growth', 'Travel', 'Relationships'] as const;
export const PRIORITIES = ['high', 'medium', 'low'] as const;
export const MOODS = ['rough', 'low', 'okay', 'good', 'great'] as const;
export const TRIP_STATUSES = ['dreaming', 'planning', 'booked', 'done'] as const;
export const EVENT_TYPES = ['birthday', 'renewal', 'trip', 'other'] as const;
export const HOUR_KEYS = ['work', 'health', 'focus', 'life'] as const;
export const SPLIT_KEYS = ['index', 'stocks', 'retirement', 'gold'] as const;
export const TRACKER_KEYS = ['water', 'sleep', 'training', 'reading', 'steps'] as const;
export const SKY_MODES = ['full', 'calm', 'off'] as const;
export const SCENES = ['aurora', 'ocean', 'sunset', 'galaxy', 'embers', 'rain'] as const;
export const TONES = ['moss', 'black', 'slate', 'cocoa', 'wine'] as const;
export const MAX_TOP_WORDS = 6;
export const MAX_WEEK_GOALS = 5;
export const MAX_MONTH_FOCUS = 3;

const isRealDate = (s: string) => {
  const [y = 0, m = 0, d = 0] = s.split('-').map(Number);
  const t = new Date(y, m - 1, d);
  return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d;
};
const id = z.string().min(1).max(80);
const text = z.string().max(400);
const longText = z.string().max(50_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate, 'not a real date');
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const money = z.number().min(0).max(1e12);
const count = z.number().min(0).max(1e6);
const percent = z.number().min(0).max(100);

const Task = z.object({ id, title: text, priority: z.enum(PRIORITIES), done: z.boolean() });
const ScheduleItem = z.object({ id, time, title: text, done: z.boolean() });
const Trackers = z.object({ water: count, sleep: count, training: count, reading: count, steps: count });
const Day = z.object({
  schedule: z.array(ScheduleItem),
  tasks: z.array(Task),
  trackers: Trackers,
  mood: z.enum(MOODS).nullable(),
  journal: text,
  /** The one thing for the day. Null means the planner's own suggestion is showing. */
  focus: z.object({ text, done: z.boolean() }).nullable().default(null),
});
const WeekGoal = z.object({ id, title: text, target: z.number().int().min(1).max(14), done: z.number().int().min(0).max(14) });
const Week = z.object({
  hours: z.object({ work: count, health: count, focus: count, life: count }),
  goals: z.array(WeekGoal).max(MAX_WEEK_GOALS),
  nextWeek: longText,
});
const Goal = z.object({ id, category: z.enum(CATEGORIES), title: text, nextStep: text, progress: percent, targetDate: isoDate.nullable() });
const CheckItem = z.object({ id, title: text, done: z.boolean() });
const Word = z.object({ id, text: z.string().min(1).max(24), size: z.number().int().min(1).max(5), top: z.boolean() });
const Letter = z.object({ body: longText, sealedOn: isoDate.nullable(), opensOn: isoDate.nullable() });
const Trip = z.object({ id, country: text, city: text, month: monthKey.nullable(), status: z.enum(TRIP_STATUSES), budget: money, notes: z.string().max(2000) });
const Jar = z.object({ id, name: text, saved: money, target: money });
const SpendMonth = z.object({ budget: money, categories: z.array(z.object({ id, name: text, amount: money })) });
const YearEvent = z.object({ id, date: isoDate, title: text, type: z.enum(EVENT_TYPES) });
const Targets = z.object({ water: count, sleep: count, training: z.number().min(0).max(7), reading: count, steps: count });

/** Where a habit's ticks come from: by hand, or from something already logged. */
export const HABIT_SOURCES = ['tick', 'training', 'water', 'sleep', 'reading', 'steps', 'journal'] as const;
const Habit = z.object({ id, title: text, source: z.enum(HABIT_SOURCES), perWeek: z.number().int().min(1).max(7) });
/** Monday is 0. `until` is the last day it appears, or null while it is running. */
const Repeat = z.object({ id, title: text, priority: z.enum(PRIORITIES), days: z.array(z.number().int().min(0).max(6)), from: isoDate, until: isoDate.nullable() });
const Review = z.object({ done: z.boolean(), well: longText, hard: longText });
export const TILE_SIZES = ['small', 'wide', 'tall', 'large'] as const;
export const MAX_BOARD = 60;
/** `picture` is "mine:<key>" for the person's own, "library:<name>" for a built-in one, or empty for words. */
const BoardItem = z.object({ id, picture: z.string().max(80).regex(/^(|mine:[a-z0-9]+|library:[a-z0-9-]+)$/), words: text, category: z.enum(CATEGORIES), size: z.enum(TILE_SIZES), goalId: id.nullable() });
/** One dated expense. Counted in the month's category of the same name. */
const Expense = z.object({ id, date: isoDate, category: z.string().min(1).max(60), amount: money, note: text });
/** Empty means the original look. A photo takes the place of the scene. */
const Look = z.object({ scene: z.enum(SCENES).optional(), tone: z.enum(TONES).optional(), photo: z.string().max(80).regex(/^(mine:[a-z0-9]+|library:[a-z0-9-]+)$/).optional(), dim: z.number().min(0.3).max(0.9).optional() });
/** The web app link of the script in the person's own Google Sheet. */
export const SHEET_SCRIPT = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;
// Empty when not connected, so a device that never knew can't disconnect the others.
const Sheet = z.object({ url: z.string().max(400).regex(SHEET_SCRIPT).optional(), open: z.string().max(400).regex(/^https:\/\/docs\.google\.com\//).optional(), journal: z.boolean().optional() });
/** Objects rather than lists, so ticks from two devices combine. */
const marks = z.record(isoDate, z.record(id, z.literal(true)));

export const AppDataSchema = z.object({
  version: z.literal(1),
  settings: z.object({
    name: z.string().min(1).max(40),
    year: z.number().int().min(2020).max(2100),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    targets: Targets,
    sky: z.enum(SKY_MODES).default('full'),
  }),
  days: z.record(isoDate, Day),
  later: z.array(Task),
  usualDay: z.object({
    schedule: z.array(z.object({ time, title: text })),
    tasks: z.array(z.object({ title: text, priority: z.enum(PRIORITIES) })),
  }),
  weeks: z.record(isoDate, Week),
  goals: z.array(Goal),
  tryLists: z.record(monthKey, z.array(CheckItem)),
  words: z.array(Word),
  letter: Letter,
  trips: z.array(Trip),
  money: z.object({
    jars: z.array(Jar),
    investing: z.object({
      monthlyTarget: money,
      split: z.object({ index: percent, stocks: percent, retirement: percent, gold: percent }),
      /** Month to the amount invested that month. No entry means not invested. */
      done: z.record(monthKey, money),
    }),
    spending: z.record(monthKey, SpendMonth),
    safetyNet: z.array(CheckItem),
  }),
  monthFocus: z.record(monthKey, z.array(CheckItem).max(MAX_MONTH_FOCUS)),
  events: z.array(YearEvent),
  // Added later. New sections go in their own top-level key with a default, so
  // planners saved before them still load and older open copies leave them be.
  habits: z.array(Habit).default([]),
  habitLog: marks.default({}),
  repeats: z.array(Repeat).default([]),
  /** Repeating tasks already placed on a day, so a deleted one stays deleted. */
  repeatMade: marks.default({}),
  reviews: z.record(isoDate, Review).default({}),
  board: z.array(BoardItem).default([]),
  sheet: Sheet.default({}),
  look: Look.default({}),
  expenses: z.array(Expense).default([]),
  /** Which "these are example numbers" notes have been dismissed. */
  hiddenNotes: z.object({ week: z.boolean(), money: z.boolean() }),
});

export type AppData = z.infer<typeof AppDataSchema>;
export type DayData = z.infer<typeof Day>;
export type WeekData = z.infer<typeof Week>;
export type TaskItem = z.infer<typeof Task>;
export type ScheduleEntry = z.infer<typeof ScheduleItem>;
export type GoalItem = z.infer<typeof Goal>;
export type WordItem = z.infer<typeof Word>;
export type TripItem = z.infer<typeof Trip>;
export type JarItem = z.infer<typeof Jar>;
export type EventItem = z.infer<typeof YearEvent>;
export type SpendMonthData = z.infer<typeof SpendMonth>;
export type BoardTile = z.infer<typeof BoardItem>;
export type Category = (typeof CATEGORIES)[number];
export type HabitItem = z.infer<typeof Habit>;
export type HabitSource = (typeof HABIT_SOURCES)[number];
export type RepeatItem = z.infer<typeof Repeat>;
export type ExpenseItem = z.infer<typeof Expense>;
export type Scene = (typeof SCENES)[number];
export type Tone = (typeof TONES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type TripStatus = (typeof TRIP_STATUSES)[number];
export type TrackerKey = (typeof TRACKER_KEYS)[number];
export type HourKey = (typeof HOUR_KEYS)[number];
export type SplitKey = (typeof SPLIT_KEYS)[number];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const emptyDay = (): DayData => ({
  schedule: [], tasks: [], trackers: { water: 0, sleep: 0, training: 0, reading: 0, steps: 0 }, mood: null, journal: '', focus: null,
});
export const emptyWeek = (): WeekData => ({ hours: { work: 0, health: 0, focus: 0, life: 0 }, goals: [], nextWeek: '' });
