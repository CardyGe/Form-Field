import { useEffect, useRef } from 'react';

/** Only what is there while it is open. What opens over a screen and closes by itself: a menu, a dialog. A press or Esc there is theirs. */
const OVER = '.map-menu, .param-link-menu, .mm-overlay, dialog[open], :popover-open';

/** A box that opened over the screen closes on a press anywhere but `inside`, and on Esc. The press still does what it was for. */
export function useClickAway(open: boolean, inside: string, close: () => void): void {
  const latest = useRef(close); latest.current = close;
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => { if (e.target instanceof Element && !e.target.closest(`${inside}, ${OVER}`)) latest.current(); };
    const key = (e: KeyboardEvent) => {
      // Esc first belongs to a slider being dragged, a word being typed or a menu over the box.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(OVER) || document.body.classList.contains('rl-held') || e.target instanceof HTMLElement && e.target.matches('input:not([type=range], [type=checkbox]), textarea')) return;
      e.preventDefault(); e.stopImmediatePropagation(); latest.current();
    };
    window.addEventListener('pointerdown', press, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', press, true); window.removeEventListener('keydown', key, true); };
  }, [open, inside]);
}
