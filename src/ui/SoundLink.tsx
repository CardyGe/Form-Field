/**
 * Create's own link between sound and a setting: the small level bars on a row. One click makes the setting follow the bass and
 * opens this strip under the row, the way the wave does for motion. The link belongs to the layer, so Map and Perform play it too.
 */
import { createContext, useEffect, useReducer, useRef, type ReactNode } from 'react';
import type { ReactivityEngine } from '../react/engine';
import { linksNeedSound, type Link } from '../react/links';
import type { MeterStore } from '../react/meter';
import { signalLabel } from '../react/signals';
import type { ParameterDefinition } from '../shared/types';
import { Parameter } from './LayerControls';
import { linkKindOf } from './param-link';
import { ReactDevices, linkFor } from './ReactControls';
import { startLearning, stopLearning, stopLearningFor, useLearning } from './react-learn';

export interface SoundRowsApi {
  /** The setting whose strip is open. */
  open: string | null;
  /** Whether a setting can follow sound. */
  can: (key: string) => boolean;
  /** Motion between two endpoints already sets this one outright. */
  blocked: (key: string) => boolean;
  link: (key: string) => Link | undefined;
  toggle: (key: string) => void;
  off: (key: string) => void;
  /** Where the link has moved the setting in the picture now. */
  value: (key: string) => number | undefined;
  strip: ReactNode;
}
export const SoundRows = createContext<SoundRowsApi | null>(null);

/** A link as it starts: up from the set value, or down from it where there is no room above. */
export function newLayerLink(id: string, input: string, key: string, base: number, range: { min: number; max: number }): Link {
  const link = linkFor(id, input, key, '');
  if (key.startsWith('transform.')) return { ...link, amount: .15 };
  return base + link.amount * (range.max - range.min) > range.max ? { ...link, amount: -link.amount } : link;
}

export const Bars = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M2.5 8.5v2M7 3.5v7M11.5 6.5v4" /></svg>;

export function SoundButton({ label, motionKey, api }: { label: string; motionKey: string; api: SoundRowsApi }) {
  const link = api.link(motionKey), blocked = api.blocked(motionKey) && !link;
  return <button type="button" className={`sound-button${link?.on ? ' active' : ''}`} aria-label={`Link ${label} to sound`} aria-pressed={!!link} aria-expanded={api.open === motionKey} disabled={blocked}
    title={blocked ? 'Its motion runs between two endpoints, so sound cannot move it' : link ? `${label} follows ${signalLabel(link.input)}` : `Link ${label} to sound`} onClick={() => api.toggle(motionKey)}><Bars /></button>;
}

/** A tick on the slider at the value the picture has now. Moved outside React: it changes every frame. */
export function SoundMark({ min, max, read }: { min: number; max: number; read: () => number | undefined }) {
  const mark = useRef<HTMLElement>(null), latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const value = latest.current(), node = mark.current;
      if (node) { node.style.visibility = value === undefined ? 'hidden' : 'visible'; if (value !== undefined) node.style.left = `${Math.max(0, Math.min(1, (value - min) / (max - min))) * 100}%`; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [min, max]);
  return <span className="sound-mark" aria-hidden="true"><i ref={mark} /></span>;
}

const SOURCES = [['audio.bass', 'Bass'], ['audio.mids', 'Mids'], ['audio.highs', 'Highs'], ['audio.level', 'Level'], ['beat.pulse', 'Beat'], ['kick.pulse', 'Kick'], ['snare.pulse', 'Snare'], ['hat.pulse', 'Hats']] as const;
const TEMPO = [['tempo.every.2', '½ beat'], ['tempo.every.4', '1 beat'], ['tempo.every.8', '2 beats'], ['tempo.every.16', '1 bar'], ['tempo.every.32', '2 bars'], ['tempo.every.64', '4 bars']] as const;
const definition = (key: string, label: string, min: number, max: number, step: number, value: number, description: string): ParameterDefinition => ({ key: `sound-${key}`, label, min, max, step, default: value, section: 'Motion', description });
const AMOUNT = definition('amount', 'Amount', -100, 100, 1, 30, 'How far the sound moves this setting, in % of its range. Below 0 it pulls the setting down.');
const RISE = definition('rise', 'Rise', 0, 2000, 10, 20, 'How long it takes to follow the sound up, in ms.');
const FALL = definition('fall', 'Fall', 0, 2000, 10, 200, 'How long it takes to settle back, in ms.');
const LOW = definition('low', 'From', 0, 100, 1, 0, 'Where the control sets it at its lowest, in % of its range.');
const HIGH = definition('high', 'To', 0, 100, 1, 100, 'Where the control sets it at its highest, in % of its range.');

