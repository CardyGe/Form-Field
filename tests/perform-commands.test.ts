import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, isMac, type Context, type KeyLike } from '../src/commands/registry';
import { createDispatcher } from '../src/commands/CommandProvider';
import { performCommands, type PerformKeyApi } from '../src/commands/perform-commands';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';
import type { ControlEvent } from '../src/perform/controls';
import { keyboardControl } from '../src/ui/usePerform';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'perform', typing: false, ...o });

/** A key event as the window delivers it: the dispatcher reads its type, code, modifiers and target. */
type FakeEvent = KeyboardEvent & { prevented: boolean };
const ev = (type: 'keydown' | 'keyup', code: string, o: Partial<KeyboardEvent> = {}): FakeEvent => {
  const e = { type, code, key: '', repeat: false, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null, prevented: false,
    preventDefault() { e.prevented = true; }, ...o } as unknown as FakeEvent;
  return e;
};

/** A Perform screen as usePerform keeps it: presses are remembered by control id, and only a remembered press is released. */
function setup(running = true) {
  const events: ControlEvent[] = [], actions: string[] = [];
  const down = new Map<string, ControlEvent>();
  const idOf = (e: ControlEvent) => 'strip' in e ? `${e.kind}-${e.strip}` : e.kind === 'sendAllStart' || e.kind === 'sendAllEnd' ? 'sendAll' : e.kind;
  const endOf = (e: ControlEvent): ControlEvent => e.kind === 'sendAllStart' ? { kind: 'sendAllEnd' } : 'strip' in e ? { ...e, down: false } as ControlEvent : { ...e, down: false } as ControlEvent;
  const state = { running };
  const api: PerformKeyApi = {
    running: () => state.running,
    press: e => { const id = idOf(e); if (down.has(id)) return; down.set(id, endOf(e)); events.push(e); },
    release: id => { const end = down.get(id); if (!end) return; down.delete(id); events.push(end); },
    drop: id => { down.delete(id); },
    tap: () => { actions.push('tap'); }, follow: () => { actions.push('follow'); },
    undo: () => { actions.push('undo'); }, redo: () => { actions.push('redo'); },
  };
  const r = createRegistry();
  r.register(studioCommands({} as StudioApi));
  r.register(performCommands(api));
  const dispatcher = createDispatcher(r, () => ({ workspace: 'perform' }));
  return { r, events, actions, dispatcher, state };
}

test('perform keys keep today\'s controller map', () => {
  const { events, dispatcher } = setup();
  dispatcher.keydown(ev('keydown', 'Digit3'));
  dispatcher.keyup(ev('keyup', 'Digit3'));
  assert.deepEqual(events.splice(0), [{ kind: 'amber', strip: 2, down: true }, { kind: 'amber', strip: 2, down: false }]);
  dispatcher.keydown(ev('keydown', 'KeyI'));
  dispatcher.keyup(ev('keyup', 'KeyI'));
  assert.deepEqual(events.splice(0), [{ kind: 'red', strip: 7, down: true }, { kind: 'red', strip: 7, down: false }]);
  dispatcher.keydown(ev('keydown', 'Backslash'));
  dispatcher.keyup(ev('keyup', 'Backslash'));
  assert.deepEqual(events.splice(0), [{ kind: 'sendAllStart' }, { kind: 'sendAllEnd' }]);
  dispatcher.keydown(ev('keydown', 'BracketLeft')); dispatcher.keyup(ev('keyup', 'BracketLeft'));
  dispatcher.keydown(ev('keydown', 'BracketRight')); dispatcher.keyup(ev('keyup', 'BracketRight'));
  assert.deepEqual(events.splice(0), [{ kind: 'bankBack', down: true }, { kind: 'bankBack', down: false }, { kind: 'bankNext', down: true }, { kind: 'bankNext', down: false }]);
});

