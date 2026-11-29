/**
 * Pixel sort finish: sorts runs of pixels by brightness, hue or saturation into long streaks.
 *
 * This file holds the rules (when the pass runs, which controls apply) and a CPU reference of the sort the shader
 * must match, so they can be tested apart from the GPU.
 */
import type { Layer } from '../shared/types';
import { SORT_KEYS } from '../core/finishing';

export const SORT_SHAPES = ['Across', 'Rays', 'Rings'];
export const SORT_BY = ['Brightness', 'Hue', 'Saturation'];

/** A tiled pattern's source is a tile, not the frame, so it cannot be sorted frame-wide. */
export function supportsSort(layer: Pick<Layer, 'kind'>): boolean {
  return layer.kind !== 'graphic';
}

const amountOn = (layer: Pick<Layer, 'params' | 'modulations'>, key: string) => (layer.params[key] ?? 0) > 0 || !!layer.modulations[key];

export function sortActive(layer: Pick<Layer, 'kind' | 'params' | 'modulations'>): boolean {
  return supportsSort(layer) && amountOn(layer, 'sortAmount');
}

/** Whether a sort control applies, given the layer's other choices. Pixel sort itself is always shown; unknown keys are not. */
export function sortControlVisible(layer: Pick<Layer, 'params' | 'modulations'>, key: string): boolean {
  if (!SORT_KEYS.includes(key)) return false;
  if (key === 'sortAmount') return true;
  if (!amountOn(layer, 'sortAmount')) return false;
  const shape = Math.round(layer.params.sortShape ?? 0);
  if (key === 'sortAngle') return shape === 0;
  if (key === 'sortCentreX' || key === 'sortCentreY') return shape !== 0;
  if (key === 'sortSwingDepth') return amountOn(layer, 'sortSwing');
  return true;
}

/** Whether a sorted value falls in the range, or outside it when inverted. */
export function inRange(value: number, low: number, high: number, invert: boolean): boolean {
  return (value >= low && value <= high) !== invert;
}

/** For each sample, where its run starts. An inactive sample is its own run; long runs restart every `maxRun` samples. */
export function runStarts(active: boolean[], maxRun: number): number[] {
  const max = Math.max(1, Math.floor(maxRun)), out: number[] = [];
  let start = 0;
  for (let i = 0; i < active.length; i++) {
    if (!active[i]) { out.push(i); continue; }
    if (i === 0 || !active[i - 1]) start = i;
    out.push(start + Math.floor((i - start) / max) * max);
  }
  return out;
}

/**
 * CPU reference for one sort line: for each output position, the source index it takes. Each run is sorted by value
 * (ties keep their original order), highest first when reversed; inactive samples stay where they are.
 */
export function sortLine(values: number[], active: boolean[], maxRun: number, reverse: boolean): number[] {
  const starts = runStarts(active, maxRun), out = values.map((_, i) => i);
  for (let i = 0; i < values.length;) {
    let end = i + 1;
    while (end < values.length && starts[end] === starts[i]) end++;
    if (active[i]) {
      const run = out.slice(i, end).sort((a, b) => (reverse ? values[b] - values[a] : values[a] - values[b]) || a - b);
      out.splice(i, end - i, ...run);
    }
    i = end;
  }
  return out;
}

/** The range with its ends moved by a sine of the loop phase: `cycles` whole swings per loop, so the loop closes. */
export function swingRange(low: number, high: number, depth: number, cycles: number, wrapped: number): [number, number] {
  const shift = depth * Math.sin(cycles * wrapped);
  return [low + shift, high + shift];
}

/** Samples per sort line: the frame span in output pixels, capped at 2048 and rounded up to a power of two. */
export function sortLineLength(span: number): number {
  return 2 ** Math.ceil(Math.log2(Math.max(1, Math.min(2048, span))));
}