export function SoundStrip({ label, link, engine, meter, midi: learns = true, onEngine, make, onChange, onStart, onEnd }: {
  label: string; /** It can follow a MIDI control too. */ midi?: boolean; link: Link; engine: ReactivityEngine | null; meter: MeterStore; onEngine: () => ReactivityEngine;
  /** This link listening to something else, with that input's own starting values. */
  make: (input: string) => Link; onChange: (link: Link | null) => void; onStart: () => void; onEnd: () => void;
}) {
  const [, bump] = useReducer((n: number) => n + 1, 0), strip = useRef<HTMLDivElement>(null);
  useEffect(() => engine ? engine.onChange(bump) : undefined, [engine]);
  const learnKey = `layer-link:${link.id}`, learning = useLearning() === learnKey, kind = linkKindOf(link.input), midi = kind === 'midi';
  useEffect(() => () => stopLearningFor(learnKey), [learnKey]);
  const status = engine?.audio.status.state, deaf = linksNeedSound([link]) && (!engine || engine.prefs.audioDevice === null || status === 'refused' || status === 'lost' || status === 'missing' || status === 'failed');
  useEffect(() => { void strip.current?.scrollIntoView({ block: 'nearest' }); }, [midi, deaf]);
  const choose = (input: string) => { stopLearning(); if (input !== link.input) onChange(kind === linkKindOf(input) ? { ...link, input } : make(input)); };
  const row = (d: ParameterDefinition, value: number, change: (n: number) => Partial<Link>) =>
    <Parameter plain definition={d} value={value} animated={false} onChange={n => onChange({ ...link, ...change(n) })} onStart={onStart} onEnd={onEnd} />;
  return <div className="motion-strip sound-strip" role="group" aria-label={`${label} sound link`} ref={strip}>
    <div className="finish-parts sound-sources" role="group" aria-label="Follows">
      <button type="button" title="Remove the link" onClick={() => onChange(null)}>Off</button>
      {SOURCES.map(([input, name]) => <button type="button" key={input} aria-pressed={link.input === input} onClick={() => choose(input)}>{name}</button>)}
      {learns && <button type="button" aria-pressed={midi} title={midi ? signalLabel(link.input) : 'Move a control on your MIDI controller'} onClick={() => learning ? stopLearning() : startLearning(onEngine(), learnKey, input => onChange(midi ? { ...link, input } : make(input)))}>MIDI</button>}
    </div>
    <div className="finish-parts sound-sources" role="group" aria-label="Follows the tempo">
      {TEMPO.map(([input, name]) => <button type="button" key={input} aria-pressed={link.input === input} onClick={() => choose(input)}>{name}</button>)}
    </div>
    {learning && <p className="muted-text" role="status">Move a control…</p>}
    {!learning && midi && <p className="muted-text">{signalLabel(link.input)}</p>}
    {deaf && <ReactDevices audioOnly engine={engine} meter={meter} onStart={onEngine} />}
    {midi ? <>{row(LOW, Math.round(link.low * 100), n => ({ low: n / 100 }))}{row(HIGH, Math.round(link.high * 100), n => ({ high: n / 100 }))}</>
      : <>{row(AMOUNT, Math.round(link.amount * 100), n => ({ amount: n / 100 }))}{row(RISE, link.attackMs, n => ({ attackMs: n }))}{row(FALL, link.releaseMs, n => ({ releaseMs: n }))}</>}
  </div>;
}
