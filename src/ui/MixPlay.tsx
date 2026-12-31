/**
 * Play, in Mix: a few controls for each device, all under the hand at once. Every effect of a deck is a place under its own picture:
 * up is how much of it there is, across is the first thing it does. The instrument and the effect in hand are along the foot
 * with the rest of theirs: pads for two settings under one finger, lines, types, and buttons that work while they are held.
 */
import { useContext, useEffect, useLayoutEffect, useRef, useState, createContext, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { boardList, controlOf, flipShare, reachOf, settingsOf, shareIn, typeOf, withShare, type Control, type Device, type Target, amountOf, pace } from '../mix/board';
import type { Board, Side } from '../mix/mix';
import { mixSession } from '../mix/session';
import type { EditGrouper } from '../map/undo-group';
import type { Layer } from '../shared/types';
import type { FinishEffect } from './finish-rack';
import { Icon } from './LayerControls';
import { axesOf, placeAt, shareAt, type PlayPictures } from './play-pictures';
import { accentOf } from './rack/device-look';
import { TRAVEL, cancelDrag, draggedValue } from './slider-grab';

export const Pictures = createContext<PlayPictures | null>(null);
type Picture = ReturnType<PlayPictures['pad']>;
const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
const read = (n: number) => { const r = Math.round(n * 100); return r ? `${r > 0 ? '+' : '−'}${Math.abs(r)}` : '0'; };
export const paceRead = (speed: number): string => { const r = pace(speed), a = Math.abs(r); return a < .04 ? 'Still' : `${r < 0 ? '−' : ''}${a >= 1 ? +a.toFixed(1) : a.toFixed(2)}×`; };
/** A control near its middle rests there. */
const rest = (n: number) => Math.abs(n) < .03 ? 0 : n;
const what = (layer: Layer, control: Control | null) => control ? [...new Set((control.slice(1) as unknown as Target[]).map(t => settingsOf(layer).get(t[0])?.label))].join(' · ') : '';
/** Names too long for a place on a deck or a button beside pads. The whole name is in its title, and in the foot. */
const SHORT: Readonly<Record<string, string>> = { 'Colour balance': 'Balance', 'Gradient map': 'Gradient', 'Colour split': 'Split', 'Rain on glass': 'Rain', 'Liquid glass': 'Liquid', 'Rave glasses': 'Rave', 'Prism dome': 'Dome', 'Point cloud': 'Points', 'Raster lines': 'Raster', 'Fly-through': 'Flight', 'Luma Warp': 'Luma', 'Fractal mirror': 'Fractal', 'Infinite tiles': 'Tiles', 'Pixel stretch': 'Stretch', 'Turning rings': 'Rings', Characters: 'Letters', 'Print screen': 'Print', 'Flat colour': 'Flat', 'Time displacement': 'Time', 'JPEG damage': 'JPEG', 'Circuit bend': 'Circuit', Underwater: 'Water', Earthquake: 'Quake',
  Whirlpools: 'Whirls', 'Glass blocks': 'Glass', 'Side by side': 'Side', Brightness: 'Light', 'Neon trails': 'Trails' };
export const shortName = (name: string): string => SHORT[name] ?? name;

interface Pull { /** Pixels from where it was taken, up being more. */ dx: number; dy: number; fine: boolean; /** Where in the element it is, from the bottom left. */ u: number; v: number }
/** A hand on something it can pull. A press alone moves nothing, unless `down` does; Esc puts it back. */
function usePull({ down, pull, up, back }: { down?(at: Pull): void; pull(at: Pull): void; up?(moved: boolean): void; back(): void }) {
  const from = useRef<{ x: number; y: number; moved: boolean; stop(): void } | null>(null), latest = useRef({ up, back }), [held, setHeld] = useState(false);
  latest.current = { up, back };
  const at = (e: PointerEvent<HTMLElement>): Pull => { const box = e.currentTarget.getBoundingClientRect(), share = (n: number) => Math.min(1, Math.max(0, n)); return { dx: e.clientX - from.current!.x, dy: from.current!.y - e.clientY, fine: e.shiftKey, u: share((e.clientX - box.left) / box.width), v: share((box.bottom - e.clientY) / box.height) }; };
  const drop = () => { const was = from.current; if (!was) return; from.current = null; was.stop(); setHeld(false); latest.current.up?.(was.moved); };
  // Taken away while it is held: the step of Undo still ends, and nothing stays in.
  useEffect(() => () => { const was = from.current; from.current = null; if (was) { was.stop(); latest.current.up?.(was.moved); } }, []);
  return { held, on: {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || e.ctrlKey || from.current) return;
      e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
      const esc = (key: globalThis.KeyboardEvent) => { if (key.key !== 'Escape') return; key.preventDefault(); key.stopPropagation(); cancelDrag(() => latest.current.back()); drop(); };
      window.addEventListener('keydown', esc, true); window.addEventListener('blur', drop);
      from.current = { x: e.clientX, y: e.clientY, moved: false, stop: () => { window.removeEventListener('keydown', esc, true); window.removeEventListener('blur', drop); } };
      setHeld(true); down?.(at(e));
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { const was = from.current; if (!was) return; const now = at(e); if (!was.moved && Math.abs(now.dx) + Math.abs(now.dy) < 4) return; was.moved = true; pull(now); },
    onPointerUp: drop, onPointerCancel: drop, onLostPointerCapture: drop,
  } };
}
/** Which way an arrow key goes. */
const arrow = (e: KeyboardEvent): [number, number] => [Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'), Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')];

