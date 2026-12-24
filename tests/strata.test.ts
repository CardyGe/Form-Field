import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISH_LOOKS, applyFinish, applyPreset, createLayer, createProject, validateProject, varyLayer, visibleParameterDefinitions } from '../src/core/project';
import { STRATA_KEYS, STRATA_PARAMETERS } from '../src/core/finishing';
import { layerTileBlocker } from '../src/core/tile-edges';
import { canLinkParameter } from '../src/map/targets';
import { loopSeconds, phaseLoopSeconds } from '../src/map/playout';
import { STRATA_COLOURS, StrataHold, strataAcross, strataActive, ownsStrata, strataColours, strataControlVisible, strataFlow, strataLimitNote, strataRays, strataSettings, strataSum, type StrataLayout } from '../src/rendering/strata';

test('strata is off by default and older projects migrate without it', () => {
  const project = createProject();
  for (const layer of project.layers) { assert.equal(strataActive(layer), false); for (const key of STRATA_KEYS) delete layer.params[key]; }
  assert.equal(validateProject(JSON.parse(JSON.stringify(project))).layers[0].params.strataAmount, 0);
});
test('any amount or an animated amount runs it, never on graphic layers', () => {
  const layer = createLayer('surface'), graphic = createLayer('graphic');
  assert.equal(strataActive({ ...layer, params: { ...layer.params, strataAmount: .3 } }), true);
  assert.equal(strataActive({ ...layer, modulations: { strataAmount: {} as never } }), true);
  assert.equal(strataActive({ ...graphic, params: { ...graphic.params, strataAmount: 1 } }), false);
  assert.equal(visibleParameterDefinitions(graphic).some(d => STRATA_KEYS.includes(d.key)), false);
});
test('a layer with strata cannot use Tile Edges, naming the effect', () => {
  const layer = createLayer('surface'); layer.params.strataAmount = .5;
  assert.match(layerTileBlocker(layer) ?? '', /Strata can't use Tile Edges/);
});
test('controls follow the shape, and only Strata shows while it is off', () => {
  const layer = createLayer('surface'), shown = () => STRATA_KEYS.filter(key => strataControlVisible(layer, key));
  assert.deepEqual(shown(), ['strataAmount']);
  layer.params.strataAmount = 1;
  assert.ok(shown().includes('strataAngle') && !shown().includes('strataCentreX'));
  layer.params.strataShape = 1;
  assert.ok(!shown().includes('strataAngle') && shown().includes('strataCentreX'));
});
test('Safety caps both flows by real seconds, keeps them whole and keeps their direction', () => {
  for (const loop of [1, 10, 60]) for (const [tier, lines, turns] of [[0, 3, .5], [1, 8, 1]]) for (const way of [1, -1]) {
    const f = strataFlow({ strataSafety: tier, strataFlow: 240 * way, strataColourFlow: 16 * way }, loop);
    assert.ok(Number.isInteger(f.lines) && Number.isInteger(f.colour));
    assert.ok(Math.abs(f.lines) / loop <= lines && Math.abs(f.colour) / loop <= turns);
    assert.ok(f.lines * way >= 0 && f.colour * way >= 0);
  }
  assert.deepEqual(strataFlow({ strataSafety: 2, strataFlow: 240, strataColourFlow: -16 }, 1), { lines: 240, colour: -16, limited: false });
  assert.equal(strataLimitNote({ strataFlow: 20, strataColourFlow: 1 }, 10), '');
  assert.match(strataLimitNote({ strataFlow: 20, strataColourFlow: 1 }, 1), /Flow at 8 and Colour flow at 1/);
});
test('push is counted in lines on top of the flow, and phases close over the loop', () => {
  const a = strataSettings({ strataFlow: 20 }, ['#ffffff'], 0, 10), end = strataSettings({ strataFlow: 20 }, ['#ffffff'], Math.PI * 2 - 1e-9, 10);
  assert.ok(Math.abs(end.lines - 1) < 1e-6 || Math.abs(end.lines) < 1e-6);
  assert.equal(a.lines, 0);
  assert.equal(strataSettings({ strataPush: .25 }, ['#ffffff'], 0, 10).lines, .25);
});
/** Whether a frame point, in frame heights from the middle, lies on the rays laid out. */
const covered = (g: StrataLayout, x: number, y: number) => {
  let s: number, t: number;
  if (g.shape) { const a = x - g.centre[0], b = y - g.centre[1]; s = Math.hypot(a, b); t = Math.atan2(b, a) - g.base; t -= Math.PI * 2 * Math.round(t / (Math.PI * 2)); }
  else { s = x * g.dir[0] + y * g.dir[1]; t = -x * g.dir[1] + y * g.dir[0]; }
  const i = (s - g.start[0]) / g.step[0], j = (t - g.start[1]) / g.step[1];
  return i > -.001 && i < g.samples + .001 && j > -.001 && j < g.rays + .001;
};
test('rays cover the whole frame at any angle and from any centre', () => {
  const points = [-.5, -.2, 0, .3, .5].flatMap(x => [-.5, -.1, 0, .5].map(y => [x, y]));
  for (const aspect of [16 / 9, 9 / 16, 1]) {
    for (let angle = -180; angle <= 180; angle += 22.5) { const g = strataAcross(aspect, 1080, angle, 0, 4096); for (const [x, y] of points) assert.ok(covered(g, x * aspect, y), `angle ${angle} misses ${x},${y}`); }
    for (const [cx, cy] of [[0, 0], [.2, -.3], [0, -.5], [.5, .5], [0, -.7], [-1, 0], [1, 1], [-1, .1], [-.7, -1]]) { const g = strataRays(aspect, 1080, cx, cy, 0, 4096); for (const [x, y] of points) assert.ok(covered(g, x * aspect, y), `centre ${cx},${cy} misses ${x},${y}`); }
  }
});
test('samples and rays stay within the target, and an outside centre spends its rays on the frame', () => {
  for (const g of [strataAcross(16 / 9, 2160, 30, 1, 4096), strataRays(16 / 9, 2160, 1, 1, -1, 4096), strataRays(16 / 9, 2160, 0, 0, 0, 4096)]) assert.ok(g.samples <= 4096 && g.rays <= 4096 && g.samples > 1000);
  assert.equal(strataRays(1, 1080, 0, 0, 0, 4096).wrap, true);
  assert.equal(strataRays(1, 1080, 0, -1, 0, 4096).wrap, false);
});
test('angle 0 builds left to right and 90 builds downward', () => {
  assert.deepEqual(strataAcross(1, 100, 0, 0, 4096).dir, [1, 0]);
  assert.deepEqual(strataAcross(1, 100, 90, 0, 4096).dir, [0, -1]);
});
test('every palette, black included, gives lines that can glow, and hue survives the lift', () => {
  for (let i = 0; i < STRATA_COLOURS.length; i++) for (const c of strataColours(i, ['#000000', '#100000'])) assert.ok(Math.max(...c) >= .4999, `${STRATA_COLOURS[i]} ${c}`);
  const [dark] = strataColours(0, ['#200000']); assert.ok(dark[0] >= .4999 && dark[1] === 0);
  assert.ok(strataColours(0, []).length > 0);
  for (let i = 0; i < STRATA_COLOURS.length; i++) assert.ok(strataColours(i, Array(9).fill('#123456')).length <= 6);
});
test('the choice controls match the names on offer', () => {
  assert.equal(STRATA_PARAMETERS.find(d => d.key === 'strataColours')!.max, STRATA_COLOURS.length - 1);
  assert.equal(STRATA_COLOURS[10], 'Spectrum', 'saved under this number');
});
test('the CPU sum is a running total', () => { assert.deepEqual([...strataSum([1, 0, 2, 3])], [1, 1, 3, 6]); });
test('randomise never touches strata', () => {
  let layer = createLayer('surface');
  for (let i = 0; i < 20; i++) { layer = varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, i); for (const d of STRATA_PARAMETERS) assert.equal(layer.params[d.key], d.default); }
});
test('strata looks turn it on in range, and No finish turns it off', () => {
  const looks = FINISH_LOOKS.filter(l => l.params.strataAmount);
  assert.equal(looks.length, 6);
  for (const look of looks) {
    const layer = applyFinish(createLayer('surface'), look.id);
    assert.equal(strataActive(layer), true);
    for (const d of STRATA_PARAMETERS) assert.ok(layer.params[d.key] >= d.min && layer.params[d.key] <= d.max, `${look.id} ${d.key}`);
    assert.equal(strataFlow(layer.params, 10).limited, false, `${look.id} flows as written in a 10 s loop`);
    assert.equal(strataActive(applyFinish(layer, 'finish-none')), false);
  }
});
test('in a show the cap counts real seconds: the source speed, or its tempo sync', () => {
  const project = { ...createProject(), layers: [createLayer('surface')] }, base = loopSeconds(project), flow = { strataFlow: 240, strataColourFlow: 16 };
  const fast = phaseLoopSeconds(project, 4, null, 1, []), synced = phaseLoopSeconds(project, 1, 4, 1, [undefined, 128]);
  assert.equal(fast, base / 4); assert.equal(synced, 1.875);
  assert.equal(strataFlow(flow, synced).lines, 15);
  assert.ok(strataFlow(flow, fast).lines / fast <= 8);
});
test('a changing speed never makes the lines jump or outrun the Safety cap', () => {
  const p = { strataFlow: 80, strataColourFlow: 16, strataSafety: 1 }, hold = new StrataHold(), apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));
  let phase = 0, last: { lines: number; turns: number } | null = null;
  for (let i = 0; i < 3600; i++) {
    // The source's speed swings between half and four times, as a link on it would.
    const speed = .5 + 1.75 * (1 + Math.sin(i / 9)), loop = i > 3000 ? 3600 : 10 / speed;
    phase = (phase + (i > 3000 ? 0 : Math.PI * 2 / loop / 60)) % (Math.PI * 2);
    const now = strataSettings(p, ['#ffffff'], phase, loop, hold.at(p, phase, loop));
    if (last) { assert.ok(apart(now.lines, last.lines) <= 8 / 60 + 1e-6, `lines at ${i}`); assert.ok(apart(now.turns, last.turns) <= 1 / 60 + 1e-6, `colour at ${i}`); }
    last = now;
  }
  const steady = new StrataHold();
  for (const at of [0, 3, 6, 1]) assert.deepEqual(steady.at(p, at, 10), { lines: 0, turns: 0 });
});
test('sound can reach Push and the amount, never the flows or Safety', () => {
  const layer = createLayer('surface');
  for (const key of ['strataFlow', 'strataColourFlow', 'strataSafety']) assert.equal(canLinkParameter(layer, key), false);
  for (const key of ['strataPush', 'strataAmount', 'strataAngle']) assert.equal(canLinkParameter(layer, key), true);
});

