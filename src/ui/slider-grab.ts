/**
 * Settings sliders are held, not aimed at: a press anywhere on the line changes nothing, and the drag moves the value from
 * where it is. Holding Shift moves it at a tenth of the speed. One listener serves every range input, so a new slider needs
 * nothing. Not these: the timeline (a click seeks), and the Perform faders and projector master, which keep their own feel.
 */
const OWN_FEEL = '.timeline-scrub, .pf-fader, .tb-master input';
/** The knob's width: it travels this much less than the line. */
const THUMB = 12;

/** Where a value is after the pointer has moved dx along a line of this length. */
export function draggedValue(from: number, dx: number, width: number, min: number, max: number, fine: boolean): number {
  return Math.min(max, Math.max(min, from + dx / Math.max(1, width - THUMB) * (max - min) * (fine ? .1 : 1)));
}

const settingSlider = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === 'range' && !e.target.disabled && !e.target.matches(OWN_FEEL) ? e.target : null;

export function installSliderGrab() {
  // React replaces `value` on each input; the real setter lets it see the change as if it were typed.
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  let held: { el: HTMLInputElement; x: number; from: number; fine: boolean } | null = null;
  const drop = () => { held = null; };
  document.addEventListener('pointerdown', e => {
    const el = e.button === 0 ? settingSlider(e) : null;
    held = el && { el, x: e.clientX, from: Number(el.value), fine: e.shiftKey };
    el?.setPointerCapture(e.pointerId);
  }, true);
  // The browser's own jump to the pointer starts here, and so does focus, which the arrow keys need.
  document.addEventListener('mousedown', e => { const el = e.button === 0 ? settingSlider(e) : null; if (el) { e.preventDefault(); el.focus(); } }, true);
  document.addEventListener('pointermove', e => {
    if (!held) return;
    if (!(e.buttons & 1) || !held.el.isConnected || held.el.disabled) return drop();
    const { el } = held, min = Number(el.min), max = Number(el.max);
    if (held.fine !== e.shiftKey) held = { el, x: e.clientX, from: Number(el.value), fine: e.shiftKey };
    const next = draggedValue(held.from, e.clientX - held.x, el.getBoundingClientRect().width, min, max, held.fine);
    const before = el.value;
    setValue.call(el, String(next));
    // Shift travels with the event: a slider that snaps to coarse steps lets fine values through.
    if (el.value !== before) el.dispatchEvent(new MouseEvent('input', { bubbles: true, shiftKey: held.fine }));
  }, true);
  document.addEventListener('pointerup', drop, true);
  document.addEventListener('pointercancel', drop, true);
}
