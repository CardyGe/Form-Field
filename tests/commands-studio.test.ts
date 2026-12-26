import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, isMac, type Context, type KeyLike } from '../src/commands/registry';
import { studioCommands, type StudioApi } from '../src/commands/studio-commands';
import { createDispatcher } from '../src/commands/CommandProvider';

const k = (o: Partial<KeyLike>): KeyLike => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
// The platform's command key, as keyOf reads it here.
const mod = (code: string, o: Partial<KeyLike> = {}) => k({ code, ...(isMac() ? { metaKey: true } : { ctrlKey: true }), ...o });
const ctx = (o: Partial<Context> = {}): Context => ({ workspace: 'studio', typing: false, ...o });

function setup() {
  const calls: string[] = [];
  let escapeHandles = true;
  const api: StudioApi = {
    save: asNew => { calls.push(`save:${asNew}`); }, open: () => { calls.push('open'); }, newProject: () => { calls.push('new'); },
    undo: () => { calls.push('undo'); }, redo: () => { calls.push('redo'); }, togglePlaying: () => { calls.push('play'); },
    toggleFocus: () => { calls.push('focus'); }, toggleInspector: () => { calls.push('inspector'); }, toggleSidePanel: () => { calls.push('sidepanel'); },
    escape: typing => { calls.push(`escape:${!!typing}`); return escapeHandles; },
  };
  const r = createRegistry();
  r.register(studioCommands(api));
  /** Runs what the key resolves to, as the provider does, and returns the calls it made (null when nothing resolves). */
  const press = (key: KeyLike, c: Context = ctx()) => {
    calls.length = 0;
    const cmd = r.resolve(key, c);
    if (!cmd) return null;
    const handled = cmd.run(c, true, (key as { target?: unknown }).target ? key as KeyboardEvent : undefined);
    return { calls: calls.slice(), handled: handled !== false };
  };
  return { r, press, setEscape: (v: boolean) => { escapeHandles = v; } };
}

test('studio commands keep today\'s keys', () => {
  const { r, press } = setup();
  assert.deepEqual(press(mod('KeyS'))?.calls, ['save:false']);
  assert.deepEqual(press(mod('KeyS', { shiftKey: true }))?.calls, ['save:true']);
  assert.deepEqual(press(mod('KeyO'))?.calls, ['open']);
  assert.deepEqual(press(mod('KeyN'))?.calls, ['new']);
  assert.deepEqual(press(mod('KeyZ'))?.calls, ['undo']);
  assert.deepEqual(press(mod('KeyZ', { shiftKey: true }))?.calls, ['redo']);

  assert.deepEqual(press(k({ code: 'Space' }))?.calls, ['play']);
  assert.equal(press(k({ code: 'Space' }), ctx({ workspace: 'map' })), null);
  assert.equal(press(k({ code: 'Space' }), ctx({ focusTag: 'BUTTON' })), null);
  assert.equal(press(k({ code: 'Space' }), ctx({ focusTag: 'SUMMARY' })), null);
  assert.deepEqual(press(k({ code: 'Space' }), ctx({ focusTag: 'DIV' }))?.calls, ['play']);

  assert.deepEqual(press(k({ code: 'KeyF' }))?.calls, ['focus']);
  assert.equal(press(k({ code: 'KeyL' })), null, 'L is the library panel\'s, on every workspace, not Studio\'s');
  assert.deepEqual(press(k({ code: 'KeyI' }))?.calls, ['inspector']);
  for (const code of ['KeyF', 'KeyL', 'KeyI']) assert.equal(press(k({ code }), ctx({ workspace: 'perform' })), null, code);

  assert.equal(press(k({ code: 'KeyB' })), null, 'B is not a Studio command');
  assert.ok(!r.all().some(c => c.keys?.includes('B')));
  assert.deepEqual(r.conflicts(ctx()), []);
});

test('studio letters stay out of text fields, file keys do not, undo leaves native text undo alone', () => {
  const { press } = setup();
  const typing = ctx({ typing: true, focusTag: 'INPUT' });
  for (const code of ['KeyF', 'KeyI', 'Space']) assert.equal(press({ ...k({ code }), target: { tagName: 'INPUT', type: 'text' } } as unknown as KeyLike, typing)?.handled, false, code);
  // In a text entry ⌘Z and ⇧⌘Z are the field's own: the command lets the key through.
  const inField = (key: KeyLike, target: object) => ({ ...key, target }) as unknown as KeyLike;
  const textBox = { tagName: 'INPUT', type: 'text' };
  assert.equal(press(inField(mod('KeyZ'), textBox), typing)?.handled, false);
  assert.equal(press(inField(mod('KeyZ', { shiftKey: true }), textBox), typing)?.handled, false);
  assert.deepEqual(press(inField(mod('KeyZ'), textBox), typing)?.calls, []);
  assert.deepEqual(press(mod('KeyS'), typing)?.calls, ['save:false']);
  assert.deepEqual(press(mod('KeyO'), typing)?.calls, ['open']);
  assert.deepEqual(press(mod('KeyN'), typing)?.calls, ['new']);
});

