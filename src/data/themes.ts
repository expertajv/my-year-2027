import type { Scene, Tone } from '../model';

/** Base colours for the page and cards. All dark enough for the same text colours. */
export const TONE_INFO: Record<Tone, { label: string; ground: string; card: string; raised: string; line: string }> = {
  moss: { label: 'Green black', ground: '#0a0c0a', card: '#121512', raised: '#1a1e1b', line: '#242a26' },
  black: { label: 'Pure black', ground: '#000000', card: '#0e0e0e', raised: '#181818', line: '#262626' },
  slate: { label: 'Slate', ground: '#0a0d10', card: '#12171b', raised: '#1a2126', line: '#263037' },
  cocoa: { label: 'Cocoa', ground: '#0f0b08', card: '#19130f', raised: '#231b15', line: '#33281f' },
  wine: { label: 'Wine', ground: '#10090b', card: '#1a1013', raised: '#25181c', line: '#35242a' },
};
export const SCENE_LABEL: Record<Scene, string> = { aurora: 'Aurora', ocean: 'Ocean', sunset: 'Sunset', galaxy: 'Galaxy', embers: 'Embers', rain: 'Rain' };

export interface Theme { name: string; scene: Scene; tone: Tone; accent: string }
export const THEMES: Theme[] = [
  { name: 'Northern lights', scene: 'aurora', tone: 'moss', accent: '#3be477' },
  { name: 'Moonlit sea', scene: 'ocean', tone: 'slate', accent: '#2fe0c0' },
  { name: 'Golden hour', scene: 'sunset', tone: 'cocoa', accent: '#ffbe3d' },
  { name: 'Deep space', scene: 'galaxy', tone: 'black', accent: '#f2f5f2' },
  { name: 'Campfire', scene: 'embers', tone: 'wine', accent: '#ff8a6b' },
  { name: 'City rain', scene: 'rain', tone: 'black', accent: '#b9f227' },
];
export const DIM = 0.6;
