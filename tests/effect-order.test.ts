import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, validateProject, applyFinish, parameterDefinitions } from '../src/core/project';
import { KIND_LABELS } from '../src/core/library';
import { CHAIN, FIRST_EFFECTS, chainOrder, withOrder } from '../src/core/effect-order';
import { needsPrepare } from '../src/map/playout';
import { effectRuns } from '../src/rendering/effect-chain';
import { EXTRAS } from '../src/rendering/extras';
import { FINISH_EFFECTS, addFinishEffect, copyFinishEffects, finishRackEffects, moveFinishEffect, pasteFinishEffects, removeFinishEffect, resetFinishEffect, toggleFinishEffect } from '../src/ui/finish-rack';
import type { Layer } from '../src/shared/types';

const effect = (id: string) => FINISH_EFFECTS.find(item => item.id === id)!;
const defs = (layer: Layer) => parameterDefinitions(layer.kind);
const rack = (layer: Layer) => finishRackEffects(layer, defs(layer)).map(e => e.id);
const withOn = (ids: string[], kind: Layer['kind'] = 'fractal') => ids.reduce((l, id) => toggleFinishEffect(l, effect(id), defs(l)), createLayer(kind));
const move = (layer: Layer, id: string, to: string) => moveFinishEffect(layer, id, to, defs(layer));
/** What each run draws: the amounts it leaves up. */
const drawn = (layer: Layer) => effectRuns(layer)?.map(run => { const own = run.only(layer); return CHAIN.filter(id => Object.keys(effect(id).power).some(key => own.params[key] !== 0)); });

test('every effect has one place in the chain, and the extras keep the order their pass draws them in', () => {
  assert.deepEqual([...CHAIN, ...FIRST_EFFECTS].sort(), FINISH_EFFECTS.map(e => e.id).sort());
  const extras = EXTRAS.map(e => e.id as string);
  assert.deepEqual(CHAIN.filter(id => extras.includes(id)), [...EXTRAS.filter(e => !e.late), ...EXTRAS.filter(e => e.late)].map(e => e.id));
});

test('a layer nobody rearranged has no order and is drawn in one trip', () => {
  // Nor does any instrument count as rearranged by its own resting settings.
  for (const kind of Object.keys(KIND_LABELS) as Layer['kind'][]) assert.equal(effectRuns({ ...createLayer(kind), order: [...CHAIN].reverse() }), null, kind);
  assert.equal(effectRuns(withOn(['sort', 'mirror', 'glow', 'crt'])), null);
  // Listed as they work, not as the library groups them.
  assert.deepEqual(rack(withOn(['crt', 'feedback', 'sort', 'mirror'])), ['feedback', 'mirror', 'sort', 'crt']);
});

test('a move takes the other effect\'s place, and moving back leaves nothing behind', () => {
  const layer = withOn(['mirror', 'sort', 'crt']), down = move(layer, 'mirror', 'crt');
  assert.deepEqual(rack(down), ['sort', 'crt', 'mirror']);
  assert.deepEqual(drawn(down), [['sort', 'crt'], ['mirror']]);
  const up = move(layer, 'crt', 'mirror');
  assert.deepEqual(rack(up), ['crt', 'mirror', 'sort']);
  assert.deepEqual(move(move(up, 'crt', 'mirror'), 'crt', 'sort'), layer);
  // Those that replay the layer stay first.
  const timed = withOn(['feedback', 'mirror', 'sort']);
  assert.equal(move(timed, 'mirror', 'feedback'), timed); assert.equal(move(timed, 'feedback', 'mirror'), timed);
});

test('only an effect that is doing something splits the chain', () => {
  const layer = move(withOn(['mirror', 'sort', 'crt']), 'crt', 'mirror');
  assert.equal(effectRuns(layer)!.length, 2);
  const off = toggleFinishEffect(layer, effect('crt'), defs(layer));
  assert.equal(effectRuns(off), null);
  assert.deepEqual(rack(off), ['crt', 'mirror', 'sort'], 'It keeps its place while it is off.');
  // Its amount follows a sound: it may come up at any moment.
  const linked = { ...off, links: [{ id: 'a', target: 'crtAmount', input: 'bass', on: true }] } as unknown as Layer;
  assert.equal(effectRuns(linked)!.length, 2);
  assert.equal(effectRuns(linked)![1].only(linked).links!.length, 0, 'The second run does not hear of it.');
  // Colour, Tone and Colour balance have no amount: they rest at their neutral settings.
  let graded: Layer = { ...withOn(['sort']), params: { ...withOn(['sort']).params, saturation: 0 } };
  graded = move(graded, 'colour', 'sort');
  const [first, second] = effectRuns(graded)!;
  assert.deepEqual([first.composited, first.only(graded).params.saturation, first.only(graded).params.sortAmount], [true, 0, 0]);
  assert.deepEqual([second.composited, second.only(graded).params.saturation, second.only(graded).params.sortAmount], [false, 1, 1]);
});

