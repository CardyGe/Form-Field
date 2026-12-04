import test from 'node:test';
import assert from 'node:assert/strict';
import { knobCc, knobFromSignal } from '../src/map/knob-layout';
import { pinnedKnobOf } from '../src/map/knob-pins';
import { MIDIMIX_STRIP_CCS } from '../src/react/midimix';

test('a MIDImix knob signal gives its knob; faders, notes and other channels give nothing', () => {
  assert.equal(knobFromSignal(`midi.cc.1.${knobCc(0)}`), 0);
  assert.equal(knobFromSignal(`midi.cc.1.${knobCc(23)}`), 23);
  assert.equal(knobFromSignal(`midi.cc.1.${MIDIMIX_STRIP_CCS[0] + 3}`), undefined, 'a fader');
  assert.equal(knobFromSignal('midi.note.1.5'), undefined);
  assert.equal(knobFromSignal(`midi.cc.2.${knobCc(0)}`), undefined);
  assert.equal(knobFromSignal('audio.level'), undefined);
});

test('the knob a setting is pinned to', () => {
  assert.equal(pinnedKnobOf({ '3': 'hue', '10': 'warp' }, 'warp'), 10);
  assert.equal(pinnedKnobOf({ '3': 'hue' }, 'warp'), undefined);
  assert.equal(pinnedKnobOf({}, 'hue'), undefined);
});

test('a pin is taken only from a knob message from the MIDImix, on channel 1', async () => {
  const { knobFromMessage } = await import('../src/map/knob-layout');
  const knob5 = knobCc(5);
  assert.equal(knobFromMessage([0xb0, knob5, 64], true), 5);
  assert.equal(knobFromMessage([0xb0, knob5, 64], false), undefined, 'another controller sending the same CC');
  assert.equal(knobFromMessage([0xb1, knob5, 64], true), undefined, 'another channel');
  assert.equal(knobFromMessage([0x90, knob5, 64], true), undefined, 'a note');
  assert.equal(knobFromMessage([0xb0, MIDIMIX_STRIP_CCS[0] + 3, 64], true), undefined, 'a fader');
});
