import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, type Context, type KeyLike } from '../src/commands/registry';
import { createDispatcher } from '../src/commands/CommandProvider';
import { meridianCommands } from '../src/commands/meridian-commands';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'studio', typing: false, meridianSelected: true, ...o });
type FakeEvent = KeyboardEvent & { prevented: boolean };
const ev = (type: 'keydown' | 'keyup', code: string, key: string, o: Partial<KeyboardEvent> = {}): FakeEvent => {
  const e = { type, code, key, repeat: false, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null, prevented: false,
    preventDefault() { e.prevented = true; }, ...o } as unknown as FakeEvent;
  return e;
};

function setup(selected = true) {
  const calls: string[] = [];
  const r = createRegistry();
  r.register(studioCommands({} as StudioApi));
  r.register(meridianCommands({ press: a => { calls.push(`press ${a}`); }, release: a => { calls.push(`release ${a}`); } }));
  const dispatcher = createDispatcher(r, () => ({ workspace: 'studio', meridianSelected: selected }));
  return { r, calls, dispatcher };
}

test('meridian moves only with a Meridian layer selected', () => {
  const { r } = setup();
  assert.ok(r.resolve(k({ code: 'KeyN', key: 'n' }), ctx())?.id.startsWith('meridian.'));
  assert.equal(r.resolve(k({ code: 'KeyN', key: 'n' }), ctx({ meridianSelected: false })), null);
  for (const workspace of ['live', 'map', 'perform'] as const) assert.equal(r.resolve(k({ code: 'KeyN', key: 'n' }), ctx({ workspace }))?.id.startsWith('meridian.') ?? false, false, workspace);
  assert.deepEqual(r.conflicts(ctx()), []);
});

test('every move key presses while held and releases on key-up, Shift or not', () => {
  const moves: [string, string, string][] = [['KeyN', 'n', 'moveNext'], ['KeyH', 'h', 'moveHold'], ['KeyD', 'd', 'moveDrop'], ['KeyC', 'c', 'moveCollapse'], ['KeyM', 'm', 'moveMutate'], ['KeyR', 'r', 'moveReseed']];
  for (const [code, key, action] of moves) for (const shiftKey of [false, true]) {
    const { calls, dispatcher } = setup();
    const down = ev('keydown', code, shiftKey ? key.toUpperCase() : key, { shiftKey });
    dispatcher.keydown(down);
    dispatcher.keydown(ev('keydown', code, key, { shiftKey, repeat: true }));
    dispatcher.keyup(ev('keyup', code, key, { shiftKey }));
    assert.deepEqual(calls, [`press ${action}`, `release ${action}`], `${shiftKey ? 'Shift+' : ''}${code}`);
    assert.equal(down.prevented, true);
  }
});

test('digits 1 to 8 recall seeds bare only; Shift+1 does not', () => {
  for (let n = 1; n <= 8; n++) {
    const { calls, dispatcher } = setup();
    dispatcher.keydown(ev('keydown', `Digit${n}`, `${n}`)); dispatcher.keyup(ev('keyup', `Digit${n}`, `${n}`));
    assert.deepEqual(calls, [`press recall:${n - 1}`, `release recall:${n - 1}`]);
  }
  const { calls, dispatcher, r } = setup();
  dispatcher.keydown(ev('keydown', 'Digit1', '!', { shiftKey: true }));
  assert.deepEqual(calls, []);
  assert.equal(r.resolve(k({ code: 'Digit9', key: '9' }), ctx()), null);
  // The number pad's digits recall too, as they did (read by character).
  dispatcher.keydown(ev('keydown', 'Numpad3', '3')); dispatcher.keyup(ev('keyup', 'Numpad3', '3'));
  assert.deepEqual(calls, ['press recall:2', 'release recall:2']);
});

test('moves stay out of text boxes but not sliders, and ignore Cmd, Ctrl and Alt', () => {
  const { calls, dispatcher, r } = setup();
  const field = { tagName: 'INPUT', type: 'text' } as unknown as EventTarget, select = { tagName: 'SELECT' } as unknown as EventTarget;
  for (const target of [field, select]) {
    const down = ev('keydown', 'KeyN', 'n', { target });
    dispatcher.keydown(down); dispatcher.keyup(ev('keyup', 'KeyN', 'n', { target }));
    assert.equal(down.prevented, false);
  }
  assert.deepEqual(calls, []);
  const slider = { tagName: 'INPUT', type: 'range' } as unknown as EventTarget;
  dispatcher.keydown(ev('keydown', 'KeyN', 'n', { target: slider })); dispatcher.keyup(ev('keyup', 'KeyN', 'n', { target: slider }));
  assert.deepEqual(calls.splice(0), ['press moveNext', 'release moveNext']);
  for (const o of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }]) assert.equal(r.resolve(k({ code: 'KeyN', key: 'n', ...o }), ctx())?.id.startsWith('meridian.') ?? false, false);
});

test('Cmd and a lost focus let go of every held move; two keys on one move release it once both are up', () => {
  const { calls, dispatcher } = setup();
  dispatcher.keydown(ev('keydown', 'KeyN', 'n')); dispatcher.keydown(ev('keydown', 'KeyH', 'h'));
  dispatcher.keydown(ev('keydown', 'MetaLeft', 'Meta', { metaKey: true }));
  assert.deepEqual(calls.splice(0).sort(), ['press moveHold', 'press moveNext', 'release moveHold', 'release moveNext']);
  dispatcher.keydown(ev('keydown', 'KeyD', 'd')); dispatcher.blur();
  assert.deepEqual(calls.splice(0), ['press moveDrop', 'release moveDrop']);
  dispatcher.keydown(ev('keydown', 'Digit2', '2')); dispatcher.keydown(ev('keydown', 'Numpad2', '2'));
  dispatcher.keyup(ev('keyup', 'Digit2', '2'));
  assert.deepEqual(calls.splice(0), ['press recall:1', 'press recall:1']);
  dispatcher.keyup(ev('keyup', 'Numpad2', '2'));
  assert.deepEqual(calls.splice(0), ['release recall:1']);
});
