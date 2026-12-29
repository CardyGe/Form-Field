/**
 * The one link gesture on a parameter row: a small ~ that opens Sound, Beat, MIDI (learn) and, when linked, Clear.
 * It uses the links the owner already stores (Map's show links) and the same Learn as the ∿ button; a row outside a
 * provider, or a setting the provider refuses, shows nothing.
 */
import { createContext, useEffect, useRef, useState } from 'react';
import type { ReactivityEngine } from '../react/engine';
import type { Link } from '../react/links';
import { BODY_SIGNALS, SOUND_SIGNALS, isBodySignal, isPulse } from '../react/signals';
import type { ParameterDefinition } from '../shared/types';
import { startLearning, stopLearning, stopLearningFor, useLearning } from './react-learn';
import { floatMenu } from './float-menu';
import { LINK_KIND_LETTER, LINK_KIND_NAME, linkState } from './param-link';

export interface ParamLinkApi {
  target: string; links: readonly Link[]; engine: ReactivityEngine | null; disabled?: boolean;
  /** Camera: people in front of it can move this too. */
  bodies?: boolean;
  onStart: () => ReactivityEngine | void; onAdd: (input: string) => void; onClear: () => void;
}
/** Gives each row its link, or null where the setting cannot be linked. Rows outside a provider show no ~. */
export const ParamLinks = createContext<((d: ParameterDefinition) => ParamLinkApi | null) | null>(null);

export function ParamLinkButton({ label, api }: { label: string; api: ParamLinkApi }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null);
  const learnKey = `react-to:${api.target}`, learning = useLearning() === learnKey;
  const { kind, count } = linkState(api.links);
  // Closing, by any means, stops a Learn this menu started.
  const close = (refocus = false) => { setOpen(false); stopLearningFor(learnKey); if (refocus) button.current?.focus(); };
  useEffect(() => () => stopLearningFor(learnKey), [learnKey]);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [open]);
  const pick = (input: string) => { if (!isBodySignal(input)) api.onStart(); api.onAdd(input); close(true); };
  const move = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...box.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')], at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  return <span ref={box} className="param-link" onKeyDown={move}>
    <button ref={button} type="button" className={`param-link-button${kind ? ` on ${kind}` : ''}`} aria-label={`Link ${label}`} aria-haspopup="menu" aria-expanded={open}
      title={kind ? `${label}: linked to ${LINK_KIND_NAME[kind]}${count > 1 ? ` (+${count - 1})` : ''}` : count ? `${label}: links are switched off` : `Link ${label}`}
      disabled={api.disabled} data-kind={kind ?? undefined} onClick={() => open ? close() : setOpen(true)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M1.5 8c1.5-4 3-4 5.5-1s4 3 5.5-1" /></svg>{kind && <i aria-hidden="true">{LINK_KIND_LETTER[kind]}</i>}</button>
    {open && <div ref={menu => floatMenu(menu, button.current)} className="param-link-menu" role="menu" aria-label={`Link ${label}`}>
      <button type="button" role="menuitem" onClick={() => pick('audio.level')}>Sound</button>
      {SOUND_SIGNALS.filter(([input]) => isPulse(input)).map(([input, name]) => <button key={input} type="button" role="menuitem" onClick={() => pick(input)}>{name}</button>)}
      <button type="button" role="menuitem" className={learning ? 'on' : ''}
        onClick={() => { const e = api.onStart() ?? api.engine; if (!e) return; if (learning) stopLearning(); else startLearning(e, learnKey, input => { api.onAdd(input); close(true); }); }}>{learning ? 'Move a control…' : 'MIDI (learn)'}</button>
      {api.bodies && BODY_SIGNALS.map(([input, name], i) => <button key={input} type="button" role="menuitem" className={i ? undefined : 'first'} onClick={() => pick(input)}>{name}</button>)}
      {count > 0 && <button type="button" role="menuitem" className="clear" onClick={() => { api.onClear(); close(true); }}>Clear</button>}
    </div>}
  </span>;
}