const strataFinish = FINISH_LOOKS.find(look => Number(look.params.strataAmount) > 0)!;
test('the Strata instrument always draws lines, and hides the amount', () => {
  const layer = createLayer('strata');
  assert.ok(ownsStrata(layer) && strataActive(layer));
  layer.params.strataAmount = 0;
  assert.ok(strataActive(layer));
  const keys = visibleParameterDefinitions(layer).map(d => d.key);
  assert.ok(!keys.includes('strataAmount') && keys.includes('strataDensity') && keys.includes('strataShade'));
  assert.equal(ownsStrata(createLayer('surface')), false);
});
test('each form shows only the controls it uses', () => {
  const layer = createLayer('strata'), shown = (form: number) => { layer.params.formKind = form; return visibleParameterDefinitions(layer).map(d => d.key).filter(k => /^form/.test(k)); };
  assert.ok(shown(0).includes('formFold') && !shown(0).includes('formTurn') && !shown(0).includes('formCount'));
  assert.ok(shown(1).includes('formCount') && !shown(1).includes('formFold') && !shown(1).includes('formTurn'));
  assert.ok(shown(2).includes('formTurn') && !shown(2).includes('formSpread') && !shown(2).includes('formCount'));
  assert.ok(shown(3).includes('formSpread') && !shown(3).includes('formCount'));
  assert.ok(shown(4).includes('formCount') && shown(4).includes('formTurn') && !shown(4).includes('formSpread'));
});
test('a finish leaves the instrument its own lines, and a Strata finish is refused', () => {
  const layer = applyPreset(createLayer('strata'), 'strata-gold-knot'), other = FINISH_LOOKS.find(look => !look.params.strataAmount)!;
  const after = applyFinish(layer, other.id);
  for (const key of STRATA_KEYS) assert.equal(after.params[key], layer.params[key], key);
  assert.throws(() => applyFinish(layer, strataFinish.id));
});
test('a varied Strata layer keeps its form and still saves and loads', () => {
  const layer = applyPreset(createLayer('strata'), 'strata-two');
  for (let seed = 1; seed < 12; seed++) {
    const next = varyLayer(layer, 1, { palette: false, structure: false, motion: false, material: false }, seed);
    assert.equal(next.params.formKind, 3);
    const project = createProject(); project.layers = [next];
    assert.deepEqual(validateProject(JSON.parse(JSON.stringify(project))).layers[0].params, next.params);
  }
});
