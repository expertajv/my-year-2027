import type { Category } from '../model';

/** Built-in photos, all public domain. Where each came from is in src/assets/board/CREDITS.md. */
const files = import.meta.glob<string>('../assets/board/*.webp', { query: '?url', import: 'default', eager: true });
const url = (name: string) => files[`../assets/board/${name}.webp`];

interface Photo { name: string; alt: string; category: Category; match?: RegExp }
const ALL: Photo[] = [
  { name: 'desk', alt: 'A tidy desk with a laptop', category: 'Work', match: /work|job|business|client|office|launch/i },
  { name: 'camera', alt: 'A camera', category: 'Work', match: /reel|video|film|photo|content|instagram|youtube|channel|creat/i },
  { name: 'microphone', alt: 'A studio microphone', category: 'Work', match: /podcast|sing|voice|music|speak/i },
  { name: 'money', alt: 'A jar of savings', category: 'Home', match: /money|spend|budget|sav|invest|debt|₹/i },
  { name: 'gym', alt: 'Weights on a dark gym floor', category: 'Health', match: /train|run|gym|strong|muscle|lift|workout/i },
  { name: 'food', alt: 'A bowl of fresh food', category: 'Health', match: /eat|food|cook|diet|weight/i },
  { name: 'yoga', alt: 'Someone doing yoga at sunset', category: 'Health', match: /yoga|calm|medita|stretch/i },
  { name: 'cards', alt: 'Playing cards falling through the air', category: 'Dreams', match: /magic|card|mental|trick|mind/i },
  { name: 'stage', alt: 'A concert crowd in red stage light', category: 'Dreams', match: /perform|stage|show|concert/i },
  { name: 'stars', alt: 'Star trails over dark trees', category: 'Dreams' },
  { name: 'mountain', alt: 'A still lake below a snowy mountain', category: 'Dreams', match: /mountain|trek|hik|himalay/i },
  { name: 'car', alt: 'An orange sports car', category: 'Dreams', match: /\bcar\b|drive/i },
  { name: 'house', alt: 'A modern house with a pool', category: 'Home', match: /house|flat|apartment/i },
  { name: 'livingroom', alt: 'A cosy corner with books and cushions', category: 'Home' },
  { name: 'garden', alt: 'Plants on a windowsill', category: 'Home', match: /garden|plant/i },
  { name: 'books', alt: 'An open book by the water', category: 'Growth', match: /read|write|book|learn|study|course/i },
  { name: 'forest', alt: 'Sunlight through a forest', category: 'Growth' },
  { name: 'plane', alt: 'The view from an aeroplane window', category: 'Travel', match: /trip|abroad|travel|fly|out of/i },
  { name: 'beach', alt: 'Palm trees on a bright beach', category: 'Travel', match: /beach|goa|bali|thailand|maldives/i },
  { name: 'tokyo', alt: 'A Tokyo street in neon light', category: 'Travel', match: /tokyo|japan/i },
  { name: 'city', alt: 'City lights at night', category: 'Travel', match: /city|dubai|new york/i },
  { name: 'road', alt: 'An empty road through a red desert', category: 'Travel', match: /road/i },
  { name: 'family', alt: 'People walking by the sea at sunset', category: 'Relationships', match: /family|parent|kids|home/i },
  { name: 'friends', alt: 'A campfire at night', category: 'Relationships', match: /friend/i },
  { name: 'dinner', alt: 'A table set for dinner', category: 'Relationships', match: /dinner|date|meal/i },
];
export const LIBRARY = ALL.filter((p) => url(p.name)).map((p) => ({ ...p, url: url(p.name)! }));
export const libraryPhoto = (name: string) => LIBRARY.find((p) => p.name === name);

/** The best fit for a goal: by its words, then its category, avoiding ones already used. */
export function photoFor(title: string, category: Category, used: Set<string>) {
  const free = LIBRARY.filter((p) => !used.has(p.name));
  return free.find((p) => p.category === category && p.match?.test(title)) ?? free.find((p) => p.match?.test(title)) ?? free.find((p) => p.category === category) ?? free[0];
}