test('studio keys rest while the export dialog is open, inspector rests in focus mode, new rests while exporting', () => {
  const { press } = setup();
  assert.equal(press(k({ code: 'KeyF' }), ctx({ exportOpen: true })), null);
  assert.equal(press(mod('KeyS'), ctx({ exportOpen: true })), null);
  assert.equal(press(k({ code: 'KeyI' }), ctx({ focusMode: true })), null);
  assert.deepEqual(press(k({ code: 'KeyF' }), ctx({ focusMode: true }))?.calls, ['focus']);
  assert.equal(press(mod('KeyN'), ctx({ exporting: true })), null);
  assert.equal(press(k({ code: 'KeyF', altKey: true })), null, 'letters do not fire with Alt held');
});

test('Escape goes to the api and lets the key through when nothing was open', () => {
  const { press, setEscape } = setup();
  assert.deepEqual(press(k({ code: 'Escape', key: 'Escape' })), { calls: ['escape:false'], handled: true });
  assert.deepEqual(press(k({ code: 'Escape', key: 'Escape' }), ctx({ typing: true }))?.calls, ['escape:true']);
  setEscape(false);
  assert.equal(press(k({ code: 'Escape', key: 'Escape' }))?.handled, false);
});

// ---- the dispatcher the provider installs on window ----
type FakeKey = KeyLike & { repeat?: boolean; target?: unknown; prevented?: boolean; preventDefault(): void };
const ev = (o: Partial<FakeKey>): FakeKey => { const e = { ...k(o), repeat: false, target: null, prevented: false, ...o, preventDefault() { e.prevented = true; } }; return e; };

test('the dispatcher prevents only handled keys, skips repeats and reads typing from the target', () => {
  const r = createRegistry(), log: string[] = [];
  r.register([
    { id: 'x', title: 'X', group: 'View', keys: ['X'], run: () => { log.push('x'); } },
    { id: 'esc', title: 'Esc', group: 'View', keys: ['Escape'], run: () => false },
  ]);
  const d = createDispatcher(r, () => ({ workspace: 'studio' }));
  const x = ev({ code: 'KeyX' }); d.keydown(x as unknown as KeyboardEvent);
  assert.deepEqual(log, ['x']); assert.equal(x.prevented, true);
  const again = ev({ code: 'KeyX', repeat: true }); d.keydown(again as unknown as KeyboardEvent);
  assert.deepEqual(log, ['x'], 'a repeat does not run a command that is not held');
  const esc = ev({ code: 'Escape', key: 'Escape' }); d.keydown(esc as unknown as KeyboardEvent);
  assert.equal(esc.prevented, false, 'run returning false lets the key through');
  const typed = ev({ code: 'KeyX', target: { tagName: 'INPUT' } }); d.keydown(typed as unknown as KeyboardEvent);
  assert.deepEqual(log, ['x']); assert.equal(typed.prevented, false);
});

test('a skipped repeat still prevents the key; a repeat command runs on every repeat', () => {
  const r = createRegistry(), log: string[] = [];
  r.register([
    { id: 'x', title: 'X', group: 'View', keys: ['X'], run: () => { log.push('x'); } },
    { id: 'y', title: 'Y', group: 'View', keys: ['Y'], repeat: true, run: () => { log.push('y'); } },
  ]);
  const d = createDispatcher(r, () => ({ workspace: 'studio' }));
  const again = ev({ code: 'KeyX', repeat: true }); d.keydown(again as unknown as KeyboardEvent);
  assert.deepEqual(log, [], 'the repeat is skipped');
  assert.equal(again.prevented, true, 'but its default action is still prevented');
  const y1 = ev({ code: 'KeyY' }), y2 = ev({ code: 'KeyY', repeat: true });
  d.keydown(y1 as unknown as KeyboardEvent); d.keydown(y2 as unknown as KeyboardEvent);
  assert.deepEqual(log, ['y', 'y']); assert.equal(y2.prevented, true);
  const none = ev({ code: 'KeyQ', repeat: true }); d.keydown(none as unknown as KeyboardEvent);
  assert.equal(none.prevented, false, 'a repeat that resolves to nothing passes through');
});

