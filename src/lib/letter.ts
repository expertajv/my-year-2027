import type { AppData } from '../model';

/** draft: being written. sealed: hidden. open: its date has arrived. */
export const letterState = (l: AppData['letter'], today: string): 'draft' | 'sealed' | 'open' =>
  !l.sealedOn || !l.opensOn ? 'draft' : today >= l.opensOn ? 'open' : 'sealed';

/** Sentences worth showing on their own. Greetings and sign-offs are skipped. */
export const letterLines = (body: string) => {
  const all = (body.match(/[^.!?\n]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
  const good = all.filter((s) => s.length >= 15 && !/^(dear|hi|hey|love|yours)\b/i.test(s));
  return good.length ? good : all;
};
