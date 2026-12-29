/** How devices of the rack slide open and shut: the widths move in the style sheet, and what leaves stays drawn until its device has closed over it. */
import { useEffect, useReducer, useRef, type ReactElement } from 'react';

/** As long as `--rl-slide` in rail.css. */
export const SLIDE = 220;
/** After another layer, shape or screen the rack measures its panels first: that is no hand opening something. */
const SETTLE = 500;

/** One part of a device's body. `draw(true)` is how it looks on its way out: nothing in it can be used. */
export interface Part { key: string; draw(leaving: boolean): ReactElement | null }

/** Those still on their way out, after what is on show went from `before` to `now`. */
export function stillLeaving(before: readonly Part[], leaving: readonly Part[], now: readonly Part[]): Part[] {
  const here = new Set(now.map(p => p.key)), just = before.filter(p => !here.has(p.key)), again = new Set(just.map(p => p.key));
  return [...just, ...leaving.filter(p => !here.has(p.key) && !again.has(p.key))];
}
/** The parts to draw: those on show, then those that leave. */
export function useLeaving(parts: Part[], glide: boolean): (ReactElement | null)[] {
  const kept = useRef<{ shown: Part[]; leaving: Part[] }>({ shown: parts, leaving: [] }), [, redraw] = useReducer((n: number) => n + 1, 0), now = kept.current;
  now.leaving = glide || now.leaving.length ? stillLeaving(glide ? now.shown : [], now.leaving, parts) : [];
  now.shown = parts;
  const names = now.leaving.map(p => p.key).join();
  useEffect(() => {
    if (!names) return;
    const over = setTimeout(() => { kept.current.leaving = []; redraw(); }, SLIDE);
    return () => clearTimeout(over);
  }, [names]);
  return [...parts.map(p => p.draw(false)), ...now.leaving.map(p => p.draw(true))];
}
/** Whether a change of `shape`, which devices are open, slides. Another `subject` or another window size only takes its place. */
export function useGlide(shape: string, subject: string, width: number): boolean {
  const last = useRef({ shape, subject, width, since: performance.now(), until: 0 }), was = last.current, now = performance.now();
  if (was.subject !== subject) { was.since = now; was.until = 0; }
  else if (was.width !== width) was.until = 0;
  else if (was.shape !== shape && now - was.since > SETTLE && !matchMedia('(prefers-reduced-motion: reduce)').matches) was.until = now + SLIDE * 2;
  Object.assign(was, { shape, subject, width });
  return now < was.until;
}
