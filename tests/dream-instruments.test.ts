import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { INSTRUMENTS, INSTRUMENT_PARAMETERS } from '../src/core/instruments';
import { arabesqueGLSL } from '../src/rendering/arabesque';
import { blacklightGLSL } from '../src/rendering/blacklight';
import { opFoldGLSL } from '../src/rendering/op-fold';
import { rosettesGLSL } from '../src/rendering/rosettes';

const BODIES = { arabesque: arabesqueGLSL, blacklight: blacklightGLSL, rosettes: rosettesGLSL, opfold: opFoldGLSL };
const PER_LOOP = /per loop|there and back|How often each flower/;

test('Arabesque, Blacklight, Rosettes, Op Fold: whatever repeats in a loop repeats a whole number of times, in every look', () => {
  for (const kind of Object.keys(BODIES) as (keyof typeof BODIES)[]) {
    const cycles = INSTRUMENT_PARAMETERS[kind].filter(d => PER_LOOP.test(d.description ?? ''));
    assert.ok(cycles.length >= 3, kind);
    for (const d of cycles) {
      assert.equal(d.step, 1, d.key);
      for (const look of INSTRUMENTS.find(i => i.kind === kind)!.looks) assert.ok(Number.isInteger(look.params?.[d.key] ?? d.default), `${look.id} ${d.key}`);
    }
  }
});

test('Arabesque, Blacklight, Rosettes, Op Fold: every slider reaches the picture', () => {
  for (const kind of Object.keys(BODIES) as (keyof typeof BODIES)[]) for (const d of INSTRUMENT_PARAMETERS[kind])
    if (/^(lace|doodle|rose|crease)[A-Z]/.test(d.key)) assert.ok(BODIES[kind].includes(`u${d.key[0].toUpperCase()}${d.key.slice(1)}`), d.key);
});
