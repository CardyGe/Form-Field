/** Which settings sound, the beat or MIDI may move: the same rule for a show's links and a layer's own. */
import { MERIDIAN_UNLINKED } from '../meridian/parameters';
import { MORPH_CHOICES } from '../morphogen/studio';
import type { Layer, ParameterDefinition } from '../shared/types';
import { ORBIT_CHOICES } from './orbital';
import { scopeParameterVisible, surfaceParameterVisible } from './project';

export function canLinkParameter(layer: Layer, key: string): boolean {
  // A link would jump the lines, or lift the cap that Safety sets.
  if (key === 'strataFlow' || key === 'strataColourFlow' || key === 'strataSafety') return false;
  if (layer.kind === 'orbital') return !(key in ORBIT_CHOICES) && !['orbitRecall', 'orbitCount', 'orbitArms', 'orbitTurns', 'orbitCycles', 'orbitBackgroundCycles', 'orbitColourCycles'].includes(key);
  if (layer.kind === 'surface' && ['foldDirection', 'foldShape', 'foldPath', 'foldPathCycles', 'foldMorphBeat', 'foldMorphTime', 'foldMorphHold', 'foldMorphAngle'].includes(key)) return false;
  if (layer.kind === 'meridian') return !MERIDIAN_UNLINKED.includes(key);
  // A sound link on a choice would jump between flow types, forms or palettes, and Quality restarts the solver ladder.
  if (layer.kind === 'morphogen') return !(key in MORPH_CHOICES);
  return layer.kind !== 'scope' || key !== 'scopeMode' && key !== 'emberPhrases';
}

/** A link for an inactive family stays in the show until that family is used again. */
export function activeParameterLink(layer: Layer, key: string): boolean {
  return canLinkParameter(layer, key) && (layer.kind !== 'scope' || scopeParameterVisible(layer.params, key))
    && (layer.kind !== 'surface' || surfaceParameterVisible(layer.params, key));
}

/** Whether a setting can follow sound: preparation settings, the seed and whole-number choices only change by restarting. */
export function reactable(d: Pick<ParameterDefinition, 'key' | 'step' | 'preparation'>): { ok: true } | { ok: false; why: 'restarts' } {
  if (d.key === 'moveRecall') return { ok: true }; // A pad choosing a slot: it never restarts anything.
  return d.preparation || d.key === 'seed' || d.step >= 1 ? { ok: false, why: 'restarts' } : { ok: true };
}

