'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { acceptMessage, acceptState } = require('./mix.cjs');
const hands = { fader: .5, levels: [1, 0], eq: [[.5, .5, .5], [0, 1, .5]], grip: 0, pads: { liquid: 1 } };

test('the mix window is told only what it understands', () => {
  for (const good of [{ type: 'deck', side: 1, project: null }, { type: 'deck', side: 0, project: { layers: [] } }, { type: 'play', hands, style: 'blend', follow: false }, { type: 'quality', height: 720 }, { type: 'phases', phases: [0, 1] }, { type: 'blackout', on: true }, { type: 'master', level: .5 }]) assert.equal(acceptMessage(good), true, JSON.stringify(good));
  for (const bad of [null, [], { type: 'open' }, { type: 'deck', side: 2, project: null }, { type: 'deck', side: 0, project: 'x' }, { type: 'play', hands: { ...hands, fader: 2 }, style: 'blend' }, { type: 'play', hands: { ...hands, eq: [[1, 1], [1, 1, 1]] }, style: 'blend' }, { type: 'play', hands: { ...hands, levels: [1] }, style: 'blend' }, { type: 'play', hands: { ...hands, pads: { liquid: 2 } }, style: 'blend' }, { type: 'play', hands: { ...hands, pads: null }, style: 'blend' }, { type: 'quality', height: 4320 }, { type: 'phases', phases: [NaN, 0] }, { type: 'master' }, { type: 'signals', signals: 'x'.repeat(60000) }]) assert.equal(acceptMessage(bad), false, JSON.stringify(bad)?.slice(0, 80));
});
test('a report from the mix window is whole or refused', () => {
  const good = { failed: [null, 'why'], phases: [0, 1], dropped: 0, dimmed: false };
  assert.equal(acceptState(good), true);
  for (const bad of [null, { ...good, failed: [null] }, { ...good, phases: [0, NaN] }, { ...good, dropped: '1' }, { ...good, dimmed: undefined }]) assert.equal(acceptState(bad), false);
});
