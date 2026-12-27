/** Puts a button's small menu in the top layer, clear of the panels that would cut it off: under the button, or over it where there is no room below. */
export function floatMenu(menu: HTMLElement | null, button: Element | null): void {
  if (!menu || !button) return;
  menu.popover = 'manual';
  Object.assign(menu.style, { position: 'fixed', inset: 'auto', margin: '0' });
  if (!menu.matches(':popover-open')) menu.showPopover();
  const at = button.getBoundingClientRect(), box = menu.getBoundingClientRect(), edge = 8, below = at.bottom + 2;
  menu.style.left = `${Math.max(edge, Math.min(at.right - box.width, window.innerWidth - box.width - edge))}px`;
  menu.style.top = `${below + box.height > window.innerHeight - edge ? Math.max(edge, at.top - 2 - box.height) : below}px`;
}
