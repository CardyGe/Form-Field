import { useEffect, useRef } from 'react';

/** Only what is there while it is open. What opens over a screen and closes by itself: a menu, a dialog. A press or Esc there is theirs. */
const OVER = '.map-menu, .param-link-menu, .mm-overlay, dialog[open], :popover-open';

/** A box that opened over the screen closes on a press anywhere but `inside`, and on Esc. It closes as the press ends, so nothing moves under the hand and the press does what it was for; a look dragged from the library may be meant for the box, so that keeps it open. */
export function useClickAway(open: boolean, inside: string, close: () => void): void {
  const latest = useRef(close); latest.current = close;
  useEffect(() => {
    if (!open) return;
    let away = false, later = 0;
    const press = (e: PointerEvent) => { away = e.target instanceof Element && !e.target.closest(`${inside}, ${OVER}`); };
    const release = () => { if (away) later = window.setTimeout(() => latest.current()); away = false; };
    const keep = () => { away = false; };
    const key = (e: KeyboardEvent) => {
      // Esc first belongs to a slider being dragged, a word being typed or a menu over the box.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(OVER) || document.body.classList.contains('rl-held') || e.target instanceof HTMLElement && e.target.matches('input:not([type=range], [type=checkbox]), textarea')) return;
      e.preventDefault(); e.stopImmediatePropagation(); latest.current();
    };
    window.addEventListener('pointerdown', press, true); window.addEventListener('pointerup', release, true); window.addEventListener('dragstart', keep, true); window.addEventListener('pointercancel', keep, true); window.addEventListener('keydown', key, true);
    return () => { clearTimeout(later); window.removeEventListener('pointerdown', press, true); window.removeEventListener('pointerup', release, true); window.removeEventListener('dragstart', keep, true); window.removeEventListener('pointercancel', keep, true); window.removeEventListener('keydown', key, true); };
  }, [open, inside]);
}
