import { NEON_COLOURS, NEON_FLOWS } from '../rendering/neon';
import { POINTS_FORMS, DEPTH_FROM, DEPTH_VIEWS, RASTER_COLOURS, depthControlVisible } from '../rendering/depth';
import { FinishParts } from './FinishParts';
import { ChoiceParameter, Parameter } from './LayerControls';
import { signalAnimatable } from './SignalSections';
import type { WarpSectionProps } from './WarpSections';

const CHOICES: Record<string, string[]> = { popFrom: DEPTH_FROM, popShow: DEPTH_VIEWS, rasterColour: RASTER_COLOURS, pointsForm: POINTS_FORMS, pointsColour: RASTER_COLOURS, neonFlow: NEON_FLOWS, neonColour: NEON_COLOURS };
/** The two with more controls than one screen holds, by the key of their amount. */
const PARTS: Record<string, [string, string[]][]> = {
  pointsAmount: [
    ['Dots', ['pointsForm', 'pointsDots', 'pointsSize', 'pointsHeight', 'pointsSoft', 'pointsScatter']],
    ['View', ['pointsTilt', 'pointsTurn', 'pointsBlur', 'pointsFocus', 'pointsFog']],
    ['Light', ['pointsGlow', 'pointsColour']],
    ['Motion', ['pointsSway', 'pointsTurns', 'pointsSpins', 'pointsTravel']],
  ],
  neonAmount: [
    ['Lines', ['neonDetail', 'neonWidth', 'neonLine', 'neonGlow', 'neonPicture', 'neonColour']],
    ['Hairs', ['neonTrail', 'neonLength', 'neonHair', 'neonFlow', 'neonAngle', 'neonCurl', 'neonScale']],
    ['Motion', ['neonCycles', 'neonPulses']],
  ],
};

/** The controls of Depth, Raster lines, Point cloud, Neon trails or Light rays. */
export function DepthSection({ keys, layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: WarpSectionProps & { keys: string[] }) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !depthControlVisible(layer, key)) return null;
    const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
    if (CHOICES[key]) return <div key={key} title={d.description}><ChoiceParameter label={d.label} name={d.label} options={CHOICES[key]} value={value} disabled={disabled} onChange={n => set(key, n)} /></div>;
    return <Parameter key={key} definition={d} value={value} animated={!!layer.modulations[key]} readOnly={disabled} onChange={n => set(key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  const [amount, ...rest] = keys, parts = PARTS[amount];
  if (!parts) return <>{keys.map(row)}</>;
  return <>{row(amount)}{depthControlVisible(layer, rest[0]) && <FinishParts key={amount} name={amount === 'pointsAmount' ? 'Point cloud' : 'Neon trails'} parts={parts} row={row} />}</>;
}
