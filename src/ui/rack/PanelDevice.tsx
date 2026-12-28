import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { DeviceId } from '../../rack/dials';

/** One control of a device that is not a layer's setting: the shape's, or a Camera look's. */
export interface PlainDial { key: string; label: string; value: number; min: number; max: number; step: number; reset: number; unit?: string; /** A link has it now. */ moving?: boolean; /** It does nothing until another setting is up. */ asleep?: boolean; set(value: number): void }
/** A device whose settings are drawn by their own screen. It stands in the row, folds to a strip and wears its colour as the others do. */
export interface PanelSpec { id: DeviceId; name: string; /** A look's colour. What only feeds or places the picture has none. */ accent?: string; content: ReactNode; /** Buttons in its header. */ tools?: ReactNode; /** What the MIDImix's top row plays while it is selected. */ dials?: PlainDial[] }

/** A column of settings and the gap beside it, and what stands either side of the columns. */
export const PANEL = { column: 156, gap: 6, pad: 8 } as const;
export const panelWidth = (columns: number): number => columns * (PANEL.column + PANEL.gap) - PANEL.gap + PANEL.pad;

/** Settings that belong together, under their name. `extra`: seldom touched, so they show with the device's + button. Untitled where its device already says it. */
export function Group({ title, extra, untitled, children }: { title: string; extra?: boolean; untitled?: boolean; children: ReactNode }) { return <section className={`rk-sec${extra ? ' rk-extra' : ''}`} data-group={title}>{!untitled && <h4>{title}</h4>}{children}</section>; }
const SETTING = ':is(.live-control, .stacked-label, .live-check, .parameter, .map-field)';

interface Props { spec: PanelSpec; open: boolean; selected: boolean; width: number; columns: number; onColumns(columns: number): void; onSelect(): void; onName(selected: boolean): void }

export function PanelDevice({ spec, open, selected, width, columns, onColumns, onSelect, onName }: Props) {
  const [all, setAll] = useState(false), [extra, setExtra] = useState(0), body = useRef<HTMLDivElement>(null), wasSelected = useRef(false), column = (width - PANEL.pad + PANEL.gap) / columns - PANEL.gap;
  // Everything it has is on show: its settings run down, then on into as many columns as they need, and the device is as wide as that.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !open) return;
    const fit = () => { setExtra(el.querySelectorAll(`.rk-extra ${SETTING}`).length); onColumns(Math.max(1, Math.round((el.scrollWidth + PANEL.gap) / (el.clientWidth + PANEL.gap)))); };
    fit();
    const seen = new ResizeObserver(fit); seen.observe(el);
    return () => seen.disconnect();
  });
  return <section data-device={spec.id} className={`rk panel bars ${open ? 'open' : 'strip'}${selected ? ' picked' : ''}`} aria-label={spec.name} style={{ width, '--dev': spec.accent } as CSSProperties}
    onPointerDownCapture={() => { wasSelected.current = selected; onSelect(); }} onFocusCapture={e => { if (e.target.matches(':focus-visible')) onSelect(); }}>
    {open ? <header><button type="button" className="rk-name" aria-expanded onClick={e => { if (e.detail === 0 || wasSelected.current) onName(true); }}><span>{spec.name}</span></button>{spec.tools}{extra > 0 && <button type="button" className="rk-more" aria-label={all ? `Show ${spec.name} small` : `Every setting of ${spec.name}`} title={all ? 'Smaller' : 'Every setting'} onClick={() => setAll(!all)}>{all ? 'Less' : `+${extra}`}</button>}</header>
      : <button type="button" className="rk-name" aria-expanded={false} onClick={() => onName(false)}><span>{spec.name}</span></button>}
    {open && <div className={`rk-cols${all ? ' all' : ''}`}><div ref={body} style={{ width: column }}>{spec.content}</div></div>}
  </section>;
}
