import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject } from '../src/core/project';
import { knobCc, knobLayout } from '../src/map/knob-layout';
import { createShow, type ShowDocument } from '../src/map/show';
import { MIDIMIX_MAP, midimixInputs } from '../src/morphogen/midimix-map';
import { liveTarget } from '../src/perform/live-dials';
import { createPerformanceSet } from '../src/perform/set';
import { ZONE_COUNT } from '../src/perform/types';
import { performKnobSlots, routeKnob } from '../src/perform/knobs';
import type { Layer } from '../src/shared/types';

const clip = (id: string, sourceId: string) => ({ id, name: id, sourceId, hueOffset: 0, blend: null, audioBand: 'level' as const });
function fixture(): ShowDocument {
  const show = createShow(), set = createPerformanceSet();
  set.clips = [clip('a', 'src-a'), clip('m', 'src-m'), clip('two', 'src-two')];
  set.scenes = [{ id: 's0', name: 'S', cells: ['a', 'm', 'two', ...Array(ZONE_COUNT - 3).fill(null)], includeProtected: false, follow: null }];
  const project = (kinds: Layer['kind'][]) => ({ ...createProject(), layers: kinds.map(createLayer) });
  show.sources = ['a:fractal', 'm:meridian', 'two:surface,sculpture'].map(entry => {
    const [id, kinds] = entry.split(':');
    return { id: `src-${id}`, project: project(kinds.split(',') as Layer['kind'][]), revision: 0, speed: 1 } as ShowDocument['sources'][number];
  });
  return { ...show, performance: set };
}
const stopped = (show: ShowDocument, zone: number) => liveTarget(show, false, { playing: Array(ZONE_COUNT).fill(null) }, null, { row: 0, zone });

test('no clip selected means 24 inert knobs', () => {
  assert.deepEqual(performKnobSlots(null), Array(24).fill(null));
  assert.equal(stopped(fixture(), 7), null, 'an empty cell');
});

test('a selected clip maps its front layer, with Perform\'s filter', () => {
  const show = fixture();
  const fractal = stopped(show, 0)!;
  assert.deepEqual(performKnobSlots(fractal), knobLayout(fractal.layers[0], { layerIndex: 0, perform: true }));
  const two = stopped(show, 2)!;
  assert.equal(performKnobSlots(two).find(slot => slot)!.layer, 1, 'the front layer of a two-layer look, with its own index');
  const meridian = stopped(show, 1)!;
  for (const slot of performKnobSlots(meridian)) assert.ok(!slot || !slot.key.startsWith('safety'), 'no safety setting on a knob');
});

test('only the MIDImix port moves a setting, and Morphogen mode keeps its knobs', () => {
  const slots = performKnobSlots(stopped(fixture(), 0));
  const first = slots.find(slot => slot)!;
  assert.equal(routeKnob(true, first.cc, slots, false), first);
  assert.equal(routeKnob(false, first.cc, slots, false), undefined, 'another controller sending the same CC does nothing');
  assert.equal(routeKnob(true, 19, slots, false), undefined, 'a fader is not a knob');
  const taken = new Set(midimixInputs(MIDIMIX_MAP).filter(name => name.startsWith('midi.cc.1.')).map(name => Number(name.slice(10))));
  for (const slot of slots) if (slot) assert.equal(routeKnob(true, slot.cc, slots, true) === undefined, taken.has(knobCc(slot.knob)));
});

test('Perform leaves a knob alone when a link or trigger listens to it, or a link or animation drives its setting', async () => {
  const { linkFor } = await import('../src/ui/ReactControls');
  const show = fixture(), target = stopped(show, 0)!;
  const base = performKnobSlots(target, show), first = base.find(slot => slot)!;
  const listening = { ...show, links: [linkFor('x', `midi.cc.1.${first.cc}`, 'shape.s.brightness', '')] };
  assert.equal(performKnobSlots(target, listening)[first.knob], null, 'a knob a link listens to is that link\'s, not the look\'s');
  const driven = { ...show, links: [{ ...linkFor('y', 'audio.level', `source.${target.sourceId}.param.${first.layer}.${first.key}`, ''), mode: 'control' as const }] };
  const after = performKnobSlots(target, driven);
  assert.equal(after[first.knob], null);
  after.forEach((slot, knob) => { if (knob !== first.knob) assert.equal(slot?.key ?? null, base[knob]?.key ?? null); });
});

test('a look with no visible layer gives 24 inert knobs, as on Map', () => {
  const target = stopped(fixture(), 0)!;
  const hidden = { ...target, layers: target.layers.map(layer => ({ ...layer, visible: false })) };
  assert.deepEqual(performKnobSlots(hidden), Array(24).fill(null));
});