/** A small picture, in its place. */
function Shot({ of }: { of(pictures: PlayPictures): Picture }) {
  const pictures = useContext(Pictures), box = useRef<HTMLSpanElement>(null), picture = pictures && of(pictures);
  useLayoutEffect(() => {
    const el = box.current!;
    if (!picture || !pictures) return;
    el.append(picture.canvas);
    // It hears of the size once by itself, for all of them together: asked for here, every picture would lay the page out again.
    const seen = new ResizeObserver(() => pictures.fit(picture, el.clientWidth, el.clientHeight));
    seen.observe(el);
    return () => { seen.disconnect(); if (picture.canvas.parentElement === el) picture.canvas.remove(); };
  }, [picture, pictures]);
  return <span ref={box} className="pl-shot" aria-hidden="true" />;
}

/** A button that works for as long as it is held. */
export function Hold({ side, id, name, short, board }: { side: Side; id: string; name: string; short?: boolean; board: Board }) {
  const down = board.down.includes(id), press = (on: boolean) => mixSession.press(side, id, on);
  return <button type="button" className={`pl-hit${down ? ' held' : ''}`} aria-pressed={down} title={`${name} · hold`} onContextMenu={e => { if (down) e.preventDefault(); }}
    onPointerDown={e => { if (e.button !== 0 || e.ctrlKey) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onLostPointerCapture={() => press(false)}
    onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) press(true); }} onKeyUp={e => { if (e.key === 'Enter') press(false); }} onBlur={() => { if (down) press(false); }}>{short ? shortName(name) : name}</button>;
}

/** An effect's place on its deck. */
export function EffectPlace({ side, effect, look, board, chosen, grouper, onOpen, onMenu }: { side: Side; effect: FinishEffect; look: Layer; board: Board; chosen: boolean; grouper: EditGrouper; onOpen(): void; onMenu(x: number, y: number): void }) {
  const { id, label } = effect, own = !!amountOf(look, id), a = axesOf(look, id, 0, board.type), hit = boardList(look.kind, id)?.hits[0];
  const x = shareAt(a.rx, board.to[a.idX] ?? 0), y = own ? shareIn(look, id) : shareAt(a.ry, board.to[a.idY] ?? 0), start = useRef({ x, y });
  const across = (share: number) => mixSession.turn(side, { [a.idX]: rest(placeAt(a.rx, share)) }, grouper.key('place')), upTo = (share: number) => own ? mixSession.editDeck(side, l => withShare(l, id, share), grouper.key('place')) : mixSession.turn(side, { [a.idY]: rest(placeAt(a.ry, share)) }, grouper.key('place'));
  const { held, on } = usePull({ down: () => { start.current = { x, y }; onOpen(); grouper.begin(); }, up: () => grouper.end(), back: () => { across(start.current.x); upTo(start.current.y); },
    pull: ({ dx, dy, fine }) => { const by = fine ? .2 : 1, el = box.current!; if (Math.abs(dx) > 6 || x !== start.current.x) across(start.current.x + dx / Math.max(130, el.clientWidth) * by); upTo(start.current.y + dy / el.clientHeight * by); } });
  const box = useRef<HTMLDivElement>(null), number = Math.round(y * 100);
  return <section className={`mx-fx pl-fx${y ? '' : ' out'}${chosen ? ' chosen' : ''}`} data-effect={id} style={{ '--dev': accentOf(look, id), '--at': y, '--x': pct(x) } as CSSProperties} onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
    <header title={label} onClick={onOpen}><span>{shortName(label)}</span></header>
    <div ref={box} className={`pl-lift pl-glass${held ? ' held' : ''}`} role="slider" tabIndex={0} aria-label={label} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={number} title={`Up: ${own ? 'how much' : a.Y?.[0]}${a.X ? `\nAcross: ${a.X[0]}` : ''}\nDouble-click: ${own ? 'in or out' : 'back to the look'}`} {...on}
      onDoubleClick={() => { grouper.begin(); mixSession.turn(side, { [a.idX]: 0, ...(own ? {} : { [a.idY]: 0 }) }, grouper.key('place')); if (own) mixSession.editDeck(side, l => flipShare(l, id), grouper.key('place')); grouper.end(); }}
      onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); onOpen(); grouper.begin(); if (h) across(x + h * .05); if (v) upTo(y + v * .05); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
      <Shot of={p => p.effect(side, id)} /><i className="veil" /><span className="dot" /><output>{number}</output></div>
    {hit && <Hold side={side} id={`${id}.0`} name={hit[0]} short board={board} />}
  </section>;
}

