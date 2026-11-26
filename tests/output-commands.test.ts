import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, type Context, type KeyLike } from '../src/commands/registry';
import { createDispatcher } from '../src/commands/CommandProvider';
import { outputCommands } from '../src/commands/output-commands';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';
import { mapCommands, type MapKeyApi } from '../src/commands/map-commands';
import { performCommands, type PerformKeyApi } from '../src/commands/perform-commands';
import { meridianCommands } from '../src/commands/meridian-commands';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'studio', typing: false, ...o });

function setup(result: 'map' | 'live' | 'both' | 'none' = 'map') {
  let calls = 0;
  const r = createRegistry();
  r.register(studioCommands({} as StudioApi));
  r.register(mapCommands({ act: () => true } as MapKeyApi));
  r.register(performCommands({ running: () => true } as PerformKeyApi));
  r.register(meridianCommands({ press() {}, release() {} }));
  r.register(outputCommands({ blackout: () => { calls += 1; return result; } }));
  return { r, calls: () => calls };
}

const target = (tagName: string, more: Record<string, unknown> = {}) => ({ tagName, ...more }) as unknown as EventTarget;
/** What the provider does: resolve, run with the event, and whether the key was taken (false lets the b through). */
const press = (r: ReturnType<typeof setup>['r'], c: Context, t: EventTarget | null) => {
  const command = r.resolve(k({ code: 'KeyB', key: 'b' }), c);
  if (!command) return null;
  return { id: command.id, taken: command.run(c, true, { code: 'KeyB', key: 'b', target: t } as unknown as KeyboardEvent) !== false };
};

test('B fires in all four workspaces, and on a focused slider, checkbox or dropdown', () => {
  const { r, calls } = setup();
  const controls = [target('INPUT', { type: 'range' }), target('INPUT', { type: 'checkbox' }), target('INPUT', { type: 'radio' }), target('SELECT'), target('BUTTON')];
  for (const workspace of ['studio', 'live', 'map', 'perform'] as const) {
    const base = { workspace, meridianSelected: true, mapOnStage: true };
    assert.deepEqual(press(r, ctx({ ...base, focusTag: 'BODY' }), target('BODY')), { id: 'output.blackout', taken: true }, workspace);
    // The provider marks every INPUT and SELECT as typing; Blackout still answers on the ones that hold no text.
    for (const t of controls) {
      const tag = (t as unknown as { tagName: string }).tagName;
      const typing = tag === 'INPUT' || tag === 'SELECT';
      assert.deepEqual(press(r, ctx({ ...base, typing, focusTag: tag }), t), { id: 'output.blackout', taken: true }, `${workspace} on ${tag} ${(t as unknown as { type?: string }).type ?? ''}`);
    }
  }
  assert.equal(calls(), 4 * 6);
  for (const workspace of ['studio', 'live', 'map', 'perform'] as const) assert.deepEqual(r.conflicts(ctx({ workspace, meridianSelected: true })), [], workspace);
});

test('B in a text field types b and leaves Blackout alone', () => {
  const { r, calls } = setup();
  const fields = [target('INPUT'), target('INPUT', { type: 'text' }), target('INPUT', { type: 'search' }), target('INPUT', { type: 'number' }), target('TEXTAREA'), target('DIV', { isContentEditable: true })];
  for (const workspace of ['studio', 'live', 'map', 'perform'] as const) for (const t of fields)
    assert.deepEqual(press(r, ctx({ workspace, typing: true, focusTag: 'INPUT', meridianSelected: true, mapOnStage: true }), t), { id: 'output.blackout', taken: false }, workspace);
  assert.equal(calls(), 0);
});

test('blackout is B or Shift+B (Solo held in Perform), never with ⌥, ⌘ or ⌃, and a held B never toggles twice', () => {
  const { r } = setup();
  const command = r.resolve(k({ code: 'KeyB' }), ctx())!;
  assert.equal(command.hold ?? false, false);
  assert.equal(r.resolve(k({ code: 'KeyB', shiftKey: true }), ctx())?.id, 'output.blackout');
  for (const o of [{ altKey: true }, { metaKey: true }, { ctrlKey: true }]) assert.equal(r.resolve(k({ code: 'KeyB', ...o }), ctx())?.id ?? null, null, JSON.stringify(o));
});

test('a held b keeps typing in a text field, and a held B on a slider toggles Blackout once', () => {
  let calls = 0;
  const r = createRegistry();
  r.register(outputCommands({ blackout: () => { calls += 1; return 'map'; } }));
  const dispatcher = createDispatcher(r, () => ({ workspace: 'studio' }));
  const ev = (t: EventTarget, repeat: boolean) => {
    const e = { type: 'keydown', code: 'KeyB', key: 'b', repeat, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: t, prevented: false,
      preventDefault() { e.prevented = true; } };
    return e as unknown as KeyboardEvent & { prevented: boolean };
  };
  const field = target('INPUT', { type: 'text' }), slider = target('INPUT', { type: 'range' });
  for (const repeat of [false, true, true]) {
    const e = ev(field, repeat);
    dispatcher.keydown(e);
    assert.equal(e.prevented, false, `${repeat ? 'a repeat' : 'the first'} b reaches the text field`);
  }
  assert.equal(calls, 0);
  const first = ev(slider, false), repeat = ev(slider, true);
  dispatcher.keydown(first); dispatcher.keydown(repeat);
  assert.equal(first.prevented, true);
  assert.equal(repeat.prevented, true, 'the repeat is kept away from the slider');
  assert.equal(calls, 1, 'the repeat does not toggle Blackout again');
});
