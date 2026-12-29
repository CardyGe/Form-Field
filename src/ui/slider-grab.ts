/**
 * Sliders and faders are held, not aimed at: a press anywhere on the line changes nothing, and the drag moves the value from
 * where it is, the same hand movement for the whole range however long the line is. Holding Shift moves a setting at a tenth of
 * the speed, Esc puts it back. One listener serves every range input, so a new slider needs nothing; one that carries its usual
 * value (`data-usual`) rests there for a moment as it passes. Not the timeline: a click there seeks.
 */
const SEEKS = '.timeline-scrub';
/** Played live: the knob stays under the hand, at one speed (Shift is Solo in Perform). */
const LIVE = '.pf-fader, .tb-master input, .mx-slot input, .mx-vol input';
const UPRIGHT = '.pf-fader, .rk-upright input, .mx-vol input';
/** Pixels of movement for the whole range, and how long it rests on its usual value. */
export const TRAVEL = 240, UP_TRAVEL = 140, REST = 5;
/** What stands on a bar, its buttons and its number: a click uses them, a drag that starts there still moves the bar. */
const ON_BAR = '.react-to > summary, .param-link-button, .mod-button, .sound-button, .parameter input[type="number"], .live-value, .rl-num, .rl-marks button';
/** A fader's knob, unless it says otherwise (`data-knob`): it travels this much less than its line. */
const THUMB = 12;

/** Where a value is after the pointer has moved this far, with the whole range over `travel` pixels. On its way past `usual` it waits there. */
export function draggedValue(from: number, moved: number, travel: number, min: number, max: number, fine: boolean, usual?: number): number {
  const each = (max - min) / Math.max(1, travel) * (fine ? .1 : 1), way = Math.sign(moved);
  const there = usual === undefined ? 0 : (usual - from) / each * way; // pixels to it, this way
  if (there >= .5 && Math.abs(moved) >= there) { if (Math.abs(moved) < there + REST) return usual!; moved -= way * REST; }
  return Math.min(max, Math.max(min, from + moved * each));
}
/** Esc in the middle of a drag. A screen that can takes the whole gesture back (App); elsewhere `put` sets the value it had. */
export function cancelDrag(put: () => void): void { if (window.dispatchEvent(new Event('canceldrag', { cancelable: true }))) put(); }

const heldSlider = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === 'range' && !e.target.disabled && !e.target.matches(SEEKS) ? e.target : null;

const sliderUnder = (e: Event) => {
  const on = e.target instanceof Element ? e.target.closest(ON_BAR) : null;
  // A number being typed keeps the pointer, to select in it.
  return on === document.activeElement ? null : on?.closest('.live-react-field, .live-control, .parameter, .rl-row')?.querySelector<HTMLInputElement>('input[type="range"]:enabled') ?? null;
};

export function installSliderGrab() {
  // React replaces `value` on each input; the real setter lets it see the change as if it were typed.
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  let held: { el: HTMLInputElement; at: number; from: number; /** As it was when it was taken. */ start: string; fine: boolean; press?: PointerEvent } | null = null;
  const along = (el: HTMLInputElement, e: PointerEvent) => el.matches(UPRIGHT) ? -e.clientY : e.clientX;
  const slow = (el: HTMLInputElement, e: PointerEvent) => e.shiftKey && !el.matches(LIVE);
  const drop = () => { held = null; document.body.classList.remove('rl-held'); };
  const put = (el: HTMLInputElement, value: string, fine: boolean) => {
    const before = el.value;
    setValue.call(el, value);
    // Shift travels with the event: a slider that snaps to coarse steps lets fine values through.
    if (el.value !== before) el.dispatchEvent(new MouseEvent('input', { bubbles: true, shiftKey: fine }));
  };
  document.addEventListener('pointerdown', e => {
    const own = e.button === 0 && !e.ctrlKey ? heldSlider(e) : null; // Ctrl-click is a right-click on a Mac
    const el = own ?? (e.button === 0 && !e.ctrlKey ? sliderUnder(e) : null);
    held = el && { el, at: along(el, e), from: Number(el.value), start: el.value, fine: slow(el, e), press: own ? undefined : e };
    own?.setPointerCapture(e.pointerId);
  }, true);
  // The browser's own jump to the pointer starts here, and so does focus, which the arrow keys need.
  document.addEventListener('mousedown', e => { const el = e.button === 0 ? heldSlider(e) : null; if (el) { e.preventDefault(); el.focus(); } }, true);
  document.addEventListener('pointermove', e => {
    if (!held) return;
    if (!(e.buttons & 1) || !held.el.isConnected || held.el.disabled) return drop();
    if (held.press) {
      if (Math.abs(along(held.el, e) - held.at) < 4) return;
      // The slider gets the press itself, so the drag is one undo step, and holds the pointer, so the button gets no click.
      const { el, press } = held;
      el.focus();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, buttons: 1, clientX: press.clientX, clientY: press.clientY, shiftKey: e.shiftKey }));
      if (!held) return;
    }
    const { el, start } = held, at = along(el, e), fine = slow(el, e), usual = el.dataset.usual;
    if (el.closest('.rl-rack')) document.body.classList.add('rl-held');
    if (held.fine !== fine) held = { el, at, from: Number(el.value), start, fine };
    const travel = el.matches(LIVE) ? (el.matches(UPRIGHT) ? el.getBoundingClientRect().height : el.getBoundingClientRect().width) - Number(el.dataset.knob ?? THUMB) : el.matches(UPRIGHT) ? UP_TRAVEL : TRAVEL;
    put(el, String(draggedValue(held.from, at - held.at, travel, Number(el.min), Number(el.max), fine, usual === undefined ? undefined : Number(usual))), fine);
  }, true);
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !held || held.press) return;
    const { el, start } = held;
    e.preventDefault(); e.stopPropagation(); drop();
    cancelDrag(() => put(el, start, true));
  }, true);
  document.addEventListener('pointerup', drop, true);
  document.addEventListener('pointercancel', drop, true);
}
