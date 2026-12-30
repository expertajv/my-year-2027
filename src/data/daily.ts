import { dailyIndex } from '../lib/date';
import type { AppData } from '../model';

/** One a day, in order, so none repeats until all have been seen. */
export const GREETINGS = [
  'Make today easy to be proud of.', 'Nobody is watching yet. Good time to start.', 'You don’t have to feel ready.',
  'Do the hard one first and coast.', 'Today counts, even if it’s ordinary.', 'Start before you check your phone.',
  'Be the person who did it anyway.', 'One honest hour beats a busy day.', 'Your future self is taking notes.',
  'Keep the promise you made last night.', 'Go slow enough to do it properly.', 'The boring part is the part that works.',
  'Finish something small before noon.', 'Leave today better than you found it.', 'You’ve done harder things than this.',
  'Less planning. More doing.', 'Say no to one thing today.', 'Show up first. Get good later.',
  'Make it simple, then make it happen.', 'A calm day is also a good day.', 'Ship it before it’s perfect.',
  'Take the stairs, in every sense.', 'What would make tonight feel good?', 'Start with five minutes.',
  'The streak begins with today.', 'Guard your morning.', 'Do it badly, then do it again.',
  'Pay attention. That’s the whole trick.', 'Eat well, move, make something.', 'Your pace is fine. Keep walking.',
  'Pick one thing and mean it.', 'Today is a good day to call home.', 'Nothing changes if today doesn’t.',
  'Be kind, be quick, be done by ten.', 'Trust the plan you made with a clear head.', 'Sweat a little. Think a little. Laugh a lot.',
  'Close the extra tabs.', 'Make the first move.', 'Earn your evening.',
  'You only need to win today.', 'Put your best hour on your best idea.', 'Spend less than you make, and worry less too.',
  'Be curious about someone today.', 'Small and finished beats big and half done.', 'Leave room for a surprise.',
  'Do it for the you of December.', 'Look up more than you look down.', 'Begin. The rest gets easier.',
  'The best time is still now.', 'Give the day a good first line.', 'Good work is quiet for a long time.',
  'Rest is on the list too.', 'Make one person’s day lighter.', 'Turn up the music and get going.',
  'Today, choose the longer view.', 'Do what you said you’d do.', 'You’re closer than it feels.',
  'Tidy desk, clear head, go.', 'Let today be simple.', 'Write it down, then do it.', 'Keep going. It’s working.',
];

const IDEAS = [
  'Write down ten ideas. Keep the best one.', 'Train today, even if it’s only twenty minutes.', 'Write down everything you spend today.',
  'Practise something you’re learning in front of a real person.', 'Keep your phone out of reach for one full hour.', 'Call someone in the family just to talk.',
  'Drink all eight glasses of water.', 'Share the thing you’ve been holding back.', 'Cancel one subscription you don’t use.',
  'Read ten pages before you open an app.', 'Be in bed with the lights off by eleven.', 'Study one piece of work you admire and work out why it’s good.',
  'Take a walk without headphones.', 'Reply to every message you’ve left waiting.', 'Put a little money in one jar.',
  'Practise one skill for fifteen quiet minutes.', 'Finish the task you’ve moved three times.', 'Cook or eat one proper meal, sitting down.',
  'Tell one person exactly what you admire about them.', 'Make something in the first hour of the day.', 'Clear your desk completely.',
  'Stretch for ten minutes before bed.', 'Spend nothing you didn’t plan to.', 'Learn one name and use it well.',
  'Do one thing slowly and properly.', 'Get outside before nine.', 'Write three lines in the journal tonight.',
  'Ask one person a better question than “how are you”.', 'Batch two days of work into one good session.', 'Put one important paper where it belongs.',
];

export const greetingFor = (iso: string) => GREETINGS[dailyIndex(iso, GREETINGS.length)]!;

/** Alternates between the next step of one of your own goals and a small idea. `skip` moves along. */
export function focusFor(iso: string, goals: AppData['goals'], skip = 0): string {
  const day = dailyIndex(iso, 1e9) + skip;
  const steps = goals.filter((g) => g.progress < 100 && g.nextStep.trim());
  if (steps.length && day % 2 === 0) return steps[(day / 2) % steps.length]!.nextStep;
  return IDEAS[Math.floor(day / 2) % IDEAS.length]!;
}
