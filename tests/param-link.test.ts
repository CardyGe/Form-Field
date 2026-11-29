import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { linkKindOf, linkState } from '../src/ui/param-link';
import { ParamLinks, type ParamLinkApi } from '../src/ui/ParamLink';
import { Parameter } from '../src/ui/LayerControls';
import { linkFor } from '../src/ui/ReactControls';
import { macroDefinitions } from '../src/core/project';

const d = macroDefinitions('surface').find(x => x.step < 1)!;
const noop = () => {};
const api = (inputs: string[]): ParamLinkApi => ({ target: 't', links: inputs.map((i, n) => linkFor(`l${n}`, i, 't', '')), engine: null, onStart: noop, onAdd: noop, onClear: noop });
const row = (provide: ((x: typeof d) => ParamLinkApi | null) | null) =>
  renderToStaticMarkup(createElement(ParamLinks.Provider, { value: provide }, createElement(Parameter, { definition: d, value: d.default, animated: false, onChange: noop, onStart: noop, onEnd: noop })));

test('link kind comes from the input', () => {
  assert.equal(linkKindOf('audio.bass'), 'sound');
  assert.equal(linkKindOf('beat.pulse'), 'beat');
  assert.equal(linkKindOf('tempo.phase'), 'beat');
  assert.equal(linkKindOf('midi.cc.1.7'), 'midi');
});

test('link state: first live link sets the kind, switched-off links count but do not colour', () => {
  assert.deepEqual(linkState([]), { kind: null, count: 0 });
  const off = { ...linkFor('a', 'midi.cc.1.7', 't', ''), on: false };
  assert.deepEqual(linkState([off, linkFor('b', 'audio.level', 't', '')]), { kind: 'sound', count: 2 });
  assert.deepEqual(linkState([off]), { kind: null, count: 1 });
});

test('a row shows ~ only where its provider offers a link, in the kind colour class', () => {
  assert.ok(!row(null).includes('param-link'));
  assert.ok(!row(() => null).includes('param-link'), 'a setting that cannot be linked');
  const free = row(() => api([]));
  assert.ok(free.includes(`aria-label="Link ${d.label}"`) && free.includes('param-link-button"') && !free.includes(' on '));
  const midi = row(() => api(['midi.cc.1.7']));
  assert.ok(midi.includes('param-link-button on midi') && midi.includes('>M<'));
  assert.ok(row(() => api(['audio.bass'])).includes('param-link-button on sound'));
  assert.ok(row(() => api(['beat.pulse'])).includes('param-link-button on beat'));
  // The row keeps its names.
  assert.ok(midi.includes(`aria-label="${d.label}"`) && midi.includes(`aria-label="${d.label} value"`) && midi.includes('has-link'));
});
