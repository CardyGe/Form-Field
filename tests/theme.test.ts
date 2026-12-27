import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTheme, contrastRatio } from '../src/ui/theme';
import { schemeFrom, SCHEMES, themeOf } from '../src/ui/scheme';

test('theme meets contrast floors at every contrast setting', () => {
  for (const contrast of [0, 0.5, 1]) {
    const t = makeTheme({ base: '#111214', accent: '#c6ef6a', contrast });
    const ratio = (a: string, b: string) => contrastRatio(t[a as '--ff-bg'], t[b as '--ff-bg']);
    const at = `contrast ${contrast}`;
    assert.ok(ratio('--ff-text', '--ff-bg') >= 7, `text/bg ${at}`);
    assert.ok(ratio('--ff-text', '--ff-panel') >= 7, `text/panel ${at}`);
    assert.ok(ratio('--ff-muted', '--ff-panel') >= 4.5, `muted/panel ${at}`);
    assert.ok(ratio('--ff-faint', '--ff-raised') >= 4.5, `faint/raised ${at}`);
    assert.ok(ratio('--ff-edge', '--ff-panel') >= 3, `edge/panel ${at}`);
    assert.ok(ratio('--ff-line2', '--ff-panel') >= 1.6, `line2/panel ${at}`);
    assert.ok(ratio('--ff-accent-ink', '--ff-accent') >= 7, `accent-ink/accent ${at}`);
    for (const k of ['--ff-live', '--ff-next', '--ff-warn', '--ff-sound', '--ff-midi']) {
      assert.ok(ratio(k, '--ff-panel') >= 3, `${k}/panel ${at}`);
    }
    assert.notEqual(t['--ff-bg'].toLowerCase(), '#000000');
    assert.notEqual(t['--ff-text'].toLowerCase(), '#ffffff');
  }
});

test('a light theme meets the same floors, so the text moves away from the background', () => {
  const t = makeTheme({ base: '#f2f2f0', accent: '#2f5d0a', contrast: 0.5 });
  const ratio = (a: string, b: string) => contrastRatio(t[a as '--ff-bg'], t[b as '--ff-bg']);
  assert.ok(ratio('--ff-faint', '--ff-raised') >= 4.5);
  assert.ok(ratio('--ff-edge', '--ff-panel') >= 3);
});

test('every colour scheme can be read, and the first is the look the app has always had', () => {
  const first = themeOf(SCHEMES[0]);
  assert.deepEqual([first['--ff-bg'], first['--ff-panel'], first['--ff-raised'], first['--ff-accent']], ['#121110', '#1b1a19', '#242322', '#ff6a2b']);
  for (const s of SCHEMES) {
    const t = themeOf(s), ratio = (a: string, b: string) => contrastRatio(t[a as '--ff-bg'], t[b as '--ff-bg']);
    for (const [a, b, floor] of [['text', 'panel', 7], ['muted', 'panel', 4.5], ['muted', 'raised', 4.5], ['faint', 'raised', 4.5], ['edge', 'panel', 3], ['accent', 'panel', 4.5], ['accent', 'raised', 4.5], ['accent-ink', 'accent', 7], ['live', 'panel', 3], ['warn', 'panel', 3], ['midi', 'panel', 3]] as const)
      assert.ok(ratio(`--ff-${a}`, `--ff-${b}`) >= floor, `${s.name}: ${a} on ${b} ${ratio(`--ff-${a}`, `--ff-${b}`)}`);
  }
  assert.equal(new Set(SCHEMES.map(s => s.id)).size, SCHEMES.length);
});

test('an unknown saved scheme falls back to the first', () => {
  for (const id of [null, undefined, 7, 'gone']) assert.equal(schemeFrom(id), SCHEMES[0]);
  assert.equal(schemeFrom('mono').name, 'Mono');
});