/** An effect over both decks: pressed it is thrown in for as long as it is held, pulled up it stays. */
export function MasterPlace({ effect, look, at, thrown, onMenu }: { effect: FinishEffect; look: Layer; at: number; thrown: boolean; onMenu(x: number, y: number): void }) {
  const { id, label } = effect, start = useRef(0), box = useRef<HTMLDivElement>(null), level = thrown ? 1 : at, number = Math.round(level * 100);
  const { on } = usePull({ down: () => { start.current = at; if (!at) mixSession.throwIn(id); }, up: () => mixSession.throwIn(null), back: () => { mixSession.throwIn(null); mixSession.raise(id, start.current); },
    pull: ({ dy, fine }) => { mixSession.throwIn(null); mixSession.raise(id, start.current + dy / box.current!.clientHeight * (fine ? .2 : 1)); } });
  return <div ref={box} className={`pl-master pl-glass${level ? ' in' : ''}`} role="slider" tabIndex={0} aria-label={`${label} over both decks`} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={number} title={`${label} over both decks\nPress: in while you hold it\nPull up: it stays in`} style={{ '--dev': accentOf(look, id), '--at': level } as CSSProperties} {...on}
    onDoubleClick={() => mixSession.raise(id, 0)} onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}
    onKeyDown={e => { const [h, v] = arrow(e), by = h || v; if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); mixSession.throwIn(id); } if (!by) return; e.preventDefault(); e.stopPropagation(); mixSession.raise(id, at + by * .05); }} onKeyUp={e => { if (e.key === 'Enter') mixSession.throwIn(null); }} onBlur={() => { if (thrown) mixSession.throwIn(null); }}>
    <Shot of={p => p.master(id)} /><i className="veil" /><em>{label}</em><output>{number}</output></div>;
}

