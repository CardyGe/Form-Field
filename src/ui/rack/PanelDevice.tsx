import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { DeviceId } from '../../rack/dials';
import { ROWS } from '../../rack/rail';
import { RAIL, mostRows } from '../../rack/room';
import { Icon } from '../LayerControls';
import { useLeaving } from './glide';
import { Scroller } from './RailDevice';

/** One control of a device that is not a layer's setting: the shape's, or a Camera look's. */
export interface PlainDial { key: string; label: string; value: number; min: number; max: number; step: number; reset: number; unit?: string; /** A link has it now. */ moving?: boolean; /** It does nothing until another setting is up. */ asleep?: boolean; set(value: number): void }
/** A device whose settings are drawn by their own screen. It stands in the rack, folds to its rail and wears its colour as the others do. */
export interface PanelSpec { id: DeviceId; name: string; /** A look's colour. What only feeds or places the picture has none. */ accent?: string; content: ReactNode; /** What the MIDImix's top row plays while it is selected. */ dials?: PlainDial[] }
/** How many columns it fills: as it opens, and with what waits behind All. */
export interface PanelSize { first: number; all: number; /** With everything, in a rack of six rows, of seven, and so on. */ tall?: number[] }

/** Settings that belong together, under their name. `extra`: seldom touched, so they wait behind All. Untitled where its device already says it. */
export function Group({ title, extra, untitled, children }: { title: string; extra?: boolean; untitled?: boolean; children: ReactNode }) { return <section className={`rk-sec${extra ? ' rk-extra' : ''}`} data-group={title}>{!untitled && <h4>{title}</h4>}{children}</section>; }

interface Props { spec: PanelSpec; /** What changes now slides. */ glide: boolean; open: boolean; /** With everything, how many columns it takes in the rack as high as it is. */ whole: number; /** What waits is on show, because a hand asked or because there is room. */ all: boolean; pressed: boolean; size?: PanelSize; column: number; width: number; selected: boolean; onSize(size: PanelSize): void; onSelect(): void; onName(): void; onAll(on: boolean): void }

export function RailPanel({ spec, glide, open, all, pressed, whole, size, column, width, selected, onSize, onSelect, onName, onAll }: Props) {
  const body = useRef<HTMLDivElement>(null), room = width - RAIL.rail, told = useRef(onSize), columns = Math.max(1, Math.round(room / column)), had = useRef(columns);
  told.current = onSize;
  // Counted at the narrowest a column gets, so its width never changes how many there are, and only when what is in it changes.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const count = (extras: boolean) => { el.classList.toggle('all', extras); return Math.max(1, Math.ceil((el.scrollWidth - 12) / RAIL.least)); };
    const fit = () => {
      const kept = el.getAttribute('style') ?? '', shown = el.classList.contains('all');
      el.style.cssText = `transition:none;height:${RAIL.height}px;width:${RAIL.least}px;column-width:${RAIL.least - 20}px`;
      const first = count(false), whole = el.querySelector('.rk-extra') ? count(true) : first;
      const tall = pressed ? Array.from({ length: mostRows(window.innerHeight) - ROWS + 1 }, (_, i) => { el.style.height = `${RAIL.height + i * RAIL.row}px`; return count(true); }) : undefined;
      el.classList.toggle('all', shown); el.setAttribute('style', `${kept};transition:none`); void el.offsetWidth; el.setAttribute('style', kept); // back at once, not sliding there
      told.current({ first, all: Math.max(first, whole), tall });
    };
    fit();
    const seen = new MutationObserver(fit); seen.observe(el, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, [open, spec.id, pressed]);
  const more = pressed || !!size && (size.all > size.first && !all || Math.round(room / column) < size.first);
  // As many columns as before slide with their panel. More or fewer take their places at once: the text would run over and back.
  const same = had.current === columns;
  useEffect(() => { if (open) had.current = columns; });
  const content = <div ref={body} className={`rl-panel${all ? ' all' : ''}`} style={{ width: pressed ? Math.max(room, whole * RAIL.least) : room, ...pressed ? { columnWidth: Math.floor(Math.max(RAIL.least, Math.min(column, room / whole))) - 20 } : { columnCount: columns }, transition: same && !pressed ? undefined : 'none' }}>{spec.content}</div>;
  const parts = useLeaving(open ? [{ key: 'body', draw: out => <div key="body" className="rl-body" inert={out}>{pressed ? <Scroller width={room}>{content}</Scroller> : content}</div> }] : [], glide);
  return <section data-device={spec.id} className={`rl panel ${open ? pressed ? 'wide' : 'open' : 'strip'}${selected ? ' picked' : ''}`} aria-label={spec.name} style={{ width, '--dev': spec.accent } as CSSProperties}
    onPointerDownCapture={onSelect} onFocusCapture={e => { if (e.target.matches(':focus-visible')) onSelect(); }}>
    <header><button type="button" className="rk-name" aria-expanded={open} title={`${spec.name} · ${open ? 'Press to fold' : 'Press to open'}`} onClick={onName}><span>{spec.name}</span></button>
      {open && more && <button type="button" className="rk-more" aria-pressed={pressed} aria-label={pressed ? `Show ${spec.name} small` : `Every setting of ${spec.name}`} title={pressed ? 'Show less' : 'Show more'} onClick={() => onAll(!pressed)}><Icon name="expand" size={14} /></button>}</header>
    {parts}
  </section>;
}
