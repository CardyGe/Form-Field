import test from 'node:test';
import assert from 'node:assert/strict';
import { MapMidiPickup } from '../src/map/midimix';
import { getFollow, pinFollowed, getOverlayOpen, publishFollow, setOverlayOpen, subscribeFollow, toggleOverlay, type FollowState } from '../src/ui/midi-follow-store';

const state = (values: (number | null)[] = Array(24).fill(null)): FollowState => ({
  surface: 'map', title: 'Shape', note: null, slots: Array(24).fill(null), kinds: Array(24).fill(null), values, waiting: Array(24).fill(false), turn: Array(24).fill(null), pinned: Array(24).fill(false), faders: [],
});

test('publishing replaces the state and clearing empties it', () => {
  publishFollow(null);
  assert.equal(getFollow(), null);
  const a = state();
  publishFollow(a);
  assert.equal(getFollow(), a);
  publishFollow(null);
  assert.equal(getFollow(), null);
});

test('subscribers hear a change once, and not an identical republish', () => {
  publishFollow(null);
  let heard = 0;
  const off = subscribeFollow(() => { heard++; });
  publishFollow(state());
  publishFollow(state());
  assert.equal(heard, 1);
  const moved = state(); moved.values[0] = 0.5;
  publishFollow(moved);
  assert.equal(heard, 2);
  off();
  publishFollow(null);
  assert.equal(heard, 2);
});

test('the overlay toggles and closes', () => {
  setOverlayOpen(false);
  toggleOverlay();
  assert.equal(getOverlayOpen(), true);
  toggleOverlay();
  assert.equal(getOverlayOpen(), false);
});

test('pickup says whether a knob has caught its setting', () => {
  const pickup = new MapMidiPickup();
  const binding = { cc: 16, control: 'k', label: 'x', kind: 'param' as const, key: 'x', min: 0, max: 1, step: .01 };
  assert.equal(pickup.caught(16), undefined);
  pickup.move(binding, 0, 0.5);
  assert.equal(pickup.caught(16), false);
  pickup.move(binding, 0.5, 0.5);
  assert.equal(pickup.caught(16), true);
});

test('a pin made or cleared in the overlay reaches the screen the knobs follow now', () => {
  const seen: unknown[] = [];
  publishFollow(state(), () => seen.push('old'));
  publishFollow(state(), (kind, knob, key) => seen.push([kind, knob, key]));
  pinFollowed('moire', 3, null);
  assert.deepEqual(seen, [['moire', 3, null]], 'the same content still hands over the latest way to change it');
  publishFollow(null);
  pinFollowed('moire', 3, null);
  assert.equal(seen.length, 1, 'with no screen there is nothing to change');
});
