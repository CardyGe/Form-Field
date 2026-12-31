/**
 * Play, in Mix: a few controls for each device, all under the hand at once. Every effect of a deck, and of the master, is a place
 * under its own picture: up is how much of it there is, across is the first thing it does. The devices in hand are along the foot
 * with the rest of theirs: pads for two settings under one finger, lines, types, and buttons that work while they are held.
 * Any of these controls but the types can follow the sound; a button is pressed by it.
 */
import { useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, createContext, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { boardList, controlOf, flipShare, heardBy, hitId, openBy, pressBy, reachOf, settingsOf, shareIn, typeOf, withShare, type Control, type Device, type Target, amountOf, pace } from '../mix/board';
import type { Board, Part } from '../mix/mix';
import { mixSession } from '../mix/session';
import type { EditGrouper } from '../map/undo-group';
import { smooth, type Link } from '../react/links';
import { signalLabel } from '../react/signals';
import type { Layer } from '../shared/types';
import type { FinishEffect } from './finish-rack';
import { Icon } from './LayerControls';
import { Bars } from './SoundLink';
import { axesOf, placeAt, shareAt, type PlayPictures } from './play-pictures';
import { accentOf } from './rack/device-look';
import { TRAVEL, cancelDrag, draggedValue } from './slider-grab';

export const Pictures = createContext<PlayPictures | null>(null);
/** Puts the sound on controls. `on`: a press on a control does that instead of moving it. `ask`: opens what there is for these controls, `src.0` or `chrome.in`. */
export const Hearing = createContext<{ on: boolean; ask(part: Part, ids: readonly string[], x: number, y: number, press: boolean): void }>({ on: false, ask: () => {} });
/** What an element with these controls does with a right press, and with any press while the sound is being put on controls. */
function useHear(part: Part, ids: readonly string[]) {
  const { on, ask } = useContext(Hearing);
  return { press: on ? (x: number, y: number) => ask(part, ids, x, y, true) : undefined, menu: (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); ask(part, ids, e.clientX, e.clientY, false); } };
}
/** How strong the sound on these controls is now, as custom properties on the element. It moves outside React, on every frame; with nothing heard the control is as the hand has it. */
function useBeat(box: RefObject<HTMLElement | null>, of: Readonly<Record<string, { link?: Link; read(heard: number | null): number }>>) {
  const latest = useRef(of); latest.current = of;
  const linked = Object.values(of).some(o => o.link?.on);
  useEffect(() => {
    if (!linked) return;
    const heard: Record<string, number | undefined> = {}, el = box.current!; let last = performance.now(), frame = requestAnimationFrame(function step(now) {
      for (const [name, { link, read }] of Object.entries(latest.current)) {
        const raw = link?.on ? mixSession.signals[link.input] : undefined;
        heard[name] = raw === undefined ? undefined : smooth(heard[name] ?? raw, Math.min(1, Math.max(0, raw)), (now - last) / 1000, link!.attackMs, link!.releaseMs);
        el.style.setProperty(name, read(heard[name] ?? null).toFixed(3));
      }
      last = now; frame = requestAnimationFrame(step);
    });
    return () => { cancelAnimationFrame(frame); for (const name of Object.keys(latest.current)) el.style.removeProperty(name); };
  }, [linked]);
}
/** How far a full sound takes a control from its place, as a share of its way. */
const swing = (link: Link | undefined, at: number) => pct(link ? ((link.amount < 0 ? 0 : 1) - at) * Math.abs(link.amount) : 0);
const strength = (heard: number | null) => heard ?? 0;
/** How far in an effect is, and a hand on that: on a deck its own amount, on the master how hard it holds the mix. */
function useAmount(part: Part, look: Layer, id: string, merge: () => string) {
  const held = useSyncExternalStore(mixSession.onHands, () => { const { grip, pads } = mixSession.hands(); return part === 'master' && grip ? pads[id] ?? 0 : 0; });
  if (part === 'master') return { own: true, share: held, put: (n: number) => mixSession.raise(id, n), flip: () => mixSession.raise(id, held ? 0 : 1) };
  return { own: !!amountOf(look, id), share: shareIn(look, id), put: (n: number) => mixSession.editDeck(part, l => withShare(l, id, n), merge()), flip: () => mixSession.editDeck(part, l => flipShare(l, id), merge()) };
}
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
function usePull({ down, pull, up, back, hear }: { /** What a press does instead. */ hear?(x: number, y: number): void; down?(at: Pull): void; pull(at: Pull): void; up?(moved: boolean): void; back(): void }) {
  const from = useRef<{ x: number; y: number; moved: boolean; stop(): void } | null>(null), latest = useRef({ up, back }), [held, setHeld] = useState(false);
  latest.current = { up, back };
  const at = (e: PointerEvent<HTMLElement>): Pull => { const box = e.currentTarget.getBoundingClientRect(), share = (n: number) => Math.min(1, Math.max(0, n)); return { dx: e.clientX - from.current!.x, dy: from.current!.y - e.clientY, fine: e.shiftKey, u: share((e.clientX - box.left) / box.width), v: share((box.bottom - e.clientY) / box.height) }; };
  const drop = () => { const was = from.current; if (!was) return; from.current = null; was.stop(); setHeld(false); latest.current.up?.(was.moved); };
  // Taken away while it is held: the step of Undo still ends, and nothing stays in.
  useEffect(() => () => { const was = from.current; from.current = null; if (was) { was.stop(); latest.current.up?.(was.moved); } }, []);
  return { held, on: {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || e.ctrlKey || from.current) return;
      if (hear) { e.preventDefault(); return; }
      e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
      const esc = (key: globalThis.KeyboardEvent) => { if (key.key !== 'Escape') return; key.preventDefault(); key.stopPropagation(); cancelDrag(() => latest.current.back()); drop(); };
      window.addEventListener('keydown', esc, true); window.addEventListener('blur', drop);
      from.current = { x: e.clientX, y: e.clientY, moved: false, stop: () => { window.removeEventListener('keydown', esc, true); window.removeEventListener('blur', drop); } };
      setHeld(true); down?.(at(e));
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { const was = from.current; if (!was) return; const now = at(e); if (!was.moved && Math.abs(now.dx) + Math.abs(now.dy) < 4) return; was.moved = true; pull(now); },
    onPointerUp: drop, onPointerCancel: drop, onLostPointerCapture: drop,
    // After the press has ended: what was open closes on it first.
    ...(hear ? { onClick: (e: MouseEvent) => { const { clientX, clientY } = e; setTimeout(() => hear(clientX, clientY)); } } : {}),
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
export function Hold({ part, device, n, look, name, short, board }: { part: Part; device: Device; n: number; look: Layer; name: string; short?: boolean; board: Board }) {
  const id = `${device}.${n}`, ear = hitId(device, n), link = heardBy(look, ear), box = useRef<HTMLButtonElement>(null), hear = useHear(part, [ear]);
  useBeat(box, { '--press': { link, read: s => !link || s === null ? 0 : Math.max(0, pressBy(link.amount, s)) } });
  const down = board.down.includes(id), press = (on: boolean) => mixSession.press(part, id, on);
  return <button ref={box} type="button" className={`pl-hit${down ? ' held' : ''}${link?.on ? ' heard' : ''}`} aria-pressed={down} title={`${name} · hold${link?.on ? `\nPressed by ${signalLabel(link.input).toLowerCase()}` : ''}`} onContextMenu={e => { if (down) { e.preventDefault(); e.stopPropagation(); } else hear.menu(e); }}
    onClick={e => { const ask = hear.press, at = e.currentTarget.getBoundingClientRect(), x = e.clientX || at.x, y = e.clientY || at.y; /* After the press has ended: what was open closes on it first. */ if (ask) setTimeout(() => ask(x, y)); }}
    onPointerDown={e => { if (e.button !== 0 || e.ctrlKey || hear.press) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onLostPointerCapture={() => press(false)}
    onKeyDown={e => { if (e.key !== 'Enter' || hear.press) return; e.preventDefault(); if (!e.repeat) press(true); }} onKeyUp={e => { if (e.key === 'Enter') press(false); }} onBlur={() => { if (down) press(false); }}>{short ? shortName(name) : name}{link?.on && <i className="pl-ear"><Bars /></i>}</button>;
}

/** An effect's place on its deck, or in the master's bank. */
export function EffectPlace({ part, effect, look, board, chosen, grouper, onOpen, onMenu }: { part: Part; effect: FinishEffect; look: Layer; board: Board; chosen: boolean; grouper: EditGrouper; onOpen(): void; onMenu(x: number, y: number): void }) {
  const { id, label } = effect, { own, share: much, put, flip } = useAmount(part, look, id, () => grouper.key('place')), a = axesOf(look, id, 0, board.type), hit = boardList(look.kind, id)?.hits[0];
  const x = shareAt(a.rx, board.to[a.idX] ?? 0), y = own ? much : shareAt(a.ry, board.to[a.idY] ?? 0), start = useRef({ x, y }), idUp = own ? `${id}.in` : a.idY;
  const across = (share: number) => mixSession.turn(part, { [a.idX]: rest(placeAt(a.rx, share)) }, grouper.key('place')), upTo = (share: number) => own ? put(share) : mixSession.turn(part, { [a.idY]: rest(placeAt(a.ry, share)) }, grouper.key('place'));
  const box = useRef<HTMLDivElement>(null), number = Math.round(y * 100), hear = useHear(part, [idUp, ...a.X ? [a.idX] : []]), up = heardBy(look, idUp), side = heardBy(look, a.idX), hears = [up, side].filter(l => l?.on);
  useBeat(box, { '--open': { link: up, read: s => !up || s === null ? 1 : own ? openBy(up.amount, s) : y ? (y + ((up.amount < 0 ? 0 : 1) - y) * Math.abs(up.amount) * s) / y : 1 }, '--beat-x': { link: side, read: strength } });
  const { held, on } = usePull({ hear: hear.press, down: () => { start.current = { x, y }; onOpen(); grouper.begin(); }, up: () => grouper.end(), back: () => { across(start.current.x); upTo(start.current.y); },
    pull: ({ dx, dy, fine }) => { const by = fine ? .2 : 1, el = box.current!; if (Math.abs(dx) > 6 || x !== start.current.x) across(start.current.x + dx / Math.max(130, el.clientWidth) * by); upTo(start.current.y + dy / el.clientHeight * by); } });
  return <section className={`mx-fx pl-fx${y ? '' : ' out'}${chosen ? ' chosen' : ''}`} data-effect={id} style={{ '--dev': accentOf(look, id), '--at': y, '--x': pct(x) } as CSSProperties} onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
    <header title={label} onClick={onOpen}><span>{shortName(label)}</span>{hears.length > 0 && <i className="pl-ear" title={hears.map(l => signalLabel(l!.input)).join(' · ')}><Bars /></i>}</header>
    <div ref={box} className={`pl-lift pl-glass${held ? ' held' : ''}`} role="slider" tabIndex={0} aria-label={part === 'master' ? `${label} over both decks` : label} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={number} style={{ '--swing-x': swing(side, x) } as CSSProperties} title={`Up: ${own ? 'how much' : a.Y?.[0]}${a.X ? `\nAcross: ${a.X[0]}` : ''}\nDouble-click: ${own ? 'in or out' : 'back to the look'}`} {...on}
      onDoubleClick={() => { if (hear.press) return; grouper.begin(); mixSession.turn(part, { [a.idX]: 0, ...(own ? {} : { [a.idY]: 0 }) }, grouper.key('place')); if (own) flip(); grouper.end(); }}
      onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); onOpen(); grouper.begin(); if (h) across(x + h * .05); if (v) upTo(y + v * .05); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
      <Shot of={p => part === 'master' ? p.master(id) : p.effect(part, id)} /><i className="veil" />{side?.on && <i className="beat" />}<span className="dot" /><output>{number}</output></div>
    {hit && <Hold part={part} device={id} n={0} look={look} name={hit[0]} short board={board} />}
  </section>;
}

/** Two controls under one finger, over pictures of where it would take the look. It goes to where it is pressed. */
function Pad({ part, device, n, look, board, grouper }: { part: Part; device: Device; n: number; look: Layer; board: Board; grouper: EditGrouper }) {
  const a = axesOf(look, device, n, board.type), at = (id: string) => board.to[id] ?? 0, start = useRef([0, 0]);
  const X = heardBy(look, a.idX), Y = heardBy(look, a.idY), box = useRef<HTMLDivElement>(null), hear = useHear(part, [...a.Y ? [a.idY] : [], ...a.X ? [a.idX] : []]), said = (name: string | undefined, link: Link | undefined) => name && link?.on ? <>{name}<b>{signalLabel(link.input)}</b></> : name;
  useBeat(box, { '--beat-x': { link: X, read: strength }, '--beat-y': { link: Y, read: strength } });
  const put = (x: number, y: number) => mixSession.turn(part, { ...(a.X ? { [a.idX]: rest(x) } : {}), ...(a.Y ? { [a.idY]: rest(y) } : {}) }, grouper.key('pad')), to = ({ u, v }: Pull) => put(placeAt(a.rx, u), placeAt(a.ry, v));
  const { held, on } = usePull({ hear: hear.press, down: now => { start.current = [at(a.idX), at(a.idY)]; grouper.begin(); to(now); }, pull: to, up: () => grouper.end(), back: () => put(start.current[0], start.current[1]) });
  if (!a.X && !a.Y) return null;
  const within = ([lo, hi]: readonly [number, number], n: number) => Math.min(hi, Math.max(lo, n));
  const x = shareAt(a.rx, at(a.idX)), y = shareAt(a.ry, at(a.idY));
  const position = [a.X && `${a.X[0]} ${Math.round(x * 100)}%`, a.Y && `${a.Y[0]} ${Math.round(y * 100)}%`].filter(Boolean).join(', ');
  return <div aria-description={`${position}. Arrow keys to adjust.`} ref={box} onContextMenu={hear.menu} className={`pl-glass pl-pad${n ? ' small' : ''}${held ? ' held' : ''}`} data-pad={`${device}/${n}`} role="group" tabIndex={0} aria-label={[a.X?.[0], a.Y?.[0]].filter(Boolean).join(' and ')} title={[a.X && `Across: ${what(look, a.X)}`, a.Y && `Up: ${what(look, a.Y)}`, 'Double-click: back to the look'].filter(Boolean).join('\n')}
    style={{ '--x': pct(x), '--y': pct(1 - y), '--swing-x': swing(X, x), '--swing-y': swing(Y, y) } as CSSProperties} {...on} onDoubleClick={() => { if (!hear.press) put(0, 0); }}
    onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); grouper.begin(); put(within(a.rx, at(a.idX) + h * .1), within(a.ry, at(a.idY) + v * .1)); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
    <Shot of={p => p.pad(part, device, n)} /><i className="veil" /><i className="rest" style={{ left: pct(shareAt(a.rx, 0)), top: pct(1 - shareAt(a.ry, 0)) }} /><em className="up">{said(a.Y?.[0], Y)}</em><em className="across">{said(a.X?.[0], X)}</em>{(X?.on || Y?.on) && <i className="beat" />}<span className="dot" /></div>;
}

/** One control on a line, as the rack draws a setting: it fills from where the look has it. */
function Line({ part, id, control, look, board, grouper }: { part: Part; id: string; control: Control; look: Layer; board: Board; grouper: EditGrouper }) {
  const reach = reachOf(look, control), now = board.to[id] ?? 0, zero = shareAt(reach, 0), at = shareAt(reach, now), start = useRef(at), put = (share: number) => mixSession.turn(part, { [id]: rest(placeAt(reach, share)) }, grouper.key('line'));
  const link = heardBy(look, id), box = useRef<HTMLDivElement>(null), hear = useHear(part, [id]);
  useBeat(box, { '--beat-x': { link, read: strength } });
  const { held, on } = usePull({ hear: hear.press, down: () => { start.current = at; grouper.begin(); }, up: () => grouper.end(), back: () => put(start.current), pull: ({ dx, fine }) => put(draggedValue(start.current, dx, TRAVEL, 0, 1, fine, zero)) });
  return <div ref={box} onContextMenu={hear.menu} className={`rl-row pl-line${held ? ' held' : ''}`} role="slider" tabIndex={0} aria-label={control[0]} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(now * 100)} title={what(look, control)} style={{ '--set': pct(at), '--from': pct(Math.min(at, zero)), '--to': pct(Math.max(at, zero)), '--usual': pct(zero), '--swing-x': swing(link, at) } as CSSProperties} {...on} onDoubleClick={() => { if (!hear.press) put(zero); }}
    onKeyDown={e => { const [h, v] = arrow(e); if (!h && !v) return; e.preventDefault(); e.stopPropagation(); grouper.begin(); put(at + (h || v) * .05); }} onKeyUp={e => { if (e.key.startsWith('Arrow')) grouper.end(); }}>
    <label>{control[0]}</label>{link?.on && <small className="pl-heard">{signalLabel(link.input)}</small>}<output>{read(now)}</output><span className="rl-track" aria-hidden="true"><i className="fill" />{link?.on && <i className="beat" />}<i className="edge" /></span></div>;
}

/** What it is: a button each, or a menu where the names do not fit. */
function Types({ part, device, look, board, deep }: { part: Part; device: Device; look: Layer; board: Board; /** In how many rows. */ deep: number }) {
  const names = boardList(look.kind, device)!.type![1], now = typeOf(look, device, board.type), box = useRef<HTMLDivElement>(null), [cut, setCut] = useState<number | null>(null), set = (n: number) => mixSession.setType(part, device, n);
  const [width, setWidth] = useState(0), line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = line.current!, seen = new ResizeObserver(() => setWidth(el.clientWidth)); seen.observe(el); return () => seen.disconnect(); }, []);
  useLayoutEffect(() => { if (box.current && [...box.current.children].some(b => b.scrollWidth > b.clientWidth)) setCut(width || line.current!.clientWidth); }, [width, names]);
  const menu = names.length > 8 || cut !== null && width <= cut;
  return <div ref={line} className="pl-type">{menu ? <label className="rl-row rl-choice"><span>Type</span><output>{names[now]}</output><select aria-label="Type" value={now} onChange={e => set(Number(e.target.value))}>{names.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
    : <div ref={box} className="pl-types" role="group" aria-label="Type" style={{ '--cols': Math.ceil(names.length / deep) } as CSSProperties}>{names.map((name, i) => <button key={name} type="button" aria-pressed={i === now} title={name} onClick={() => set(i)}>{shortName(name)}</button>)}</div>}</div>;
}