test('holding Studio undo or redo keeps repeating', () => {
  const r = createRegistry();
  r.register(studioCommands({} as StudioApi));
  assert.equal(r.resolve(mod('KeyZ'), ctx())?.repeat, true);
  assert.equal(r.resolve(mod('KeyZ', { shiftKey: true }), ctx())?.repeat, true);
  assert.ok(!r.resolve(mod('KeyS'), ctx())?.repeat, 'save does not repeat');
});

test('the dispatcher releases a held command by identity, on its keyup, on blur and on Meta', () => {
  const r = createRegistry(), log: string[] = [];
  const hold = (id: string, key: string) => ({ id, title: id, group: 'Meridian' as const, keys: [key], hold: true, run: (_c: Context, down: boolean) => { log.push(`${id}:${down}`); } });
  r.register([hold('next', 'N')]);
  let shift = false;
  const d = createDispatcher(r, () => ({ workspace: 'studio' }));
  d.keydown(ev({ code: 'KeyN' }) as unknown as KeyboardEvent);
  // Shift pressed meanwhile: re-resolving the keyup would find nothing, the held command still lets go.
  r.register([hold('other', 'Shift+N')]); shift = true;
  d.keyup(ev({ code: 'KeyN', shiftKey: shift }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['next:true', 'next:false']);
  d.keyup(ev({ code: 'KeyN' }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['next:true', 'next:false'], 'released once');

  log.length = 0;
  d.keydown(ev({ code: 'KeyN' }) as unknown as KeyboardEvent);
  const repeat = ev({ code: 'KeyN', repeat: true }); d.keydown(repeat as unknown as KeyboardEvent);
  assert.equal(repeat.prevented, true); assert.deepEqual(log, ['next:true'], 'a held key repeating is not pressed again');
  d.blur();
  assert.deepEqual(log, ['next:true', 'next:false']);

  log.length = 0;
  d.keydown(ev({ code: 'KeyN' }) as unknown as KeyboardEvent);
  d.keydown(ev({ code: 'MetaLeft', key: 'Meta', metaKey: true }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['next:true', 'next:false'], 'Cmd lets go of every held key');
  d.keyup(ev({ code: 'KeyN' }) as unknown as KeyboardEvent);
  assert.deepEqual(log, ['next:true', 'next:false']);
});

test('⌘Z and ⇧⌘Z undo the composition while a dropdown or slider has focus (it is not a text entry)', () => {
  const { press } = setup();
  const typing = ctx({ typing: true, focusTag: 'SELECT' });
  const on = (key: KeyLike, target: object) => ({ ...key, target }) as unknown as KeyLike;
  assert.deepEqual(press(on(mod('KeyZ'), { tagName: 'SELECT' }), typing)?.calls, ['undo']);
  assert.deepEqual(press(on(mod('KeyZ', { shiftKey: true }), { tagName: 'SELECT' }), typing)?.calls, ['redo']);
  assert.deepEqual(press(on(mod('KeyZ'), { tagName: 'INPUT', type: 'range' }), ctx({ typing: true, focusTag: 'INPUT' }))?.calls, ['undo']);
  assert.deepEqual(press(on(mod('KeyZ'), { tagName: 'TEXTAREA' }), ctx({ typing: true, focusTag: 'TEXTAREA' }))?.calls, []);
});

test('Escape (Close) is a key only: hidden from search and the menu', () => {
  const { r } = setup();
  assert.equal(r.all().find(c => c.id === 'view.escape')?.hidden, true);
});

test('view keys work after a slider and keep select, text and native Space controls alone', () => {
  const { press } = setup();
  const on = (code: string, target: object) => ({ ...k({ code }), target }) as unknown as KeyLike;
  for (const code of ['KeyF', 'KeyI', 'Space']) {
    assert.equal(press(on(code, { tagName: 'INPUT', type: 'range' }), ctx({ typing: true }))?.handled, true);
    for (const target of [{ tagName: 'SELECT' }, { tagName: 'TEXTAREA' }, { tagName: 'INPUT', type: 'text' }]) {
      assert.equal(press(on(code, target), ctx({ typing: true }))?.handled, false);
    }
  }
  for (const type of ['checkbox', 'color']) assert.equal(press(on('Space', { tagName: 'INPUT', type }), ctx({ typing: true }))?.handled, false);
});
