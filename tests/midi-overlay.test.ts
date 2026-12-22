import test from 'node:test';
import assert from 'node:assert/strict';
import { knobCc, type KnobSlot } from '../src/map/knob-layout';
import { overlayCells } from '../src/ui/MidiOverlay';
import type { FollowState } from '../src/ui/midi-follow-store';

const slot = (knob: number, over: Partial<KnobSlot> = {}): KnobSlot => ({ knob, cc: knobCc(knob), control: 'Knob', layer: 0, key: `k${knob}`, label: `Label ${knob}`, min: 0, max: 2, step: .01, ...over });
const base = (): FollowState => ({ surface: 'map', title: 'T', note: null, slots: Array(24).fill(null), kinds: Array(24).fill(null), values: Array(24).fill(null), waiting: Array(24).fill(false), turn: Array(24).fill(null), pinned: Array(24).fill(false), faders: [] });

test('24 cells, row by row, empty where no setting is mapped', () => {
  const cells = overlayCells(base());
  assert.equal(cells.length, 24);
  assert.ok(cells.every(cell => cell.state === 'empty' && cell.label === ''));
  assert.deepEqual([cells[0].row, cells[0].strip, cells[9].row, cells[9].strip, cells[23].row, cells[23].strip], [0, 0, 1, 1, 2, 7]);
});

test('a mapped cell shows its label, value and ring; waiting and pinned are marked', () => {
  const s = base();
  s.slots[0] = slot(0); s.values[0] = 0.5;
  s.slots[1] = slot(1, { step: 1, max: 4 }); s.values[1] = 3; s.waiting[1] = true;
  s.slots[2] = slot(2); s.values[2] = 9; s.pinned[2] = true;
  const [a, b, c] = overlayCells(s);
  assert.deepEqual([a.label, a.valueText, a.ring, a.state], ['Label 0', '0.50', 0.25, 'on']);
  assert.deepEqual([b.valueText, b.ring, b.state], ['3', 0.75, 'waiting']);
  assert.deepEqual([c.ring, c.state], [1, 'pinned'], 'the ring never leaves 0 to 1');
});

test('a waiting knob shows which way to turn it', () => {
  const s = base();
  s.slots[0] = slot(0); s.values[0] = 1; s.waiting[0] = true; s.turn[0] = 'down';
  assert.equal(overlayCells(s)[0].valueText, '1.00 ↓');
});
