import test from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY_KINDS, libraryLook, startValues, type LibrarySettings } from '../src/live/library';
import { DepthRange } from '../src/live/DepthProvider';
import { defaultLiveSettings, LINKS_BUDGET, LOOK_LABELS, usesPeople, validateLiveSettings } from '../src/live/settings';

test('every library look loads from older files, clamps, repairs and keeps its starts', () => {
  for (const kind of LIBRARY_KINDS) {
    const { controls, starts, bass, beat } = libraryLook(kind), d = defaultLiveSettings();
    const { [kind]: mine, ...old } = d, loaded = validateLiveSettings({ ...old, look: kind });
    assert.equal(loaded.look, kind); assert.ok(LOOK_LABELS[kind]); assert.equal(usesPeople(loaded), true);
    assert.deepEqual(loaded[kind], mine, kind);
    const wild = validateLiveSettings({ [kind]: { ...Object.fromEntries(controls.map((c, i) => [c.key, i % 3 === 0 ? 1e9 : i % 3 === 1 ? -1e9 : 'no'])), palette: ['red'] } })[kind] as LibrarySettings;
    controls.forEach((c, i) => assert.equal(wild[c.key], i % 3 === 0 ? c.max : i % 3 === 1 ? c.min : (mine as LibrarySettings)[c.key], `${kind}.${c.key}`));
    assert.deepEqual(wild.palette, mine.palette);
    for (const key of [bass, beat]) assert.ok(controls.some(c => c.key === key && !c.options), `${kind}: sound moves ${key}`);
    for (const start of starts) {
      for (const [key, value] of Object.entries(start.values)) { const c = controls.find(c => c.key === key); assert.ok(c && value !== undefined && value >= c.min && value <= c.max, `${kind} ${start.label}: ${key}`); }
      const saved = { ...startValues(kind, start), palette: [...start.palette ?? libraryLook(kind).palette] };
      assert.deepEqual(validateLiveSettings({ [kind]: saved })[kind], saved, `${kind} ${start.label}`);
    }
  }
});

test('a choice is always a whole number', () => {
  assert.equal(validateLiveSettings({ garden: { petal: 1.4 } }).garden.petal, 1);
  assert.equal(validateLiveSettings({ strings: { count: 40.6 } }).strings.count, 41);
});

test('all the looks and as many links as Live may hold still fit one settings message', () => {
  // Every number as long as a slider leaves it.
  const long = (value: unknown): unknown => typeof value === 'number' ? 12.35 : Array.isArray(value) ? value.map(long)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, long(v)])) : value;
  const settings = JSON.stringify(long({ ...defaultLiveSettings(), links: [] })).length;
  assert.ok(settings + LINKS_BUDGET + 200 < 16 * 1024, `${settings} + ${LINKS_BUDGET}`);
});

test('depth: the scale follows somebody coming nearer at once, forgets them slowly, and leaves a bare wall flat', { skip: typeof Float16Array === 'undefined' && 'this Node has no Float16Array' }, () => {
  const picture = (near: number) => { const f = new Float16Array(1700).fill(1); f.fill(near, 0, 850); return new Uint16Array(f.buffer); };
  const range = new DepthRange(), run = (near: number, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) range.update(picture(near), 1 / 30); };
  run(1.05, 1); assert.ok(range.high - range.low > 1, 'noise on a wall fills the scale');
  range.reset(); run(4, 1); run(8, .6); assert.ok(range.high > 7.7, 'somebody near is cut off');
  run(4, 1); assert.ok(range.high > 7.5, 'the scale pumps when they leave'); run(4, 80); assert.ok(range.high < 4.2, 'they are never forgotten');
  const before = range.high; range.update(picture(NaN), 1 / 30); assert.ok(Number.isFinite(range.high) && Math.abs(range.high - before) < 1);
});