export interface HandProps { part: Part; device: Device; name: string; look: Layer; board: Board; grouper: EditGrouper; selected: boolean; onSelect(): void; onWhole(): void; onMenu(x: number, y: number): void }
/** A device along the foot with its few controls. */
export function DeviceInHand({ part, device, name, look, board, grouper, selected, onSelect, onWhole, onMenu }: HandProps) {
  const list = boardList(look.kind, device)!, on = new Set(list.pads.flatMap(p => [p[1], p[2]])), types = list.type?.[1].length ?? 0, { own, share, flip } = useAmount(part, look, device, () => grouper.key('light')), amount = device !== 'src' && own, out = amount && !share;
  const lines = list.controls.flatMap((_, i) => { const id = `${device}.${i}`, control = on.has(i) ? null : controlOf(look, id, board.type); return control ? [{ id, control }] : []; });
  // Four rows in all: the types take one, or two where they are many and the lines few.
  const deep = types > 4 && types <= 8 && lines.length <= 6 ? 2 : 1, cols = Math.max(1, Math.ceil(lines.length / (types ? 4 - deep : 4))), rows = Math.ceil(lines.length / cols);
  return <section className={`rl open pl-dev${out ? ' muted' : ''}${selected ? ' picked' : ''}`} data-device={device} aria-label={name} style={{ '--dev': accentOf(look, device) } as CSSProperties} onPointerDownCapture={onSelect} onFocusCapture={e => { if (e.target.matches(':focus-visible')) onSelect(); }}>
    <header onContextMenu={e => { e.preventDefault(); onMenu(e.clientX, e.clientY); }}>
      {amount && <button type="button" className="rl-light" aria-pressed={out} aria-label={`Mute ${name}`} title={out ? 'Bring it in' : 'Take it out'} onClick={flip} />}
      <button type="button" className="rk-name" title={`${name}\nPress: every setting\nRight-click: more`} onClick={onWhole}><span>{name}</span></button>
      <button type="button" className="rk-more" aria-label={`Every setting of ${name}`} title="Every setting" onClick={onWhole}><Icon name="expand" size={14} /></button>
    </header>
    <div className="rl-body">{list.pads.map((_, n) => <Pad key={n} part={part} device={device} n={n} look={look} board={board} grouper={grouper} />)}
      <div className={`rl-col pl-side${lines.length ? '' : ' bare'}`}>
        {lines.length > 0 && <div className="pl-rows" style={{ '--rows': rows, '--cols': cols } as CSSProperties}>{lines.map(({ id, control }) => <Line key={id} part={part} id={id} control={control} look={look} board={board} grouper={grouper} />)}</div>}
        {types > 0 && <Types part={part} device={device} look={look} board={board} deep={deep} />}</div>
      <div className="pl-hits">{list.hits.map(([hit], n) => <Hold key={n} part={part} device={device} n={n} look={look} name={hit} board={board} />)}</div></div>
  </section>;
}

/** The hold buttons beside an opened device's pads, and how wide a pad is there. */
const HOLDS = 84;
/** What an opened device still has under the hand beside its every setting, and the room that takes. */
export function handBeside({ part, device, look, board, grouper }: Pick<HandProps, 'part' | 'device' | 'look' | 'board' | 'grouper'>, width: number): { node: ReactNode; width: number } | null {
  const list = boardList(look.kind, device);
  if (!list) return null;
  const pads = list.pads.filter((_, n) => { const a = axesOf(look, device, n, board.type); return a.X || a.Y; }).slice(0, width < 1700 ? 1 : 2), each = Math.round(Math.min(200, width * .13));
  return { width: pads.length * each + HOLDS, node: <div className="pl-beside" style={{ width: pads.length * each + HOLDS }}>{pads.map((_, n) => <Pad key={n} part={part} device={device} n={list.pads.indexOf(pads[n])} look={look} board={board} grouper={grouper} />)}
    <div className="pl-hits">{list.hits.map(([hit], n) => <Hold key={n} part={part} device={device} n={n} look={look} name={hit} short board={board} />)}</div></div> };
}
