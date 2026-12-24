import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer, createProject, validateProject, visibleParameterDefinitions } from '../src/core/project';
import { MOSH_KEYS } from '../src/core/finishing';
import { layerTileBlocker } from '../src/core/tile-edges';
import { feedbackActive } from '../src/rendering/feedback';
import { moshActive, moshBegins, moshHealed, moshKey, supportsMosh } from '../src/rendering/datamosh';

test('datamosh is off by default and older projects migrate without it', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.equal(moshActive(layer), false); for (const key of MOSH_KEYS) delete layer.params[key]; }
  assert.equal(validateProject(JSON.parse(JSON.stringify(project))).layers[0].params.moshAmount, 0);
});
test('whole pictures split the loop into runs that cover it exactly', () => {
  for (const [total, runs] of [[300, 4], [301, 7], [5, 16], [600, 1]] as const) {
    let last = Infinity, starts = 0;
    for (let frame = 0; frame < total; frame++) {
      const { since, span } = moshKey(frame, total, runs);
      assert.ok(since < span && since <= frame);
      if (since === 0) { starts++; assert.ok(last === Infinity || last === moshKey(frame - 1, total, runs).span - 1); } else assert.equal(since, last + 1);
      last = since;
    }
    assert.equal(moshKey(0, total, runs).since, 0, 'the loop starts on a whole picture, so its end never leaks into it');
    assert.equal(starts, Math.min(total, runs));
  }
});
test('a clock in long strides still starts each run, and a small step back does not', () => {
  const at = (frame: number, runs: number) => ({ frame, ...moshKey(frame, 300, runs) });
  assert.ok(moshBegins(at(70, 4), at(85, 4), 300), 'passed the whole picture at 75');
  assert.ok(moshBegins(at(290, 1), at(15, 1), 300), 'one run per loop starts again as the loop wraps');
  assert.ok(!moshBegins(at(85, 4), at(100, 4), 300)); assert.ok(!moshBegins(at(100, 1), at(97, 1), 300));
});
test('healing waits, then rises to the end of the run; none leaves the run broken', () => {
  assert.equal(moshHealed(50, 100, .2), 0); assert.equal(moshHealed(90, 100, .2), .5); assert.equal(moshHealed(100, 100, .2), 1);
  assert.equal(moshHealed(99, 100, 0), 0);
});
test('it takes the layers Feedback takes, keeps their history, and says why it cannot tile', () => {
  const layer = createLayer('surface'), meridian = createLayer('meridian');
  layer.params.moshAmount = meridian.params.moshAmount = 1;
  assert.ok(moshActive(layer) && feedbackActive(layer));
  assert.ok(!supportsMosh(meridian) && !feedbackActive(meridian));
  assert.equal(visibleParameterDefinitions(meridian).some(d => MOSH_KEYS.includes(d.key)), false);
  assert.match(layerTileBlocker(layer) ?? '', /Datamosh can't use Tile Edges/);
});