test('fading an effect in never changes how the others are cut', () => {
  const layer = { ...withOn(['flat', 'glow']), order: ['flat', 'mirror', 'glow'] }, on = toggleFinishEffect(layer, effect('mirror'), defs(layer));
  assert.deepEqual(drawn(layer), [['flat'], ['glow']]);
  assert.deepEqual(drawn(on), [['flat'], ['mirror', 'glow']]);
});

test('the Strata instrument draws its own lines before anything but a warp', () => {
  const layer = withOn(['mirror', 'sort', 'crt'], 'strata'), lines = (order: string[]) => effectRuns({ ...layer, order })!.map(run => run.strata);
  assert.deepEqual(lines(['sort', 'mirror', 'crt']), [true, false]);
  assert.deepEqual(lines(['mirror', 'crt', 'sort']), [true, false]);
  assert.deepEqual(drawn({ ...layer, order: ['mirror', 'crt', 'sort'] })![0].slice(0, 2), ['mirror', 'crt']);
});

test('an effect added later finds the place that suits its usual neighbours', () => {
  assert.deepEqual(chainOrder({}), CHAIN);
  const layer = { order: ['sort', 'warp'] }, chain = chainOrder(layer);
  assert.deepEqual([...chain].sort(), [...CHAIN].sort());
  const at = (id: string) => chain.indexOf(id);
  assert.ok(at('sort') < at('warp') && at('crt') > at('warp') && at('glow') === chain.length - 1 && at('lumaWarp') === 0);
  const added = addFinishEffect(move(withOn(['warp', 'sort']), 'sort', 'warp'), effect('glow'), defs(createLayer('fractal')));
  assert.deepEqual(rack(added), ['sort', 'warp', 'glow']);
});

test('the order survives a reset and a copy; removing an effect gives up its place', () => {
  const layer = move(withOn(['mirror', 'sort', 'crt']), 'crt', 'mirror'), crt = effect('crt');
  assert.deepEqual(rack(resetFinishEffect(layer, crt, defs(layer))), ['crt', 'mirror', 'sort']);
  const gone = removeFinishEffect(layer, crt, defs(layer));
  assert.equal(gone.order, undefined);
  const copied = copyFinishEffects(layer, finishRackEffects(layer, defs(layer))), to = withOn(['glow'], 'sculpture');
  const pasted = pasteFinishEffects(to, copied, defs(to));
  assert.deepEqual(rack(pasted), ['crt', 'mirror', 'sort', 'glow']);
  // One effect pasted over itself stays where it was.
  assert.deepEqual(rack(pasteFinishEffects(layer, copied.slice(0, 1), defs(layer))), rack(layer));
  assert.equal(applyFinish(layer, 'finish-none').order, undefined);
});

test('the order is saved, a damaged one never stops a project opening, and changing it never restarts a clip', () => {
  const project = createProject(), layer = move(withOn(['mirror', 'sort', 'crt']), 'crt', 'mirror');
  project.layers = [layer];
  assert.deepEqual(validateProject(JSON.parse(JSON.stringify(project))).layers[0].order, ['crt', 'mirror', 'sort']);
  const read = (order: unknown) => validateProject({ ...project, layers: [{ ...layer, order }] }).layers[0].order;
  assert.deepEqual(read(['crt', 'crt', 'nope', 4, null, 'time', 'mirror']), ['crt', 'mirror']);
  for (const order of ['x', null, {}, [], ['mirror', 'crt'], ['crt']]) assert.equal(read(order), undefined);
  assert.equal(needsPrepare(project, { ...project, layers: [withOrder(layer, [])] }), false);
  assert.equal(needsPrepare(project, { ...project, layers: [move(layer, 'sort', 'crt')] }), false);
});
