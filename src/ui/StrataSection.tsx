import { useState } from 'react';
import { STRATA_COLOURS, STRATA_SHAPES, strataControlVisible, strataLimitNote } from '../rendering/strata';
import { RING_TIERS } from '../core/rings';
import { ChoiceParameter, Parameter } from './LayerControls';
import type { WarpSectionProps } from './WarpSections';
import { signalAnimatable } from './SignalSections';

const CHOICES: Record<string, string[]> = { strataShape: STRATA_SHAPES, strataColours: STRATA_COLOURS, strataSafety: RING_TIERS.map(t => t.name) };
const PARTS: [string, string[]][] = [
  ['Lines', ['strataShape', 'strataAngle', 'strataCentreX', 'strataCentreY', 'strataPivot', 'strataDensity', 'strataWidth', 'strataCarry', 'strataBlack']],
  ['Colour', ['strataColours', 'strataSpread', 'strataFill', 'strataShade', 'strataGround', 'strataDots']],
  ['Motion', ['strataFlow', 'strataColourFlow', 'strataPush', 'strataSafety']],
];

/** `loopSeconds` is the loop the Safety cap divides, so the note can say what the flows are held to. */
export function StrataSection({ layer, definitions, edit, animate, onStart, onEnd, extra, readOnly, loopSeconds }: WarpSectionProps & { loopSeconds: number }) {
  const [part, setPart] = useState('Lines');
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !strataControlVisible(layer, key)) return null;
    const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
    if (CHOICES[key]) return <div key={key} title={d.description}><ChoiceParameter label={d.label} name={d.label} options={CHOICES[key]} value={value} disabled={disabled} onChange={n => set(key, n)} /></div>;
    return <Parameter key={key} definition={d} value={value} animated={!!layer.modulations[key]} readOnly={disabled} onChange={n => set(key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  const note = part === 'Motion' ? strataLimitNote(layer.params, loopSeconds) : '';
  return <>
    {row('strataAmount')}
    {strataControlVisible(layer, 'strataShape') && <>
      <div className="finish-parts" role="group" aria-label="Strata settings">{PARTS.map(([name]) => <button type="button" key={name} aria-pressed={part === name} onClick={() => setPart(name)}>{name}</button>)}</div>
      {PARTS.find(([name]) => name === part)![1].map(row)}
      {note && <p className="muted-text">{note}</p>}
    </>}
  </>;
}
