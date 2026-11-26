import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, type Context, type KeyLike } from '../src/commands/registry';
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

test('B fires in all four workspaces when not typing; with typing:true B resolves to nothing', () => {
  const { r, calls } = setup();
  for (const workspace of ['studio', 'live', 'map', 'perform'] as const) {
    const c = ctx({ workspace, focusTag: 'BODY', meridianSelected: true, mapOnStage: true });
    const command = r.resolve(k({ code: 'KeyB', key: 'b' }), c);
    assert.equal(command?.id, 'output.blackout', workspace);
    assert.notEqual(command!.run(c, true), false, 'B is always taken');
    assert.equal(r.resolve(k({ code: 'KeyB', key: 'b' }), ctx({ workspace, typing: true, focusTag: 'INPUT', meridianSelected: true, mapOnStage: true })), null, `${workspace} while typing`);
  }
  assert.equal(calls(), 4);
  for (const workspace of ['studio', 'live', 'map', 'perform'] as const) assert.deepEqual(r.conflicts(ctx({ workspace, meridianSelected: true })), [], workspace);
});

test('blackout is bare B only, and never repeats', () => {
  const { r } = setup();
  const command = r.resolve(k({ code: 'KeyB' }), ctx())!;
  assert.equal(command.repeat ?? false, false);
  assert.equal(command.hold ?? false, false);
  for (const o of [{ shiftKey: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true }]) assert.equal(r.resolve(k({ code: 'KeyB', ...o }), ctx())?.id ?? null, null, JSON.stringify(o));
});
