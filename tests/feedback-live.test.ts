import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayer } from '../src/core/project';
import { phaseAtFrame } from '../src/core/timeline';
import { frameAtPhase } from '../src/rendering/feedback';
import { StudioRenderer } from '../src/rendering/StudioRenderer';
import type { Layer } from '../src/shared/types';

const TAU = Math.PI * 2;
/** Private members, with the graphics card's work stubbed. */
type Rig = Record<string, any>;

/** The real feedbackSource; each step is counted instead of drawn. */
function feedbackRig(live: boolean): Rig {
  const rig: Rig = Object.assign(Object.create(StudioRenderer.prototype), { width: 1920, height: 1080, feedbackStates: new Map(), foldTransitions: new Map(), exactFeedback: false, previewPlaying: true,
    liveLoop: live ? 1 : undefined, phaseHeld: false, copy: { uniforms: { uImage: { value: null } } }, steps: 0, clears: 0, copies: 0 });
  rig.feedbackStep = () => { rig.steps++; };
  rig.clearTarget = () => { rig.clears++; };
  rig.draw = () => { rig.copies++; };
  return rig;
}
const echo = (params: Record<string, number> = {}): Layer => { const l = createLayer('surface'); l.id = 'echo'; Object.assign(l.params, { echo: .9 }, params); return l; };
/** Draws one display frame and says what it cost. */
function draw(rig: Rig, layer: Layer, phase: number, total: number): { steps: number; clears: number } {
  const steps = rig.steps, clears = rig.clears;
  rig.phaseHeld = phase === rig.lastPhase; rig.lastPhase = phase;
  rig.feedbackSource(layer, phaseAtFrame(frameAtPhase(phase, total), total), total, total / 30);
  return { steps: rig.steps - steps, clears: rig.clears - clears };
}

test('feedback: a setting that moves while playing costs at most one step a frame', () => {
  for (const live of [true, false]) {
    const rig = feedbackRig(live);
    for (let i = 0; i < 600; i++) {
      const cost = draw(rig, echo({ hue: Math.sin(i) * .1 }), (i + .5) / 600 * TAU, 300);
      if (i > 0) assert.ok(cost.steps <= 1 && cost.clears === 0, `frame ${i}: ${cost.steps} steps`);
    }
  }
});

test('feedback: a loop locked to one beat and a beat that steps back keep their trail', () => {
  const rig = feedbackRig(true), layer = echo();
  draw(rig, layer, 0, 300);
  for (let i = 1; i < 600; i++) {
    const cost = draw(rig, layer, (i / 60 * 128 / 60 % 1) * TAU, 300);
    assert.equal(cost.clears, 0); assert.ok(cost.steps >= 1 && cost.steps <= 8);
  }
  const back = draw(rig, layer, ((599 / 60 * 128 / 60 % 1) - .02) * TAU, 300);
  assert.deepEqual(back, { steps: 1, clears: 0 });
  // A restart from the top does not continue the trail of the last time.
  rig.restartFeedback();
  assert.equal(draw(rig, layer, 0, 300).clears, 1);
});

test('feedback: a seek in Create and an export still start from black', () => {
  const rig = feedbackRig(false), layer = echo();
  draw(rig, layer, 0, 300);
  assert.equal(draw(rig, layer, 2, 300).clears, 1);
  const out = feedbackRig(true); out.exactFeedback = true;
  draw(out, layer, 0, 300);
  const jump = draw(out, layer, 1, 300);
  assert.equal(jump.clears, 1); assert.ok(jump.steps > 50, 'the whole history is rebuilt');
});

test('feedback: a paused edit and a held source with a short trail settle in the background; a held long trail stays', () => {
  const paused = feedbackRig(false); paused.previewPlaying = false;
  draw(paused, echo(), 0, 300); draw(paused, echo({ hue: .2 }), 0, 300);
  assert.equal(paused.needsRefresh(), true);
  const held = feedbackRig(true);
  draw(held, echo(), 0, 300); draw(held, echo(), 0, 300);
  assert.equal(held.needsRefresh(), true);
  const long = feedbackRig(true);
  for (let i = 0; i <= 300; i++) draw(long, echo(), i / 300 * TAU, 300);
  assert.equal(draw(long, echo(), TAU, 300).steps, 0);
});

test('feedback: a new render size while playing carries the trail over', () => {
  const rig = feedbackRig(true), layer = echo();
  for (let i = 0; i < 200; i++) draw(rig, layer, i / 600 * TAU, 300);
  rig.width = 1440; rig.height = 810;
  const cost = draw(rig, layer, 200 / 600 * TAU, 300), state = rig.feedbackStates.get('echo');
  assert.ok(cost.steps <= 1 && cost.clears === 0);
  assert.equal(rig.copies, 2);
  assert.equal(state.current.width, 1440); assert.equal(state.next.height, 810); assert.equal(state.exact, false);
});

test('feedback: long edited live history settles exactly on pause, while held live history stays', () => {
  const rig = feedbackRig(true);
  for (let i = 0; i < 1200; i++) draw(rig, echo({ hue: i / 2400 }), i / 300 * TAU, 300);
  const layer = echo({ hue: 1199 / 2400 }), phase = 1199 / 300 * TAU;
  const state = rig.feedbackStates.get('echo');
  assert.ok(state.depth >= 300); assert.equal(state.exact, false);
  assert.equal(draw(rig, layer, phase, 300).steps, 0, 'held live keeps its long trail');
  rig.previewPlaying = false;
  draw(rig, layer, phase, 300);
  assert.ok(state.settle || state.exact, 'pause must start settling even with a long trail');
  for (let i = 0; i < 1000 && rig.needsRefresh(); i++) draw(rig, layer, phase, 300);
  assert.equal(state.exact, true); assert.equal(rig.needsRefresh(), false);
});
