/**
 * Sliders and faders are held, not aimed at: a press anywhere on the line changes nothing, and the drag moves the value from
 * where it is. Holding Shift moves a setting at a tenth of the speed. One listener serves every range input, so a new slider
 * needs nothing. Not the timeline: a click there seeks.
 */
const SEEKS = '.timeline-scrub';
/** Played live, where Shift is Solo: these keep one speed. */
const LIVE = '.pf-fader, .tb-master input';
const UPRIGHT = '.pf-fader, .rk-upright input';
/** What stands on a bar, its buttons and its number: a click uses them, a drag that starts there still moves the bar. */
const ON_BAR = '.react-to > summary, .param-link-button, .mod-button, .sound-button, .parameter input[type="number"], .live-value';
/** The knob's width: it travels this much less than the line. */
const THUMB = 12;

/** Where a value is after the pointer has moved this far along a line of this length. */
export function draggedValue(from: number, moved: number, length: number, min: number, max: number, fine: boolean): number {
  return Math.min(max, Math.max(min, from + moved / Math.max(1, length - THUMB) * (max - min) * (fine ? .1 : 1)));
}

const heldSlider = (e: Event) => e.target instanceof HTMLInputElement && e.target.type === 'range' && !e.target.disabled && !e.target.matches(SEEKS) ? e.target : null;

const sliderUnder = (e: Event) => {
  const on = e.target instanceof Element ? e.target.closest(ON_BAR) : null;
  // A number being typed keeps the pointer, to select in it.
  return on === document.activeElement ? null : on?.closest('.live-react-field, .live-control, .parameter')?.querySelector<HTMLInputElement>('input[type="range"]:enabled') ?? null;
};

export function installSliderGrab() {
  // React replaces `value` on each input; the real setter lets it see the change as if it were typed.
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  let held: { el: HTMLInputElement; at: number; from: number; fine: boolean; press?: PointerEvent } | null = null;
  const along = (el: HTMLInputElement, e: PointerEvent) => el.matches(UPRIGHT) ? -e.clientY : e.clientX;
  const slow = (el: HTMLInputElement, e: PointerEvent) => e.shiftKey && !el.matches(LIVE);
  const drop = () => { held = null; };
  document.addEventListener('pointerdown', e => {
    const own = e.button === 0 && !e.ctrlKey ? heldSlider(e) : null; // Ctrl-click is a right-click on a Mac
    const el = own ?? (e.button === 0 && !e.ctrlKey ? sliderUnder(e) : null);
    held = el && { el, at: along(el, e), from: Number(el.value), fine: slow(el, e), press: own ? undefined : e };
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
    const { el } = held, at = along(el, e), fine = slow(el, e), box = el.getBoundingClientRect();
    if (held.fine !== fine) held = { el, at, from: Number(el.value), fine };
    const next = draggedValue(held.from, at - held.at, el.matches(UPRIGHT) ? box.height : box.width, Number(el.min), Number(el.max), fine);
    const before = el.value;
    setValue.call(el, String(next));
    // Shift travels with the event: a slider that snaps to coarse steps lets fine values through.
    if (el.value !== before) el.dispatchEvent(new MouseEvent('input', { bubbles: true, shiftKey: fine }));
  }, true);
  document.addEventListener('pointerup', drop, true);
  document.addEventListener('pointercancel', drop, true);
}
