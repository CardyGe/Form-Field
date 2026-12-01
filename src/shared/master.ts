/**
 * Master: one level, 0 to 1, that dims the whole projector output (Map's wall and Camera's window) and nothing else.
 * It only ever dims, is never saved, and starts every launch at 1. The output window applies it as its very last step,
 * on the canvas itself, so it comes after the flash guards and the wall limiter and stays under Blackout.
 */

/** Master as the studio and the output windows hold it: finite, 0 to 1. */
export const clampMaster = (level: number): number => Math.min(1, Math.max(0, level));

/** The trust-boundary test for a level from outside: a finite number, nothing else. Out-of-range numbers are clamped where used. */
export const isMasterLevel = (level: unknown): level is number => typeof level === 'number' && Number.isFinite(level);

/**
 * The multiplier on the picture as it is stored on screen (gamma encoded), for a level in linear light: level ^ (1/2.2).
 * Blackout is black in any space; this makes the steps in between dim as light does, so 50 % is half the light, not half the
 * code value. Exactly 1 at 1 (and not a hair under), and never above it; a level that is not a number changes nothing.
 */
export const masterGain = (level: number): number => (!isMasterLevel(level) || level >= 1 ? 1 : level <= 0 ? 0 : level ** (1 / 2.2));

/** The inline style the output canvas wears for a level: empty at 1, so Master at 100 leaves the page exactly as it was. */
export function masterStyle(level: number): { opacity: string; backdrop: string } {
  const gain = masterGain(level);
  // The backdrop is pure black while dimmed, so the picture fades to black and never to the page colour behind it.
  return gain === 1 ? { opacity: '', backdrop: '' } : { opacity: String(gain), backdrop: '#000' };
}

/** Puts a level on an output window's canvas: the canvas fades, and the box it sits in goes black behind it. */
export function applyMaster(canvas: { style: { opacity: string }; parentElement: { style: { backgroundColor: string } } | null } | null | undefined, level: number): void {
  if (!canvas) return;
  const { opacity, backdrop } = masterStyle(level);
  canvas.style.opacity = opacity;
  if (canvas.parentElement) canvas.parentElement.style.backgroundColor = backdrop;
}
