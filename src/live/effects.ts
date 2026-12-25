/**
 * Camera's effects: the rack Create and Map use, on whatever Camera shows. One rack for the whole of Camera, so it stays as the
 * look changes. Kept as the settings that differ from rest; the screens and the renderer see it as an ordinary layer.
 */
import { createLayer, readLayerEffects, visibleParameterDefinitions, type LayerEffects } from '../core/project';
import { SLIT_KEYS } from '../core/finishing';
import { isBodySignal } from '../react/signals';
import type { LiveSettings } from './settings';
import type { Layer, ParameterDefinition, Project } from '../shared/types';

/** Which part of the picture they work on. The last two go by how near things are. */
export const EFFECTS_ON = { all: 'Everything', people: 'People', background: 'Background', near: 'Near', far: 'Far' } as const;
export interface LiveEffects extends LayerEffects { on: keyof typeof EFFECTS_ON }

/** The settings travel in one message with the rest of Camera's. */
export const EFFECTS_BUDGET = 24 * 1024;
/** Seconds round which the effects' own motion runs. */
export const EFFECTS_LOOP = 10;

const BASE: Layer = { ...createLayer('image'), id: 'camera', name: 'Camera' };
/** Time redraws its source at earlier moments, which a camera cannot do (the Time Slice look keeps them instead). Datamosh's jump is the same. */
const UNABLE = new Set([...SLIT_KEYS, 'moshJump']);
const REST = Object.fromEntries(visibleParameterDefinitions(BASE).map(d => [d.key, d.default]));

export const defaultEffects = (): LiveEffects => ({ params: {}, on: 'all' });
export const hasEffects = (effects: LiveEffects): boolean => !!effects.rack || Object.keys(effects.params).length > 0;
/** What the effects' own links listen to, apart from the people, who are read where Camera is drawn. */
export const effectInputs = (effects: LiveEffects | undefined): string[] => effects?.links?.filter(l => l.on && !isBodySignal(l.input)).map(l => l.input) ?? [];

/** The colours effects that recolour take: the look's own. */
export function effectsPalette(settings: LiveSettings): readonly string[] {
  const { palette } = settings[settings.look] as { palette?: unknown };
  return Array.isArray(palette) ? palette : settings.palette;
}

export function effectsLayer(effects: LiveEffects, palette: readonly string[]): Layer {
  const { on: _on, params, ...parts } = effects;
  return { ...BASE, ...parts, params: { ...BASE.params, ...params }, modulations: parts.modulations ?? {}, palette: [...palette] };
}
/** The layer's effects as Camera keeps them. Null: more than one message holds. */
export function keepEffects(layer: Layer, on: LiveEffects['on']): LiveEffects | null {
  const effects = readEffects({ ...layer, on });
  return JSON.stringify(effects).length > EFFECTS_BUDGET ? null : effects;
}
export const effectsDefinitions = (layer: Layer): ParameterDefinition[] => visibleParameterDefinitions(layer).filter(d => !UNABLE.has(d.key));

export function readEffects(raw: unknown): LiveEffects {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}, parts = readLayerEffects('image', v);
  for (const key of Object.keys(parts.params)) if (UNABLE.has(key) || parts.params[key] === REST[key]) delete parts.params[key];
  const effects: LiveEffects = { ...parts, on: typeof v.on === 'string' && Object.hasOwn(EFFECTS_ON, v.on) ? v.on as LiveEffects['on'] : 'all' };
  // The screens never keep one this large: the file is damaged.
  return JSON.stringify(effects).length > EFFECTS_BUDGET ? defaultEffects() : effects;
}

/** As the renderer takes it: one layer, looping, at the camera's own values. */
export const effectsProject = (effects: LiveEffects, palette: readonly string[]): Project => ({ schemaVersion: 1, id: 'camera', name: 'Camera', seed: 1, duration: EFFECTS_LOOP, fps: { num: 60, den: 1 },
  width: 1920, height: 1080, background: '#000000', transparent: false, highlights: 'exact', layers: [effectsLayer(effects, palette)] });