test('every controller key gives the event keyboardControl gives', () => {
  const codes = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `Digit${n}`).concat(['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'BracketLeft', 'BracketRight', 'ShiftLeft', 'ShiftRight', 'Backslash']);
  for (const code of codes) {
    const { events, dispatcher } = setup();
    const down = ev('keydown', code), up = ev('keyup', code);
    dispatcher.keydown(down); dispatcher.keyup(up);
    assert.deepEqual(events, [keyboardControl(down), keyboardControl(up)], code);
    assert.equal(down.prevented, true, `${code} keeps its default away`);
  }
});

test('Shift (Solo) held does not change the strip keys', () => {
  const { events, dispatcher } = setup();
  const sequence = [ev('keydown', 'ShiftLeft', { shiftKey: true }), ev('keydown', 'Digit1', { shiftKey: true }), ev('keyup', 'Digit1', { shiftKey: true }), ev('keyup', 'ShiftLeft')];
  for (const e of sequence) (e.type === 'keydown' ? dispatcher.keydown : dispatcher.keyup)(e);
  // Today's controller read each of these events on its own, by code.
  assert.deepEqual(events, sequence.map(e => keyboardControl(e)));
  assert.deepEqual(events, [{ kind: 'solo', down: true }, { kind: 'amber', strip: 0, down: true }, { kind: 'amber', strip: 0, down: false }, { kind: 'solo', down: false }]);
  // The same with Shift on every key, banks, reds and Send All.
  for (const code of ['KeyQ', 'BracketLeft', 'BracketRight', 'Backslash', 'Digit8']) {
    const s = setup(), d = ev('keydown', code, { shiftKey: true }), u = ev('keyup', code, { shiftKey: true });
    s.dispatcher.keydown(ev('keydown', 'ShiftRight', { shiftKey: true }));
    s.dispatcher.keydown(d); s.dispatcher.keyup(u);
    assert.deepEqual(s.events.slice(1), [keyboardControl(d), keyboardControl(u)], `Shift+${code}`);
  }
});

test('perform letters win over panel letters', () => {
  const { r } = setup();
  for (const code of ['KeyI', 'KeyF']) {
    const id = r.resolve(k({ code }), ctx())?.id ?? '';
    assert.ok(id.startsWith('perform.'), `${code} gives ${id}`);
  }
  assert.equal(r.resolve(k({ code: 'Space' }), ctx())?.id, 'perform.tap');
  assert.equal(r.resolve(k({ code: 'KeyF' }), ctx())?.id, 'perform.follow');
  assert.deepEqual(r.conflicts(ctx()), []);
  for (const workspace of ['studio', 'live', 'map'] as const) {
    const id = r.resolve(k({ code: 'Digit1' }), ctx({ workspace }))?.id ?? null;
    assert.ok(!id?.startsWith('perform.'), `Digit1 in ${workspace}`);
  }
});

test('Space taps and F follows once per press, and Space\'s key-up is kept from a focused button', () => {
  const { actions, dispatcher } = setup();
  const button = { tagName: 'BUTTON', closest: () => null } as unknown as EventTarget;
  const down = ev('keydown', 'Space', { target: button }), repeat = ev('keydown', 'Space', { target: button, repeat: true }), up = ev('keyup', 'Space', { target: button });
  dispatcher.keydown(down); dispatcher.keydown(repeat); dispatcher.keyup(up);
  assert.deepEqual(actions.splice(0), ['tap']);
  assert.equal(down.prevented && repeat.prevented && up.prevented, true, 'down, repeat and up are all kept from the button');
  dispatcher.keydown(ev('keydown', 'KeyF', { shiftKey: true })); dispatcher.keyup(ev('keyup', 'KeyF'));
  assert.deepEqual(actions.splice(0), ['follow']);
});

test('with the show stopped, controller keys and F let the key through; Space still taps, also on a focused button', () => {
  const { events, actions, dispatcher } = setup(false);
  for (const code of ['Digit1', 'KeyQ', 'KeyF', 'ShiftLeft', 'Backslash']) {
    const down = ev('keydown', code);
    dispatcher.keydown(down); dispatcher.keyup(ev('keyup', code));
    assert.equal(down.prevented, false, code);
  }
  assert.deepEqual(events, []);
  assert.deepEqual(actions, []);
  const button = { tagName: 'BUTTON', closest: () => null } as unknown as EventTarget;
  const down = ev('keydown', 'Space', { target: button }), up = ev('keyup', 'Space', { target: button });
  dispatcher.keydown(down); dispatcher.keyup(up);
  assert.deepEqual(actions, ['tap']);
  assert.equal(down.prevented && up.prevented, true, 'the button never clicks');
});

test('a text field, a menu or a dialog keeps the controller keys, a slider does not', () => {
  const { events, actions, dispatcher } = setup();
  const field = { tagName: 'INPUT', type: 'text', closest: () => null } as unknown as EventTarget;
  const menu = { tagName: 'BUTTON', closest: (s: string) => s.includes('menu') ? {} : null } as unknown as EventTarget;
  for (const target of [field, menu]) for (const code of ['Digit1', 'Space', 'KeyF']) {
    const down = ev('keydown', code, { target });
    dispatcher.keydown(down); dispatcher.keyup(ev('keyup', code, { target }));
    assert.equal(down.prevented, false);
  }
  assert.deepEqual(events.splice(0), []);
  assert.deepEqual(actions.splice(0), []);
  const slider = { tagName: 'INPUT', type: 'range', closest: () => null } as unknown as EventTarget;
  dispatcher.keydown(ev('keydown', 'Digit2', { target: slider })); dispatcher.keyup(ev('keyup', 'Digit2', { target: slider }));
  assert.deepEqual(events, [{ kind: 'amber', strip: 1, down: true }, { kind: 'amber', strip: 1, down: false }]);
});

test('Cmd and a lost focus let go of every held control; a cut-off Send All does not finish', () => {
  const { events, dispatcher } = setup();
  dispatcher.keydown(ev('keydown', 'Digit1')); dispatcher.keydown(ev('keydown', 'Backslash'));
  dispatcher.blur();
  assert.deepEqual(events.splice(0), [{ kind: 'amber', strip: 0, down: true }, { kind: 'sendAllStart' }, { kind: 'amber', strip: 0, down: false }]);
  dispatcher.keyup(ev('keyup', 'Backslash'));
  assert.deepEqual(events.splice(0), [], 'the late key-up finishes nothing');
  dispatcher.keydown(ev('keydown', 'KeyW')); dispatcher.keydown(ev('keydown', 'MetaLeft', { key: 'Meta', metaKey: true }));
  assert.deepEqual(events.splice(0), [{ kind: 'red', strip: 1, down: true }, { kind: 'red', strip: 1, down: false }]);
});

test('Perform undo is Cmd Z only and repeats', () => {
  const { r, actions, dispatcher } = setup();
  const mac = isMac();
  const undo = r.resolve(k({ code: 'KeyZ', ...(mac ? { metaKey: true } : { ctrlKey: true }) }), ctx());
  assert.equal(undo?.id, 'perform.undo');
  assert.equal(undo?.repeat, true);
  assert.equal(r.resolve(k({ code: 'KeyZ', shiftKey: true, ...(mac ? { metaKey: true } : { ctrlKey: true }) }), ctx())?.id, 'perform.redo');
  // The other one of Ctrl and Cmd is not Mod, so it no longer undoes.
  assert.equal(r.resolve(k({ code: 'KeyZ', ...(mac ? { ctrlKey: true } : { metaKey: true }) }), ctx()), null);
  dispatcher.keydown(ev('keydown', 'KeyZ', mac ? { metaKey: true } : { ctrlKey: true }));
  assert.deepEqual(actions, ['undo']);
  // In a text field, the field's own undo.
  const field = { tagName: 'INPUT', type: 'text', closest: () => null } as unknown as EventTarget;
  const typed = ev('keydown', 'KeyZ', { target: field, ...(mac ? { metaKey: true } : { ctrlKey: true }) });
  dispatcher.keydown(typed);
  assert.equal(typed.prevented, false);
  assert.deepEqual(actions, ['undo']);
});

test('Space taps on a focused dropdown or slider; a text field, a menu or a dialog keeps it', () => {
  const { actions, dispatcher } = setup();
  const select = { tagName: 'SELECT', closest: () => null } as unknown as EventTarget;
  const slider = { tagName: 'INPUT', type: 'range', closest: () => null } as unknown as EventTarget;
  for (const target of [select, slider]) {
    const down = ev('keydown', 'Space', { target });
    dispatcher.keydown(down); dispatcher.keyup(ev('keyup', 'Space', { target }));
    assert.equal(down.prevented, true);
  }
  assert.deepEqual(actions.splice(0), ['tap', 'tap']);
  const dialog = { tagName: 'BUTTON', closest: (s: string) => s.includes('dialog') ? {} : null } as unknown as EventTarget;
  const down = ev('keydown', 'Space', { target: dialog });
  dispatcher.keydown(down); dispatcher.keyup(ev('keyup', 'Space', { target: dialog }));
  assert.equal(down.prevented, false);
  assert.deepEqual(actions, []);
});
