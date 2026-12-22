import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoverage, stallAssessment } from '../scripts/perform-soak-coverage.mjs';

test('repeat landings cannot replace missing scenes or reset a continuous dwell', () => {
  const c = createCoverage(3, 100);
  c.start(0); c.land(0, 0); c.land(0, 50); c.land(1, 100); c.land(0, 200);
  const e = c.snapshot(500)[0];
  assert.deepEqual(e.covered, [0, 1]); assert.deepEqual(e.missing, [2]);
  assert.equal(e.firstPassEndsAt, null);
});
test('skipped and short dwell scenes remain missing', () => {
  const c = createCoverage(3, 100);
  c.start(0); c.land(0, 0); c.land(1, 99); c.land(2, 199);
  assert.deepEqual(c.snapshot(299)[0].missing, [0]);
});
test('restart cannot combine coverage across epochs', () => {
  const c = createCoverage(2, 100);
  c.start(0); c.land(0, 0); c.end(100); c.start(200); c.land(1, 200);
  const epochs = c.snapshot(500);
  assert.deepEqual(epochs.map(e => e.missing), [[1], [0]]);
  const a = stallAssessment(epochs, []);
  assert.equal(a.firstPassStallsWithinLimit, null); assert.equal(a.noStallsAfterFirstPass, null);
});
test('full pass needs dwell on final scene and positive post-pass observation', () => {
  const c = createCoverage(2, 100);
  c.start(0); c.land(0, 0); c.land(1, 100);
  assert.equal(c.snapshot(199)[0].firstPassEndsAt, null);
  assert.equal(stallAssessment(c.snapshot(200), []).noStallsAfterFirstPass, null);
  const epochs = c.snapshot(300);
  assert.equal(epochs[0].postPassObservationMs, 100);
  assert.equal(stallAssessment(epochs, []).noStallsAfterFirstPass, true);
  assert.equal(stallAssessment(epochs, [{ lifecycle: 'scene', firstPass: false, ms: 250 }]).noStallsAfterFirstPass, false);
  assert.equal(stallAssessment(epochs, [{ lifecycle: 'scene', firstPass: true, ms: 501 }]).firstPassStallsWithinLimit, false);
});
test('short runs and lifecycle stalls do not silently pass required coverage', () => {
  const c = createCoverage(8, 15000); c.start(0); c.land(4, 0);
  const a = stallAssessment(c.snapshot(25000), [{ lifecycle: 'end', ms: 800 }]);
  assert.equal(a.firstPassStallsWithinLimit, null); assert.equal(a.noStallsAfterFirstPass, null);
  assert.equal(Object.values({ coverage: a.firstPassStallsWithinLimit }).every(v => v === true), false);
});
test('all eight scenes must dwell, and ended epochs stop accruing observation', () => {
  const c = createCoverage(8, 100); c.start(0);
  for (let row = 0; row < 8; row++) c.land(row, row * 100);
  assert.equal(c.snapshot(799)[0].firstPassEndsAt, null);
  c.end(900);
  assert.equal(c.snapshot(2000)[0].postPassObservationMs, 100);
});
test('partial transition cannot accrue old-scene dwell', () => {
  const c = createCoverage(2, 100); c.start(0); c.land(0, 0);
  c.land(null, 90); c.land(1, 200);
  assert.deepEqual(c.snapshot(300)[0].missing, [0]);
});
test('lifecycle stalls retain the same limits while attribution is separate', () => {
  const epochs = [{ firstPassEndsAt: 100, postPassObservationMs: 100 }];
  assert.equal(stallAssessment(epochs, [{ lifecycle: 'start', firstPass: true, ms: 501 }]).firstPassStallsWithinLimit, false);
  assert.equal(stallAssessment(epochs, [{ lifecycle: 'end', firstPass: false, ms: 250 }]).noStallsAfterFirstPass, false);
});