/** Two controls under one finger, over pictures of where it would take the look. It goes to where it is pressed. */
function Pad({ side, device, n, look, board, grouper }: { side: Side; device: Device; n: number; look: Layer; board: Board; grouper: EditGrouper }) {
  const a = axesOf(look, device, n, board.type), at = (id: string) => board.to[id] ?? 0, start = useRef([0, 0]);
  const put = (x: number, y: number) => mixSession.turn(side, { ...(a.X ? { [a.idX]: rest(x) } : {}), ...(a.Y ? { [a.idY]: rest(y) } : {}) }, grouper.key('pad')), to = ({ u, v }: Pull) => put(placeAt(a.rx, u), placeAt(a.ry, v));
  const { held, on } = usePull({ down: now => { start.current = [at(a.idX), at(a.idY)]; grouper.begin(); to(now); }, pull: to, up: () => grouper.end(), back: () => put(start.current[0], start.current[1]) });
  if (!a.X && !a.Y) return null;
  const within = ([lo, hi]: readonly [number, number], n: number) => Math.min(hi, Math.max(lo, n));
  const x = shareAt(a.rx, at(a.idX)), y = shareAt(a.ry, at(a.idY));
  const position = [a.X && `${a.X[0]} ${Math.round(x * 100)}%`, a.Y && `${a.Y[0]} ${Math.round(y * 100)}%`].filter(Boolean).join(', ');
  return <div aria-description={`${position}. Arrow keys to adjust.`} className={`pl-glass pl-pad${n ? ' small' : ''}${held ? ' held' : ''}`} data-pad={`${device}/${n}`} role="group" tabIndex={0} aria-label={[a.X?.[0], a.Y?.[0]].filter(Boolean).join(' and ')} title={[a.X && `Across: ${what(look, a.X)}`, a.Y && `Up: ${what(look, a.Y)}`, 'Double-click: back to the look'].filter(Boolean).join('\n')}
    style={{ '--x': pct(x), '--y': pct(1 - y) } as CSSProperties} {...on} onDoubleClick={() => put(0, 0)}
    onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); grouper.begin(); put(within(a.rx, at(a.idX) + h * .1), within(a.ry, at(a.idY) + v * .1)); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
    <Shot of={p => p.pad(side, device, n)} /><i className="veil" /><i className="rest" style={{ left: pct(shareAt(a.rx, 0)), top: pct(1 - shareAt(a.ry, 0)) }} /><em className="up">{a.Y?.[0]}</em><em className="across">{a.X?.[0]}</em><span className="dot" /></div>;
}

/** One control on a line, as the rack draws a setting: it fills from where the look has it. */
function Line({ side, id, control, look, board, grouper }: { side: Side; id: string; control: Control; look: Layer; board: Board; grouper: EditGrouper }) {
  const reach = reachOf(look, control), now = board.to[id] ?? 0, zero = shareAt(reach, 0), at = shareAt(reach, now), start = useRef(at), put = (share: number) => mixSession.turn(side, { [id]: rest(placeAt(reach, share)) }, grouper.key('line'));
  const { held, on } = usePull({ down: () => { start.current = at; grouper.begin(); }, up: () => grouper.end(), back: () => put(start.current), pull: ({ dx, fine }) => put(draggedValue(start.current, dx, TRAVEL, 0, 1, fine, zero)) });
  return <div className={`rl-row pl-line${held ? ' held' : ''}`} role="slider" tabIndex={0} aria-label={control[0]} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(now * 100)} title={what(look, control)} style={{ '--set': pct(at), '--from': pct(Math.min(at, zero)), '--to': pct(Math.max(at, zero)), '--usual': pct(zero) } as CSSProperties} {...on} onDoubleClick={() => put(zero)}
    onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); grouper.begin(); put(at + (h || v) * .05); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
    <label>{control[0]}</label><output>{read(now)}</output><span className="rl-track" aria-hidden="true"><i className="fill" /><i className="edge" /></span></div>;
}

/** What it is: a button each, or a menu where the names do not fit. */
function Types({ side, device, look, board }: { side: Side; device: Device; look: Layer; board: Board }) {
  const names = boardList(look.kind, device)!.type![1], now = typeOf(look, device, board.type), box = useRef<HTMLDivElement>(null), [cut, setCut] = useState<number | null>(null), set = (n: number) => mixSession.setType(side, device, n);
  const [width, setWidth] = useState(0), line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = line.current!, seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect(); }, []);
  useLayoutEffect(() => { if (box.current && [...box.current.children].some(b => b.scrollWidth > b.clientWidth)) setCut(width || line.current!.clientWidth); }, [width, names]);
  const menu = names.length > 8 || cut !== null && width <= cut;
  return <div ref={line} className="pl-type">{menu ? <label className="rl-row rl-choice"><span>Type</span><output>{names[now]}</output><select aria-label="Type" value={now} onChange={e => set(Number(e.target.value))}>{names.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
    : <div ref={box} className="pl-types" role="group" aria-label="Type" style={{ '--cols': names.length > 4 ? Math.ceil(names.length / 2) : names.length } as CSSProperties}>{names.map((name, i) => <button key={name} type="button" aria-pressed={i === now} title={name} onClick={() => set(i)}>{shortName(name)}</button>)}</div>}</div>;
}

