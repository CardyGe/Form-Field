import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { DEPTH_ALL_KEYS, POP_PARAMETERS, RASTER_PARAMETERS, RAY_PARAMETERS } from '../src/core/finishing';
import { layerTileBlocker } from '../src/core/tile-edges';
import { depthControlVisible, popActive, popView, rasterActive, rasterShift, raysActive } from '../src/rendering/depth';

test('depth, raster lines and light rays are off by default and older projects migrate without them', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.ok(!popActive(layer) && !rasterActive(layer) && !raysActive(layer)); for (const key of DEPTH_ALL_KEYS) delete layer.params[key]; }
  const { params } = validateProject(JSON.parse(JSON.stringify(project))).layers[0];
  for (const d of [...POP_PARAMETERS, ...RASTER_PARAMETERS, ...RAY_PARAMETERS]) assert.equal(params[d.key], d.default, d.key);
});
test('the sway and the scroll meet themselves at the end of the loop', () => {
  for (const popTurns of [-8, 0, 1, 3]) popView({ popTurns, popSway: 1, popTiltX: .2 }, 0).forEach((n, i) => assert.ok(Math.abs(n - popView({ popTurns, popSway: 1, popTiltX: .2 }, Math.PI * 2)[i]) < 1e-9));
  for (const lines of [-120, -1, 0, 7]) { const end = rasterShift(lines, Math.PI * 2 - 1e-9); assert.ok(Math.min(end, 1 - end) < 1e-6); assert.ok(rasterShift(lines, 1) >= 0 && rasterShift(lines, 1) < 1); }
});
test('only the amounts show while an effect is off, and never on graphic layers', () => {
  const layer = createLayer('surface'), graphic = createLayer('graphic');
  assert.deepEqual(DEPTH_ALL_KEYS.filter(key => depthControlVisible(layer, key)), ['popAmount', 'rasterAmount', 'rayAmount']);
  layer.params.popAmount = 1; layer.params.popSway = 0;
  assert.ok(depthControlVisible(layer, 'popSoft') && !depthControlVisible(layer, 'popTurns') && !depthControlVisible(layer, 'rasterLines'));
  graphic.params.popAmount = 1;
  assert.ok(!popActive(graphic)); assert.equal(visibleParameterDefinitions(graphic).some(d => DEPTH_ALL_KEYS.includes(d.key)), false);
});
test('a layer using one cannot tile, naming the effect', () => {
  for (const [key, name] of [['popAmount', 'Depth'], ['rasterAmount', 'Raster lines'], ['rayAmount', 'Light rays']]) {
    const layer = createLayer('surface'); layer.params[key] = 1;
    assert.match(layerTileBlocker(layer) ?? '', new RegExp(name + " can't use Tile Edges"));
  }
});
