import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LayerShapeControls } from '../src/ui/LayerControls';
import { applyPreset, createLayer, parameterDefinitions, PRESETS } from '../src/core/project';
import type { Layer } from '../src/shared/types';

const noop = () => {};
const draw = (layer: Layer) => renderToStaticMarkup(createElement(LayerShapeControls, {
  layer, edit: noop, onAnimateKey: noop, onStart: noop, onEnd: noop, seed: 1, duration: 8, width: 1920, height: 1080, notify: noop, oilFine: true, setOilFine: noop,
} as unknown as Parameters<typeof LayerShapeControls>[0]));

test('the settings panel draws for every look, with every setting at both ends and every choice picked', () => {
  const failed = new Set<string>(), kinds = new Set(PRESETS.map(p => p.kind));
  const tryDraw = (layer: Layer, what: string) => { try { draw(layer); } catch (error) { failed.add(`${layer.kind} ${what}: ${(error as Error).message}`); } };
  for (const p of PRESETS) tryDraw(applyPreset(createLayer(p.kind), p.id), p.id);
  // A control can hide others, and a panel that still asks for a hidden one takes the whole window down.
  // Settings every kind has (the finishing effects) are tried on the first kind only.
  const keys = [...kinds].map(kind => new Set(parameterDefinitions(kind).map(d => d.key)));
  for (const [i, kind] of [...kinds].entries()) {
    const base = createLayer(kind);
    for (const d of parameterDefinitions(kind)) {
      if (i > 0 && keys.every(own => own.has(d.key))) continue;
      const values = d.step === 1 && d.max - d.min <= 12 ? Array.from({ length: d.max - d.min + 1 }, (_, n) => d.min + n) : [d.min, d.max];
      for (const value of values) tryDraw({ ...base, params: { ...base.params, [d.key]: value } }, `${d.key}=${value}`);
    }
  }
  assert.deepEqual([...failed], []);
});