export interface HandProps { side: Side; device: Device; name: string; look: Layer; board: Board; grouper: EditGrouper; selected: boolean; onSelect(): void; onWhole(): void; onMenu(x: number, y: number): void }
/** How many lines fit under each other, with the types and the holds below them. */
const LINES = (types: number) => Math.floor((196 - (types ? types > 4 && types <= 8 ? 66 : 36 : 0)) / 34);
/** A device along the foot with its few controls. */
export function DeviceInHand({ side, device, name, look, board, grouper, selected, onSelect, onWhole, onMenu }: HandProps) {
  const list = boardList(look.kind, device)!, on = new Set(list.pads.flatMap(p => [p[1], p[2]])), types = list.type?.[1].length ?? 0, amount = device !== 'src' && !!amountOf(look, device), out = amount && !shareIn(look, device);
  const lines = list.controls.flatMap((_, i) => { const id = `${device}.${i}`, control = on.has(i) ? null : controlOf(look, id, board.type); return control ? [{ id, control }] : []; });
  const high = LINES(types), rows = lines.length > high ? Math.ceil(lines.length / 2) : lines.length, cols = lines.length > rows ? 2 : 1;
  return <section className={`rl open pl-dev${out ? ' muted' : ''}${selected ? ' picked' : ''}`} data-device={device} aria-label={name} style={{ '--dev': accentOf(look, device) } as CSSProperties} onPointerDownCapture={onSelect} onFocusCapture={e => { if (e.target.matches(':focus-visible')) onSelect(); }}>
    <header onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
      {amount && <button type="button" className="rl-light" aria-pressed={out} aria-label={`Mute ${name}`} title={out ? 'Bring it in' : 'Take it out'} onClick={() => mixSession.editDeck(side, l => flipShare(l, device))} />}
      <button type="button" className="rk-name" title={`${name} · press for every setting`} onClick={onWhole}><span>{name}</span></button>
      <button type="button" className="rk-more" aria-label={`Every setting of ${name}`} title="Every setting" onClick={onWhole}><Icon name="expand" size={14} /></button>
      <button type="button" className="rl-dots" aria-label={`${name}: more`} aria-haspopup="menu" title="More" onClick={e => { const box = e.currentTarget.getBoundingClientRect(); onMenu(box.right, box.top); }}><Icon name="more" size={14} /></button>
    </header>
    <div className="rl-body">{list.pads.map((_, n) => <Pad key={n} side={side} device={device} n={n} look={look} board={board} grouper={grouper} />)}
      <div className={`rl-col pl-side${lines.length ? '' : ' bare'}${cols > 1 ? ' two' : ''}`}>
        {lines.length > 0 && <div className="pl-rows" style={{ '--rows': rows, '--cols': cols } as CSSProperties}>{lines.map(({ id, control }) => <Line key={id} side={side} id={id} control={control} look={look} board={board} grouper={grouper} />)}</div>}
        {types > 0 && <Types side={side} device={device} look={look} board={board} />}
        <div className="pl-hits">{list.hits.map(([hit], n) => <Hold key={n} side={side} id={`${device}.${n}`} name={hit} board={board} />)}</div></div></div>
  </section>;
}

/** The hold buttons beside an opened device's pads, and how wide a pad is there. */
const HOLDS = 84;
/** What an opened device still has under the hand beside its every setting, and the room that takes. */
export function handBeside({ side, device, look, board, grouper }: Pick<HandProps, 'side' | 'device' | 'look' | 'board' | 'grouper'>, width: number): { node: ReactNode; width: number } | null {
  const list = boardList(look.kind, device);
  if (!list) return null;
  const pads = list.pads.filter((_, n) => { const a = axesOf(look, device, n, board.type); return a.X || a.Y; }).slice(0, width < 1300 ? 1 : 2), each = Math.round(Math.min(pads.length > 1 ? 210 : 280, width * (pads.length > 1 ? .13 : .17)));
  return { width: pads.length * each + HOLDS, node: <div className="pl-beside" style={{ width: pads.length * each + HOLDS }}>{pads.map((_, n) => <Pad key={n} side={side} device={device} n={list.pads.indexOf(pads[n])} look={look} board={board} grouper={grouper} />)}
    <div className="pl-hits">{list.hits.map(([hit], n) => <Hold key={n} side={side} id={`${device}.${n}`} name={hit} short board={board} />)}</div></div> };
}
