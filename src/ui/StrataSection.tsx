import { steadily } from '../core/steady';
import { STRATA_COLOURS, STRATA_SHAPES, strataControlVisible, strataLimitNote } from '../rendering/strata';
import { RING_TIERS } from '../core/rings';
import { FinishParts } from './FinishParts';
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
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const shown = steadily(layer, strataControlVisible);
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !shown(key)) return null;
    const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
    if (CHOICES[key]) return <div key={key} title={d.description}><ChoiceParameter label={d.label} name={d.label} options={CHOICES[key]} value={value} disabled={disabled} onChange={n => set(key, n)} /></div>;
    return <Parameter key={key} definition={d} value={value} animated={!!layer.modulations[key]} readOnly={disabled} onChange={n => set(key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  const note = strataLimitNote(layer.params, loopSeconds);
  return <>
    {row('strataAmount')}
    {shown('strataShape') && <FinishParts name="Strata" parts={PARTS} row={row} foot={{ Motion: <p className="muted-text limit-note" title={note || undefined}>{note}</p> }} />}
  </>;
}
