import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, keyOf, type Command, type Context, type KeyLike } from '../src/commands/registry';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'studio', typing: false, ...o });
const cmd = (id: string, keys: string[], o: Partial<Command> = {}): Command => ({ id, title: id, group: 'Output', keys, run: () => {}, ...o });

test('keyOf reads letters by code so layouts and Shift do not change them', () => {
  const mac = { mac: true };
  assert.equal(keyOf(k({ code: 'KeyB', key: 'b' }), mac), 'B');
  assert.equal(keyOf(k({ code: 'KeyB', key: 'B', shiftKey: true }), mac), 'Shift+B');
  assert.equal(keyOf(k({ code: 'KeyS', metaKey: true, shiftKey: true }), mac), 'Shift+Mod+S');
  assert.equal(keyOf(k({ code: 'KeyS', ctrlKey: true }), { mac: false }), 'Mod+S');
  assert.equal(keyOf(k({ code: 'KeyS', ctrlKey: true }), mac), 'Ctrl+S');
  assert.equal(keyOf(k({ code: 'KeyS', metaKey: true }), { mac: false }), 'Meta+S');
  assert.equal(keyOf(k({ code: 'KeyS', ctrlKey: true, metaKey: true, altKey: true, shiftKey: true }), mac), 'Shift+Alt+Ctrl+Mod+S');
  assert.equal(keyOf(k({ code: 'Space' }), mac), 'Space');
  assert.equal(keyOf(k({ code: 'Digit1' }), mac), 'Digit1');
  assert.equal(keyOf(k({ code: 'Digit1', shiftKey: true }), mac), 'Shift+Digit1');
  assert.equal(keyOf(k({ key: '?', code: 'Slash', shiftKey: true }), mac), '?');
  assert.equal(keyOf(k({ code: 'BracketLeft', key: '[' }), mac), '[');
  assert.equal(keyOf(k({ code: 'Tab', shiftKey: true }), mac), 'Shift+Tab');
  assert.equal(keyOf(k({ code: 'ArrowLeft' }), mac), 'ArrowLeft');
  assert.equal(keyOf(k({ code: 'ShiftLeft', shiftKey: true }), mac), 'Shift');
  assert.equal(keyOf(k({ code: 'KeyK', altKey: true, metaKey: true }), mac), 'Alt+Mod+K');
});

test('resolve picks the one enabled command', () => {
  const r = createRegistry();
  r.register([
    cmd('a', ['B'], { when: c => c.workspace === 'map' }),
    cmd('b', ['B'], { when: c => c.workspace !== 'map' }),
  ]);
  const b = k({ code: 'KeyB' });
  assert.equal(r.resolve(b, ctx({ workspace: 'map' }))?.id, 'a');
  assert.equal(r.resolve(b, ctx({ workspace: 'studio' }))?.id, 'b');
  assert.equal(r.resolve(k({ code: 'KeyX' }), ctx()), null);
});

test('resolve prefers the later registered command when two are enabled', () => {
  const r = createRegistry();
  r.register([cmd('first', ['B'])]);
  r.register([cmd('second', ['B'])]);
  assert.equal(r.resolve(k({ code: 'KeyB' }), ctx())?.id, 'second');
});

test('typing blocks single keys except inText ones', () => {
  const r = createRegistry();
  r.register([cmd('rec', ['R']), cmd('blackout', ['B'], { inText: true })]);
  const typing = ctx({ typing: true });
  assert.equal(r.resolve(k({ code: 'KeyR' }), typing), null);
  assert.equal(r.resolve(k({ code: 'KeyB' }), typing)?.id, 'blackout');
  assert.equal(r.resolve(k({ code: 'KeyR' }), ctx())?.id, 'rec');
});

test('conflicts reports two enabled commands on one key', () => {
  const r = createRegistry();
  r.register([cmd('a', ['B']), cmd('b', ['B']), cmd('c', ['C'])]);
  assert.deepEqual(r.conflicts(ctx()), [['B', 'a', 'b']]);
  const r2 = createRegistry();
  r2.register([cmd('a', ['B'], { when: c => c.workspace === 'map' }), cmd('b', ['B'], { when: c => c.workspace !== 'map' })]);
  assert.deepEqual(r2.conflicts(ctx({ workspace: 'map' })), []);
});

test('register returns an unregister that removes exactly those commands', () => {
  const r = createRegistry();
  let notified = 0;
  r.subscribe(() => notified++);
  const off = r.register([cmd('a', ['A']), cmd('b', ['B'])]);
  r.register([cmd('c', ['C'])]);
  assert.equal(notified, 2);
  assert.throws(() => r.register([cmd('a', ['X'])]));
  off();
  assert.deepEqual(r.all().map(c => c.id), ['c']);
  assert.equal(notified, 3);
});
