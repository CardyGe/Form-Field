import { isTextEntry } from '../map/keys';

/** View shortcuts remain usable after a slider, while native text/select keys stay native. */
export function viewKeyBlocked(target: EventTarget | null, space = false): boolean {
  const el = target as (HTMLElement & { type?: string }) | null;
  return !!el && (isTextEntry(el) || el.tagName === 'SELECT' || (space && ['checkbox', 'color'].includes(el.type ?? '')));
}
