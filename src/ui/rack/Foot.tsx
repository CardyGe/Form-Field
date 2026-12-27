import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** The place along the foot of the window where every workspace has its devices. The shell draws it; what is over Create leaves it room by --foot-h. */
export function FootSlot({ children }: { children?: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    const fit = () => document.documentElement.style.setProperty('--foot-h', `${el.offsetHeight}px`), seen = new ResizeObserver(fit);
    fit(); seen.observe(el);
    return () => seen.disconnect();
  }, [el]);
  return <div id="foot" ref={setEl}>{children}</div>;
}
export function Foot({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(() => document.getElementById('foot'));
  useLayoutEffect(() => setEl(document.getElementById('foot')), []);
  return el && createPortal(children, el);
}
