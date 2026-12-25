import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultLiveSettings, validateLiveSettings } from '../src/live/settings';
import { liveTargetRange, LiveModulator, LIVE_REACTIONS, liveReactionLinks } from '../src/live/modulate';
import type { Link } from '../src/react/links';

const link = (over: Partial<Link>): Link => ({ id: 'l', input: 'audio.bass', target: 'live.smoke.density', mode: 'modulate', amount: 0.5, low: 0, high: 1, attackMs: 0, releaseMs: 0, on: true, name: '', ...over });

test('Live targets are the looks’ sliders and sensitivity, with their own ranges', () => {
  assert.ok(liveTargetRange('live.smoke.density'));
  assert.ok(liveTargetRange('live.sensitivity'));
  assert.equal(liveTargetRange('live.smoke.nonsense'), null);
  assert.equal(liveTargetRange('shape.a.brightness'), null);
});

test('links in Live settings round-trip; bad ones are dropped; older settings have none', () => {
  const s = defaultLiveSettings();
  assert.deepEqual(s.links, []);
  s.links = [link({})];
  assert.deepEqual(validateLiveSettings(JSON.parse(JSON.stringify(s))).links, s.links);
  assert.deepEqual(validateLiveSettings({ ...s, links: [link({ target: 'live.paint.nope' }), 'x'] }).links, []);
  const old = { ...JSON.parse(JSON.stringify(s)) }; delete old.links;
  assert.deepEqual(validateLiveSettings(old).links, []);
});

test('links change a copy of the settings for drawing; the settings stay as set; no links, the same object', () => {
  const s = defaultLiveSettings();
  const m = new LiveModulator();
  assert.equal(m.apply(s, { 'audio.bass': 1 }, 1 / 60), s);
  s.links = [link({ amount: 1 })];
  const out = m.apply(s, { 'audio.bass': 1 }, 1 / 60);
  assert.notEqual(out, s);
  assert.ok(out.smoke.density > s.smoke.density);
  assert.equal(validateLiveSettings(s).smoke.density, s.smoke.density);
});

test('ready-made Live reactions make ordinary links for the look on screen', () => {
  const s = defaultLiveSettings();
  for (const look of ['smoke', 'strata', 'bender'] as const) for (const r of Object.keys(LIVE_REACTIONS) as (keyof typeof LIVE_REACTIONS)[]) {
    s.look = look;
    const links = liveReactionLinks(s, r, ['x']);
    assert.ok(Array.isArray(links) && links.every(l => liveTargetRange(l.target)), r);
  }
});

test('Live links stop at a byte budget, so the settings always fit the 16 KB message and file limits', async () => {
  const { validateLiveSettings, defaultLiveSettings, LINKS_BUDGET } = await import('../src/live/settings');
  const many = Array.from({ length: 64 }, (_, i) => ({ id: `link-${'x'.repeat(50)}-${i}`, input: 'audio.bass', target: 'live.paint.spread', mode: 'modulate', amount: 0.35000000000000003, low: 0, high: 1, attackMs: 20, releaseMs: 200, on: true, name: 'n'.repeat(40) }));
  const s = validateLiveSettings({ ...defaultLiveSettings(), links: many });
  assert.ok(s.links.length > 10 && s.links.length < 64, `${s.links.length} links kept`);
  assert.ok(JSON.stringify(s.links).length <= LINKS_BUDGET);
  assert.ok(JSON.stringify(s).length < 16 * 1024);
});

test('a Strata link moves its slider for the frame only', () => {
  const s = defaultLiveSettings(); s.links = [link({ target: 'live.strata.push', amount: 1 })];
  const out = new LiveModulator().apply(s, { 'audio.bass': 1 }, 1 / 60);
  assert.ok(out.strata.push > .5); assert.equal(s.strata.push, 0);
});

test('every Live look has its sliders, its own ready-made reactions and a section that links move', async () => {
  const { LOOK_LABELS } = await import('../src/live/settings');
  const { liveTargetOptions, reactionKey } = await import('../src/live/modulate');
  for (const look of Object.keys(LOOK_LABELS) as (keyof typeof LOOK_LABELS)[]) {
    const s = { ...defaultLiveSettings(), look }, keys = liveTargetOptions(look).map(o => o.target).filter(t => t !== 'live.sensitivity');
    assert.ok(keys.length > 0, look);
    for (const r of Object.keys(LIVE_REACTIONS) as (keyof typeof LIVE_REACTIONS)[]) assert.equal(liveReactionLinks(s, r, ['x'])[0].target, `live.${look}.${reactionKey(look, r)}`, `${look}: ${r}`);
    for (const target of keys) {
      const range = liveTargetRange(target)!, key = target.split('.')[2], before = JSON.stringify(s[look]);
      const out = new LiveModulator().apply({ ...s, links: [link({ target, mode: 'control' })] }, { 'audio.bass': 1 }, 1 / 60);
      assert.equal((out[look] as unknown as Record<string, number>)[key], range.max, target);
      assert.equal(JSON.stringify(s[look]), before, `${target} changed the settings themselves`);
    }
  }
});

test('every Live look offers valid reactions and targets without crashing; Kaleidoscope links preserve saved settings', async () => {
  const { LOOK_LABELS } = await import('../src/live/settings');
  const { liveTargetOptions } = await import('../src/live/modulate');
  const s = defaultLiveSettings();
  for (const look of Object.keys(LOOK_LABELS) as (keyof typeof LOOK_LABELS)[]) {
    s.look = look;
    assert.ok(liveTargetOptions(look).every(t => liveTargetRange(t.target)));
    for (const reaction of Object.keys(LIVE_REACTIONS) as (keyof typeof LIVE_REACTIONS)[]) {
      assert.ok(liveReactionLinks(s, reaction, ['r']).every(l => liveTargetRange(l.target)));
    }
  }
  s.links = [link({ target: 'live.kaleidoscope.zoom', amount: 1 })];
  const original = s.kaleidoscope.zoom;
  const out = new LiveModulator().apply(s, { 'audio.bass': 1 }, 1);
  assert.notEqual(out.kaleidoscope.zoom, original);
  assert.equal(s.kaleidoscope.zoom, original);
  assert.deepEqual(validateLiveSettings(s).links, s.links);
});
