/** The app's colour schemes, and the one chosen on this Mac. A scheme colours the controls only: never the picture, a look or the projector. */
import { applyTheme, makeTheme, type Theme, type ThemeInput } from './theme';

/** `ground`: a light app, or one whose panels wear the colour itself. Without it they are close to black. */
export interface Scheme extends ThemeInput { id: string; name: string; ground?: 'light' | 'bright' }
// Accents keep clear of the hues that mean something: live and Blackout, warnings, sound, ready, MIDI.
export const SCHEMES: readonly Scheme[] = [
  { id: 'ember', name: 'Ember', base: '#121110', accent: '#ff6a2b', contrast: .5 },
  { id: 'graphite', name: 'Graphite', base: '#1d1d1f', accent: '#e6cfa6', contrast: .5 },
  { id: 'lagoon', name: 'Lagoon', base: '#04171c', accent: '#35d6d0', contrast: .5 },
  { id: 'midnight', name: 'Midnight', base: '#0b1026', accent: '#93a4ff', contrast: .5 },
  { id: 'orchid', name: 'Orchid', base: '#1b0d22', accent: '#e58cf5', contrast: .5 },
  { id: 'forest', name: 'Forest', base: '#0a170d', accent: '#b5e34a', contrast: .5 },
  { id: 'mono', name: 'Mono', base: '#0a0a0a', accent: '#f1f1f1', contrast: 1 },
  { id: 'cobalt', name: 'Cobalt', base: '#182a8c', accent: '#ffd84a', contrast: .5, colour: .16, ground: 'bright' },
  { id: 'grape', name: 'Grape', base: '#48187c', accent: '#ff9be8', contrast: .5, colour: .16, ground: 'bright' },
  { id: 'reef', name: 'Reef', base: '#004b47', accent: '#ffd07a', contrast: .5, colour: .16, ground: 'bright' },
  { id: 'daylight', name: 'Daylight', base: '#efede8', accent: '#9c2e00', contrast: .5, ground: 'light' },
  { id: 'sky', name: 'Sky', base: '#dfeaf7', accent: '#12449e', contrast: .5, ground: 'light' },
  { id: 'blossom', name: 'Blossom', base: '#f8e3ea', accent: '#961450', contrast: .5, ground: 'light' },
];
const KEY = 'formfield-colours-v1';
export const schemeFrom = (id: unknown): Scheme => SCHEMES.find(s => s.id === id) ?? SCHEMES[0];
export const themeOf = (scheme: Scheme): Theme => makeTheme(scheme);

let current = SCHEMES[0];
const listeners = new Set<() => void>();
export const scheme = () => current;
export const onScheme = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function show(next: Scheme) { current = next; applyTheme(themeOf(next)); document.documentElement.dataset.ground = next.ground ?? 'dark'; listeners.forEach(fn => fn()); }
export function chooseScheme(id: string) {
  show(schemeFrom(id));
  try { localStorage.setItem(KEY, current.id); } catch { /* Kept until the app closes. */ }
}
/** Before the first paint. A projector window always has the first scheme, so a tint never reaches the wall. */
export function startScheme(projector: boolean) {
  let saved: string | null = null;
  if (!projector) try { saved = localStorage.getItem(KEY); } catch { /* The first scheme. */ }
  show(schemeFrom(saved));
}
