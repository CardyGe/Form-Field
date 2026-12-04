import assert from 'node:assert/strict';
import test from 'node:test';
import { createLayer } from '../src/core/project';
import { MIDIMIX_MAP, midimixInputs } from '../src/morphogen/midimix-map';
import { knobCc, knobLayout } from '../src/map/knob-layout';
import { activeMapMidiFinish, isMorphogenCc, knobsIdleNote, mapMidiBindings, mapMidiLayer, MapMidiPickup, withoutMorphogen } from '../src/map/midimix';
import { createShow } from '../src/map/show';
import { linkFor } from '../src/ui/ReactControls';

test('Map chooses a few high-impact controls for the focused look and its existing finish', () => {
  const show = createShow();
  const fractal = createLayer('fractal'), sculpture = createLayer('sculpture');
  const keys = (layer: typeof fractal, finish?: string) => Object.fromEntries(
    mapMidiBindings(show, 'shape', 'source', 0, layer, finish).map(binding => [binding.cc, binding.key]),
  );
  const expected = Object.fromEntries(knobLayout(fractal, { layerIndex: 0 }).filter(slot => slot).map(slot => [slot!.cc, slot!.key]));
  assert.deepEqual(keys(fractal), { ...expected, 19: 'brightness', 23: 'softEdge' });
  assert.ok(Object.keys(expected).length > 8, 'all the knobs are in use, not just two strips');
  assert.equal(keys(sculpture)[knobCc(0)], 'zoom', 'row 1 starts with the first pin');
  fractal.params.printMix = 1;
  const finish = activeMapMidiFinish(fractal);
  assert.equal(keys(fractal, finish)[knobCc(16)], 'printMix');
  fractal.params.printMix = 0;
  assert.equal(keys(fractal, finish)[knobCc(16)], 'printMix', 'the selected finish remains playable after turning it all the way down');
  assert.equal(mapMidiLayer([fractal, sculpture], undefined), 1);
  assert.equal(mapMidiLayer([fractal, sculpture], fractal.id), 0);
  sculpture.visible = false;
  assert.equal(mapMidiLayer([fractal, sculpture], undefined), 0);
  assert.deepEqual(keys(sculpture), { 19: 'brightness', 23: 'softEdge' });
});

test('Map preserves explicit MIDI assignments and parameters controlled by a link or by animation', () => {
  const show = createShow(), layer = createLayer('surface');
  show.links.push(linkFor('explicit', 'midi.cc.1.18', 'shape.shape.brightness', ''));
  show.links.push({ ...linkFor('override', 'audio.level', 'source.source.param.0.warp', ''), mode: 'control' });
  layer.modulations.scale = { kind: 'sine', cycles: 1, phase: 0, amount: 1, points: [] };
  const bindings = mapMidiBindings(show, 'shape', 'source', 0, layer);
  assert.ok(!bindings.some(binding => binding.cc === 18 || binding.key === 'warp' || binding.key === 'scale'));
  assert.ok(bindings.some(binding => binding.key === 'glowMix'));
  const plain = mapMidiBindings(createShow(), 'shape', 'source', 0, createLayer('surface'));
  const scale = plain.find(binding => binding.key === 'scale')!;
  assert.ok(scale, 'scale has a knob without the animation');
  for (const binding of bindings) if (binding.cc !== 18) assert.equal(plain.find(other => other.key === binding.key)?.cc, binding.cc, `${binding.key} did not move`);
});

test('Map waits for pickup after selection, reconnect, or an on-screen edit', () => {
  const pickup = new MapMidiPickup();
  const brightness = mapMidiBindings(createShow(), 'shape', null, 0).find(binding => binding.key === 'brightness')!;
  assert.equal(pickup.move(brightness, 0, 1), undefined);
  assert.equal(pickup.move(brightness, .3, 1), undefined);
  assert.equal(pickup.move(brightness, .6, 1), 1.2);
  assert.equal(pickup.move(brightness, .75, 1.2), 1.5);
  assert.equal(pickup.move(brightness, .8, .5), undefined, 'an on-screen edit disengages the fader');
  pickup.reset();
  assert.equal(pickup.move(brightness, 64 / 127, 1), undefined, 'a nearby initial report arms pickup without writing an edit');
  assert.equal(pickup.move(brightness, 64 / 127, 1), undefined);
  assert.equal(pickup.move(brightness, .75, 1), 1.5);
});

test('while Morphogen mode plays, Map gives up only the knobs Morphogen uses and keeps its faders', () => {
  const bindings = mapMidiBindings(createShow(), 'shape', 'source', 0, createLayer('fractal'));
  assert.deepEqual(withoutMorphogen(bindings, false), bindings);
  const taken = new Set(midimixInputs(MIDIMIX_MAP).filter(name => name.startsWith('midi.cc.1.')).map(name => Number(name.slice(10))));
  const kept = withoutMorphogen(bindings, true).map(binding => binding.cc);
  assert.deepEqual(kept, bindings.map(binding => binding.cc).filter(cc => !taken.has(cc)));
  assert.ok(kept.includes(19) && kept.includes(23), 'both faders stay');
  assert.ok(kept.length > 2, 'the other knobs stay');
});

test('a caught knob that Morphogen mode takes is forgotten, so it cannot jump the setting when the mode ends', () => {
  const pickup = new MapMidiPickup(), binding = { cc: 16, control: 'k', label: 'k', kind: 'param' as const, key: 'warp', min: 0, max: 1, step: .01 };
  assert.equal(pickup.move(binding, 0, .5), undefined);
  assert.equal(pickup.move(binding, .5, .5), undefined);
  assert.equal(pickup.caught(16), true);
  pickup.forget(16);
  assert.equal(pickup.caught(16), undefined);
  assert.equal(pickup.move(binding, 1, .5), undefined, 'a far turn after forgetting has to be caught again');
  assert.ok(isMorphogenCc(16) && !isMorphogenCc(19));
});

test('the overlay is told when the knobs are not playing anything', () => {
  assert.equal(knobsIdleNote({ running: false, screenOpen: false, preview: false, learning: false }), null);
  assert.match(knobsIdleNote({ running: true, screenOpen: false, preview: false, learning: false })!, /Perform/);
  assert.match(knobsIdleNote({ running: false, screenOpen: true, preview: false, learning: false })!, /Perform/);
  assert.ok(knobsIdleNote({ running: false, screenOpen: false, preview: true, learning: false }));
  assert.ok(knobsIdleNote({ running: false, screenOpen: false, preview: false, learning: true }));
});

test('a knob that has not caught its setting is told which way to turn', () => {
  const pickup = new MapMidiPickup(), binding = { cc: 20, control: 'k', label: 'k', kind: 'param' as const, key: 'warp', min: 0, max: 1, step: .01 };
  assert.equal(pickup.direction(binding, .5), undefined, 'untouched: nothing known about the knob');
  pickup.move(binding, .1, .5);
  assert.equal(pickup.direction(binding, .5), 'up');
  const high = new MapMidiPickup();
  high.move(binding, .9, .5);
  assert.equal(high.direction(binding, .5), 'down');
  high.move(binding, .5, .5);
  assert.equal(high.direction(binding, .5), undefined, 'caught: no hint');
});
