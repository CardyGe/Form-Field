import { NEON_COLOURS, NEON_FLOWS } from '../rendering/neon';
import { POINTS_FORMS, DEPTH_FROM, DEPTH_VIEWS, RASTER_COLOURS, depthControlVisible } from '../rendering/depth';
import { ChoiceParameter, Parameter } from './LayerControls';
import { signalAnimatable } from './SignalSections';
import type { WarpSectionProps } from './WarpSections';

const CHOICES: Record<string, string[]> = { popFrom: DEPTH_FROM, popShow: DEPTH_VIEWS, rasterColour: RASTER_COLOURS, pointsForm: POINTS_FORMS, pointsColour: RASTER_COLOURS, neonFlow: NEON_FLOWS, neonColour: NEON_COLOURS };

/** The controls of Depth, Raster lines, Point cloud, Neon trails or Light rays. */
export function DepthSection({ keys, layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: WarpSectionProps & { keys: string[] }) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  return <>{definitions.filter(d => keys.includes(d.key) && depthControlVisible(layer, d.key)).map(d => {
    const value = layer.params[d.key] ?? d.default, disabled = readOnly?.(d) ?? false;
    if (CHOICES[d.key]) return <div key={d.key} title={d.description}><ChoiceParameter label={d.label} name={d.label} options={CHOICES[d.key]} value={value} disabled={disabled} onChange={n => set(d.key, n)} /></div>;
    return <Parameter key={d.key} definition={d} value={value} animated={!!layer.modulations[d.key]} readOnly={disabled} onChange={n => set(d.key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(d.key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  })}</>;
}
