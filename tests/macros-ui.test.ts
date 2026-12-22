import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MacroBar } from '../src/ui/MacroBar';
import { MacroPins, Parameter } from '../src/ui/LayerControls';
import { createLayer, macroDefinitions, visibleParameterDefinitions } from '../src/core/project';
import { pinMacro, storeSnapshot } from '../src/core/macros';
import { DEFAULT_PINS } from '../src/core/default-pins';

const noop = () => {};
const d = macroDefinitions('surface').find(x => x.step < 1)!;
const row = (pins: { pinned: ReadonlySet<string>; pinnable: ReadonlySet<string>; max: number; toggle: (k: string) => void } | null) =>
  renderToStaticMarkup(createElement(MacroPins.Provider, { value: pins }, createElement(Parameter, { definition: d, value: d.default, animated: false, onChange: noop, onStart: noop, onEnd: noop })));
const pins = (pinned: string[], max = 16) => ({ pinned: new Set(pinned), pinnable: new Set([d.key]), max, toggle: noop });

test('a parameter row shows a pin only inside a macro provider, with the pin state in its name', () => {
  assert.ok(!row(null).includes('macro-pin'));
  assert.ok(!row({ ...pins([]), pinnable: new Set() }).includes('macro-pin'), 'not a control of this layer');
  const off = row(pins([]));
  assert.match(off, new RegExp(`aria-label="Pin ${d.label} to macros"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*aria-label="Pin ${d.label} to macros"`));
  const on = row(pins([d.key]));
  assert.ok(on.includes(`aria-label="Unpin ${d.label}"`) && on.includes('aria-pressed="true"') && on.includes('macro-pin on'));
  assert.ok(row(pins([], 0)).includes('disabled'), 'a full bar cannot take another pin');
  // The row itself is unchanged: same slider name and value box.
  for (const html of [off, on, row(null)]) assert.ok(html.includes(`aria-label="${d.label}"`) && html.includes(`aria-label="${d.label} value"`));
});

test('the macro bar shows one line when nothing is pinned, the defaults on a new layer, and dials with snapshots when something is', () => {
  const bar = (layer: ReturnType<typeof createLayer>) => renderToStaticMarkup(createElement(MacroBar, { layer, edit: noop, onStart: noop, onEnd: noop }));
  const empty = bar({ ...createLayer('surface'), macros: { pins: [] } });
  assert.ok(empty.includes('Pin a control to play it here.') && empty.includes('0 of 16') && !empty.includes('role="slider"'));
  assert.equal(bar(createLayer('surface')).match(/role="slider"/g)?.length, DEFAULT_PINS.surface.length, 'a new layer starts with its default dials');
  const defaults = bar(createLayer('surface'));
  assert.ok(!defaults.includes('Snapshot A') && !defaults.includes('Randomise'), 'default dials alone: no snapshots or randomise yet');
  const folded = renderToStaticMarkup(createElement(MacroBar, { layer: createLayer('surface'), edit: noop, onStart: noop, onEnd: noop, fold: true }));
  assert.ok(folded.startsWith('<details') && !/<details[^>]*\sopen/.test(folded), 'in Create the default dials sit in a closed fold');
  assert.ok(/<details[^>]*\sopen/.test(defaults), 'unfolded elsewhere (the Perform side panel)');
  let layer: ReturnType<typeof createLayer> = { ...createLayer('surface'), macros: { pins: [] } };
  const visible = new Set(visibleParameterDefinitions(layer).map(x => x.key));
  for (const x of macroDefinitions('surface').filter(x => visible.has(x.key)).slice(0, 9)) layer = pinMacro(layer, x.key);
  layer = storeSnapshot(layer, 'B');
  const html = bar(layer);
  assert.equal(html.match(/role="slider"/g)?.length, 9);
  assert.ok(html.includes('9 of 16'));
  for (const s of ['A', 'B', 'C', 'D']) assert.ok(html.includes(`aria-label="Snapshot ${s}"`));
  assert.ok(html.includes('aria-label="Snapshot B" aria-description="Stored"') || /Snapshot B"[^>]*aria-description="Stored"/.test(html));
  assert.ok(/Snapshot A"[^>]*aria-description="Empty"/.test(html));
  assert.ok(html.includes('Randomise') && html.includes('Undo random') && /disabled=""[^>]*>Undo random/.test(html));
});

test('a saved hidden macro remains stored without a dead dial in the bar', () => {
  const layer = createLayer('surface');
  const visible = new Set(visibleParameterDefinitions(layer).map(x => x.key));
  const hidden = macroDefinitions('surface').find(x => !visible.has(x.key))!;
  const pinned = pinMacro({ ...layer, macros: { pins: [] } }, hidden.key);
  const html = renderToStaticMarkup(createElement(MacroBar, { layer: pinned, edit: noop, onStart: noop, onEnd: noop }));
  assert.deepEqual(pinned.macros?.pins, [hidden.key]);
  assert.ok(!html.includes('role="slider"'));
  assert.ok(html.includes('1 of 16') && html.includes('Snapshot A'), 'the bar stays the maker\'s own, and the count is of what is pinned');
});
