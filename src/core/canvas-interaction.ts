import { FINISH_KEYS } from './finishing';
import type { Layer, LayerKind, ParameterDefinition } from '../shared/types';
import { kaleidoscopeHidden, SURFACE_FOLD, visibleParameterDefinitions, type VariationLocks } from './project';
import { sourceViewMatrix } from '../rendering/source-view';

export const TRANSFORM_LIMITS = { position: [-2, 2], scale: [.05, 8] } as const;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Compare only editable values; embedded images can be many megabytes. */
export function sameCanvasValues(a: Layer, b: Layer): boolean {
  return (['x', 'y', 'scale', 'rotation'] as const).every(key => a.transform[key] === b.transform[key]) &&
    Object.keys(a.params).length === Object.keys(b.params).length &&
    Object.entries(a.params).every(([key, value]) => b.params[key] === value);
}

const preferred: Partial<Record<LayerKind, string[]>> = {
  surface: ['warp', 'detail'], sculpture: ['fold', 'twist'], fractal: ['fold', 'twist'],
  oil: ['deformation', 'lensSize'], liquid: ['scale', 'thickness'], scope: ['radius', 'tilt'], super8: ['coverage', 'erosion'], livingink: ['flow', 'warp'],
  relief: ['opening', 'depth'],
  resonance: ['modalBlend', 'radialMix'],
  texturecuts: ['scale', 'cuts'],
  glitchtunnel: ['tunnelZoom', 'glitch'],
  rings: ['ringsHigh', 'prismAmount'],
  fluted: ['fluteWidth', 'paneOpen'],
  soundtunnel: ['soundView', 'soundTilt'],
  louvre: ['totemSize', 'slatLens'],
  strands: ['strandBend', 'strandSpark'],
  lantern: ['lampHeat', 'rodPower'],
  agate: ['agateWobble', 'agateWidth'],
  dotlattice: ['dotSize', 'dotFold'],
  chromablocks: ['barWidth', 'barRows'],
  strata: ['formTurn', 'formNod', 'formBulk', 'formSpread', 'formFold'],
  moire: ['moireDetune', 'moireOffset'],
  solidlight: ['rayTurn', 'rayTilt'],
  cathedral: ['naveSide', 'naveHigh'],
  fracture: ['shardX', 'shardY'],
  iris: ['eyePupil', 'eyeSlit'],
  eventhorizon: ['holeRoll', 'holeTilt'],
  infinity: ['infCut', 'infTilt'],
  ferro: ['ferroReach', 'ferroField'],
  medusa: ['medusaBell', 'medusaTilt'],
  lightning: ['boltSpread', 'boltWidth'],
  swarm: ['swarmFlow', 'swarmTilt'],
  corridor: ['hallAim', 'hallSpeed'],
  voxels: ['voxNear', 'voxTilt'],
  afterimage: ['afterGrow', 'afterClose'],
  creature: ['critSwell', 'critStrange'],
  masks: ['faceStrange', 'faceEnergy'],
  clay: ['claySide', 'clayHigh'],
  paperstage: ['stageSize', 'stageSun'],
  brush: ['strokeWidth', 'strokeDry'],
  dancers: ['danceLag', 'danceBuild'],
  arabesque: ['laceSize', 'laceAmount'],
  blacklight: ['doodleSize', 'doodleDetail'],
  rosettes: ['roseRings', 'roseMix'],
  opfold: ['creaseUneven', 'creaseStripes'],
  kaleidoscope: ['twist', 'lens'],
};

/** Continuous, visible controls only; never rebuild a simulation during a drag. */
export function canvasAxes(layer: Layer, locks: VariationLocks): ParameterDefinition[] {
  const fold = layer.kind === 'surface' && layer.params.style === SURFACE_FOLD;
  let keys = fold ? ['foldX', 'foldY'] : preferred[layer.kind] ?? [];
  if(layer.kind==='livingink'&&layer.params.inkMode===2)keys=['pigment','relief'];
  // With the press on, dragging moves the dome.
  if(layer.kind==='liquid'&&layer.params.press>0)keys=['pressX','pressY'];
  if (layer.kind === 'fractal' && layer.params.style === 1) keys = ['juliaReal', 'juliaImag'];
  if (layer.kind === 'fractal' && layer.params.style === 2) keys = ['boxScale', 'boxRadius'];
  if (layer.kind === 'fractal' && layer.params.style === 3) keys = ['focalX', 'focalY'];
  if (layer.kind === 'graphic') keys = [
    ['waveCount', 'amplitude'], ['coil', 'orbit'], ['roundness', 'tileGap'],
    ['spacing', 'glyphSize'], ['size', 'stretch'],
  ][Math.round(layer.params.style)] ?? [];
  // Finishing and feedback controls act on the finished layer, never as drag axes.
  const hidden = layer.kind === 'kaleidoscope' ? kaleidoscopeHidden(layer.params) : null;
  const available = visibleParameterDefinitions(layer).filter(d => !hidden?.has(d.key) && !FINISH_KEYS.includes(d.key) &&
    d.step !== 1 && !d.preparation && !d.structural && !layer.modulations[d.key] &&
    (d.section === 'Shape' && !locks.structure || keys.includes(d.key) && d.section === 'Material' && !locks.material));
  return [...keys.map(key => available.find(d => d.key === key)), ...(fold ? [] : available)]
    .filter((d, i, all): d is ParameterDefinition => !!d && all.indexOf(d) === i).slice(0, 2);
}

export function shapeFromDrag(base: Layer, axes: ParameterDefinition[], dx: number, dy: number, aspect = 1): Layer {
  const params = { ...base.params };
  if (base.kind === 'surface' && base.params.style === SURFACE_FOLD) {
    // A UV vector has w = 0, so the layer's translation drops out.
    const m = sourceViewMatrix(base.transform, aspect).elements;
    const x = m[0]*dx - m[3]*dy, y = m[1]*dx - m[4]*dy;
    for (const axis of axes) {
      const delta = axis.key === 'foldX' ? x : y;
      const value = base.params[axis.key] + delta;
      params[axis.key] = clamp(value, axis.min, axis.max);
    }
    return { ...base, params };
  }
  axes.forEach((d, i) => {
    // Most of a viewport gives useful travel while preserving the starting look.
    const delta = i === 0 ? dx : -dy;
    if (delta === 0) return;
    const value = base.params[d.key] + delta * (d.max - d.min) * .65;
    params[d.key] = clamp(Number((Math.round(value / d.step) * d.step).toFixed(6)), d.min, d.max);
  });
  return { ...base, params };
}

export function panFromDrag(base: Layer['transform'], dx: number, dy: number): Layer['transform'] {
  const [min, max] = TRANSFORM_LIMITS.position;
  return { ...base, x: clamp(base.x + dx, min, max), y: clamp(base.y + dy, min, max) };
}

/** Scale the layer about the cursor in composition coordinates (Y points down).
 * This is independent of rotation/aspect: translation and the pivot share the
 * compositor's screen coordinate system. Limits may constrain the pivot at edges. */
export function zoomAt(base: Layer['transform'], factor: number, x: number, y: number): Layer['transform'] {
  const scale = clamp(base.scale * factor, ...TRANSFORM_LIMITS.scale);
  const ratio = scale / base.scale, [min, max] = TRANSFORM_LIMITS.position;
  return { ...base, scale, x: clamp(x - (x - base.x) * ratio, min, max), y: clamp(y - (y - base.y) * ratio, min, max) };
}

export function wheelZoomFactor(deltaY: number, deltaMode: number, height: number): number {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? height : 1);
  return Math.exp(-clamp(pixels, -240, 240) * .0025);
}
