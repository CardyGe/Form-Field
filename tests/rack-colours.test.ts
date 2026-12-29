import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCHEMES, themeOf } from '../src/ui/scheme';
import { accentOf } from '../src/ui/rack/device-look';
import { FINISH_EFFECTS } from '../src/ui/finish-rack';
import type { Layer } from '../src/shared/types';

const css = readFileSync('src/ui/shell/bars.css', 'utf8') + readFileSync('src/ui/shell/rack.css', 'utf8');
/** The schemes these mixes are for. Bright and light ones have their own, read from the screen by scripts/verify-schemes.mjs. */
const DARK = SCHEMES.filter(s => !s.ground);
type Lab = [number, number, number];
const toLab = (hex: string): Lab => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(s => s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const light = ([L, a, b]: Lab) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.min(1, Math.max(0, v)));
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
};
const mix = (a: Lab, b: Lab, share: number) => a.map((v, i) => v * share + b[i] * (1 - share)) as Lab;
const ratio = (a: Lab, b: Lab) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };
/** The share a colour is mixed at in the style sheet, so the test follows it. */
const share = (name: string, of: string) => { const at = new RegExp(`--${name}: color-mix\\(in oklab, var\\(--${of}\\) (\\d+)%`).exec(css); assert.ok(at, `--${name} is not mixed from --${of}`); return Number(at[1]) / 100; };
const accents = FINISH_EFFECTS.map(e => { const at = /oklch\((\S+) (\S+) (\S+)\)/.exec(accentOf({ palette: [] } as unknown as Layer, e.id) ?? ''); assert.ok(at, `${e.id} has no colour of its own in device-look.ts`); const [, l, c, h] = at.map(Number); return { id: e.id, group: e.group, h, lab: [l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)] as Lab }; });

test('names, values and titles read on every bar in every colour scheme', () => {
  const title = share('title', 'dev'), low: string[] = [];
  for (const scheme of DARK) {
    const t = themeOf(scheme), c = (name: string) => toLab(t[`--ff-${name}`]);
    const name = mix(c('text'), c('muted'), share('name', 'ff-text')), see = (what: string, a: Lab, b: Lab) => { if (ratio(a, b) < 4.5) low.push(`${scheme.id} ${what} ${ratio(a, b).toFixed(2)}`); };
    // A device stands on --ff-raised, a side panel on --ff-panel.
    for (const [where, body] of [['device', c('raised')], ['panel', c('panel')]] as const) {
      for (const fill of ['turned', 'chosen']) see(`name on ${where} ${fill}`, name, mix(c('text'), body, share(fill, 'ff-text')));
      see(`name on ${where} well`, name, mix(c('bg'), body, share('well', 'ff-bg')));
      see(`${where} button on`, c('bg'), mix(c('text'), body, share('on', 'ff-text')));
    }
    for (const a of accents) see(`amount of ${a.id}`, c('text'), mix(a.lab, c('bg'), share('chosen', 'dev')));
  }
  for (const a of accents) if (ratio(toLab('#0c0b0a'), mix(a.lab, [0, 0, 0], title)) < 4.5) low.push(`title of ${a.id}`);
  assert.deepEqual(low, []);
});

test('on the rail: a name on its colour, and a word or a lit number on the panel that leans to it', () => {
  const rail = readFileSync('src/ui/shell/rail.css', 'utf8') + readFileSync('src/ui/shell/shell.css', 'utf8'), low: string[] = [];
  const at = (rule: RegExp) => { const found = rule.exec(rail); assert.ok(found, `${rule} is gone`); return Number(found[1]) / 100; };
  const spine = at(/--spine: color-mix\(in oklab, var\(--dev\) (\d+)%, #000/), lit = at(/--lit: color-mix\(in oklab, var\(--dev, var\(--ff-text\)\) (\d+)%, white/), lean = at(/background: color-mix\(in oklab, var\(--dev, var\(--rl-panel\)\) (\d+)%, var\(--rl-panel\)/);
  const black: Lab = [0, 0, 0], ground = at(/--rl-ground: color-mix\(in oklab, var\(--ff-bg\) (\d+)%/), body = at(/--rl-panel: color-mix\(in oklab, var\(--ff-text\) (\d+)%/), word = at(/--rl-name: color-mix\(in oklab, var\(--ff-text\) (\d+)%/);
  for (const a of accents) if (ratio(toLab('#0c0b0a'), mix(a.lab, black, spine)) < 4.5) low.push(`name of ${a.id}`);
  for (const scheme of DARK) {
    const t = themeOf(scheme), text = toLab(t['--ff-text']), floor = mix(toLab(t['--ff-bg']), black, ground), name = mix(text, floor, word);
    for (const a of accents) {
      const panel = mix(a.lab, mix(text, floor, body), lean);
      if (ratio(name, panel) < 4.5) low.push(`${scheme.id} word on ${a.id}`);
      if (ratio(mix(a.lab, [1, 0, 0], lit), panel) < 4.5) low.push(`${scheme.id} lit ${a.id}`);
    }
  }
  assert.deepEqual(low, []);
});

test('no two effects have the same colour', () => {
  for (const a of accents) for (const b of accents) if (a.id < b.id) assert.ok(Math.hypot(...a.lab.map((v, i) => v - b.lab[i])) > .02, `${a.id} and ${b.id}`);
});

test('the effects used most can be told apart at a glance', () => {
  // Lightness counts for less: on a rail the hue is what a hand looks for.
  const most = accents.filter(a => ['colour', 'glow', 'neon', 'split', 'mirror', 'polar', 'warp', 'liquid', 'feedback', 'vhs', 'crt', 'led', 'chrome', 'print'].includes(a.id)); assert.equal(most.length, 14);
  for (const a of most) for (const b of most) if (a.id < b.id) { const far = Math.hypot((a.lab[0] - b.lab[0]) * .4, a.lab[1] - b.lab[1], a.lab[2] - b.lab[2]); assert.ok(far > .05, `${a.id} and ${b.id} are ${far.toFixed(3)} apart`); }
});

test('effects that stand together have colours far apart', () => {
  // Up to twelve stand together, so 30° is the most there could be; 22° with a lighter or fuller tone still tells them apart.
  const hued = accents.filter(a => a.id !== 'chrome'); // silver has none
  for (const a of hued) for (const b of hued) if (a.id < b.id && a.group === b.group) {
    const apart = Math.abs((a.h - b.h + 540) % 360 - 180);
    assert.ok(apart >= 22, `${a.id} and ${b.id} are ${apart}° apart`);
  }
});
