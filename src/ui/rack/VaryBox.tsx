/**
 * Vary, at the end of the rack on every screen: one press gives the selected instrument, effect or Camera look a new look, near or
 * far, slowly or at once, or by itself every few bars. Every look tried is kept in a menu. Arrow: how much each part of it takes.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createProject, hashSeed } from '../../core/project';
import { GLIDE_MAX_MS } from '../../core/glide';
import { wearLook, type Look } from '../../rack/vary';
import type { DeviceId } from '../../rack/dials';
import type { Layer } from '../../shared/types';
import { useClickAway } from '../click-away';
import { Icon, Slider } from '../LayerControls';
import { LookPreviews, useBrowserPreviews } from '../lookPreviews';
import { autoAt, heedUndo, holdOf, pickLook, press, settled, setShare, setVary, stopAuto, useVary, type Subject } from './vary-store';

const AMOUNT = { section: 'Shape' as const, key: 'vary.amount', label: 'Amount', min: 5, max: 100, step: 1, default: 45 }, GLIDE = { ...AMOUNT, key: 'vary.glide', label: 'Glide', min: 0, max: GLIDE_MAX_MS / 1000, step: .1, default: 2 }, SHARE = { ...AMOUNT, min: 0, max: 100, step: 1, default: 100 };

function Bar({ d, value, read, title, disabled, onChange }: { d: typeof AMOUNT; value: number; read: string; title: string; disabled?: boolean; onChange(n: number): void }) {
  const share = (n: number) => `${(n - d.min) / (d.max - d.min) * 100}%`, nothing = () => {};
  return <div className="rl-row" style={{ '--set': share(value), '--from': '0%', '--to': share(value), '--usual': share(d.default) } as CSSProperties}><label>{d.label}</label><output>{read}</output>
    <span className="rl-track" aria-hidden="true"><i className="fill" /><i className="edge" /></span>
    <Slider definition={d} label={d.label} value={value} read={read} title={title} disabled={disabled} onChange={onChange} onDoubleClick={() => onChange(d.default)} onStart={nothing} onEnd={nothing} /></div>;
}

export interface VaryBoxProps {
  /** Null: the selected device has nothing Vary may change. */ subject: Subject | null; name: string; accent?: string;
  /** What a picture of a look is made of; null where the device is nothing without what is under it. */ picture: { layer: Layer; device: DeviceId } | null;
  width: number; folded: boolean; wide: boolean; limits: boolean; /** A new look every so many bars; 0: only when pressed. */ onAuto(bars: number): void; onFold(on: boolean): void; onWide(on: boolean): void; onLimits(on: boolean): void;
}
export function VaryBox({ subject, name, accent, picture, width, folded, wide, limits, onAuto, onFold, onWide, onLimits }: VaryBoxProps) {
  const { amount, glide, tried, holds, autos, refused: refusal } = useVary(), now = useMemo(() => subject && settled(tried[subject.key], subject.look), [subject, tried]);
  const [menu, setMenu] = useState(false), refused = !!subject && refusal === subject.key, latest = useRef(subject), line = useRef<HTMLButtonElement>(null), auto = subject && autos[subject.key] || 0;
  latest.current = subject;
  useEffect(() => { setMenu(false); }, [subject?.key]);
  useEffect(() => { if (subject) heedUndo(subject); }, [subject]);
  // The line on the button: the bars that pass, or the way to the look.
  useEffect(() => {
    let frame = 0;
    const step = () => {
      const on = latest.current, bars = on && autoAt(on.key), p = bars ?? on?.progress() ?? null;
      line.current?.style.setProperty('--p', String(p ?? 0));
      if (bars !== null || p !== null && p < 1) frame = requestAnimationFrame(step); else line.current?.style.setProperty('--p', '0');
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [tried, auto, folded, subject?.key]);
  useClickAway(menu, '.vb-menu, .vb-steps, .vb-go', () => setMenu(false));
  const go = (at: number) => { if (!subject || !now || at < 0 || at >= now.list.length) return; stopAuto(subject.key); pickLook(subject, at); };

  const title = subject ? `Vary ${name}` : 'Vary', style = { width, '--dev': subject ? accent : undefined } as CSSProperties;
  const button = (children: ReactNode, className: string) => <button ref={line} type="button" className={className} aria-label={subject ? title : 'Nothing to vary'} title={subject ? `A new look for ${name}` : 'Nothing to vary here'} disabled={!subject} onClick={() => { if (subject) press(subject); }}>{children}<i aria-hidden="true" /></button>;
  if (folded) return <section className="rl vb strip" aria-label="Vary" style={style}><header>
    <button type="button" className="rk-name" aria-expanded={false} title={`${title} · Press to open`} onClick={() => onFold(false)}><span>{title}</span></button>{button(<Icon name="shuffle" size={15} />, 'vb-short')}</header></section>;
  const count = now ? `${now.at + 1} of ${now.list.length}` : '0 of 0', hold = subject && (holds[subject.name] ?? holdOf(subject.name));
  return <section className={`rl vb open${wide ? ' wide' : ''}`} aria-label="Vary" style={style}><div className="vb-in">
    <header><button type="button" className="vb-title" aria-expanded aria-label={`Fold ${title}`} title={`${title} · Press to fold`} onClick={() => onFold(true)}>{title}</button>
      <button type="button" className="vb-limits" aria-pressed={limits} disabled={!subject?.rows} title={!subject || subject.rows ? 'Limits: drag the ends of a setting to say where it may go · press a setting to lock it · double-click to free it' : 'A Camera look has no limits. Turn a setting down in How much to leave it alone'} onClick={() => onLimits(!limits)}>Limits</button>
      <button type="button" className="vb-wide" aria-pressed={wide} disabled={!subject} aria-label="How much each part varies" title={wide ? 'Show less' : 'How much each part varies'} onClick={() => onWide(!wide)}><Icon name="expand" size={14} /></button></header>
    <div className="vb-body"><div className="vb-main">
      <Bar d={AMOUNT} value={amount} read={String(Math.round(amount))} title="How far it goes. Over 60 its form may change too" onChange={n => setVary({ amount: n })} />
      <Bar d={GLIDE} value={glide} read={glide ? `${glide.toFixed(1)} s` : 'Off'} title="How long it takes to get there" onChange={n => setVary({ glide: n })} />
      <div className="vb-auto" role="group" aria-label="Auto, in bars"><span>Auto</span>{[0, 1, 2, 4].map(n => <button key={n} type="button" aria-pressed={auto === n} disabled={!subject} aria-label={n ? `Every ${n} bar${n > 1 ? 's' : ''}` : 'Auto off'} title={n ? `A new look every ${n > 1 ? `${n} bars` : 'bar'}` : 'Only when pressed'} onClick={() => onAuto(n)}>{n || 'Off'}</button>)}</div>
      <div className="vb-steps"><button type="button" aria-label="Look before" title="The look before" disabled={!now?.at} onClick={() => go(now!.at - 1)}><Icon name="left" size={15} /></button>
        <button type="button" className="vb-count" aria-haspopup="menu" aria-expanded={menu} aria-label={`Looks tried, ${count}`} title="Every look tried" disabled={!now} onClick={() => setMenu(!menu)}>{count}</button>
        <button type="button" aria-label="Look after" title="The look after" disabled={!now || now.at >= now.list.length - 1} onClick={() => go(now!.at + 1)}><Icon name="right" size={15} /></button></div>
      {button(!subject ? 'Nothing to vary' : refused ? 'All locked' : 'Vary', 'vb-go')}
    </div>
    {wide && <div className="vb-more"><h4>How much</h4><div>{subject?.parts().map(({ id, label }) => { const share = Math.round((hold!.shares[id] ?? 1) * 100); return <Bar key={id} d={{ ...SHARE, key: `vary.${id}`, label }} value={share} read={String(share)} title={`${label}: its share of Amount. 0 leaves it alone`} onChange={n => setShare(subject.name, id, n / 100)} />; })}</div></div>}
    </div></div>
    {menu && now && <Tries list={now.list} at={now.at} picture={picture} onPick={go} />}
  </section>;
}

/** Every look tried, the newest on top. It stays open while they are tried. */
function Tries({ list, at, picture, onPick }: { list: readonly Look[]; at: number; picture: VaryBoxProps['picture']; onPick(at: number): void }) {
  const box = useRef<HTMLDivElement>(null), previews = useBrowserPreviews();
  useEffect(() => { const on = box.current!.querySelector<HTMLElement>('[aria-checked="true"]'); on?.scrollIntoView({ block: 'nearest' }); if (box.current!.contains(document.activeElement)) on?.focus(); }, [at, list]);
  useEffect(() => { box.current!.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true }); }, []);
  const keys = (e: KeyboardEvent) => { const by = { ArrowDown: -1, ArrowUp: 1 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); onPick(at + by); };
  return <div ref={box} className={`vb-menu${picture ? '' : ' plain'}`} role="menu" aria-label="Looks tried" onKeyDown={keys}>{list.map((look, i) => <button key={i} type="button" role="menuitemradio" aria-checked={i === at} tabIndex={i === at ? 0 : -1} aria-label={`Look ${i + 1}`} onClick={() => onPick(i)}>
    {picture && <Still look={look} {...picture} previews={previews} />}<span>{i + 1}</span></button>).reverse()}</div>;
}
function Still({ look, layer, device, previews }: { look: Look; layer: Layer; device: DeviceId; previews: LookPreviews | null }) {
  // With everything else as it was when the menu opened: trying looks does not draw them all again.
  const [project] = useState(() => ({ ...createProject(), layers: [{ ...wearLook(layer, device, look), visible: true }] }));
  const [key] = useState(() => `vary:${hashSeed(JSON.stringify({ ...project.layers[0], image: undefined }))}`), [url, setUrl] = useState<string | null>(() => LookPreviews.held(key) ?? null);
  useEffect(() => { let gone = false; if (!url) void previews?.stillOf(key, project).then(made => { if (!gone && made) setUrl(made); }); return () => { gone = true; }; }, [previews]);
  return url ? <img src={url} alt="" /> : <i className="vb-wait" />;
}
