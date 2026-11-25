// Characterisation: every saved format opens to the same normalised document it did when the fixture was frozen.
// Fixtures are written once by scripts/make-format-fixtures.ts. Snapshots are written with UPDATE_SNAPSHOTS=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProject } from '../src/core/project';
import { validateShow } from '../src/map/show';
import { validateLiveSettings } from '../src/live/settings';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'formats');
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Sorts object keys and replaces random UUID-shaped ids with id-1, id-2... in first-seen order. */
export function normalise(value: unknown): unknown {
  const ids = new Map<string, string>();
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.replace(UUID, m => { const k = m.toLowerCase(); if (!ids.has(k)) ids.set(k, `id-${ids.size + 1}`); return ids.get(k)!; });
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, walk((v as Record<string, unknown>)[k])]));
    return v;
  };
  return walk(value);
}

const cases: [string, (raw: unknown) => unknown][] = [
  ['studio-v1.formfield', validateProject],
  ['studio-v2.formfield', validateProject],
  ['show-v1.formshow', validateShow],
  ['show-v5.formshow', validateShow],
  ['show-v9.formshow', validateShow],
  ['live-settings.json', validateLiveSettings],
];

test('each saved format opens to the same normalised document', () => {
  for (const [file, open] of cases) {
    const actual = normalise(open(JSON.parse(readFileSync(join(dir, file), 'utf8'))));
    const snapshot = join(dir, file.replace(/\.[^.]+$/, '') + '.snapshot.json');
    if (process.env.UPDATE_SNAPSHOTS === '1') writeFileSync(snapshot, JSON.stringify(actual, null, 2) + '\n');
    assert.ok(existsSync(snapshot), `${file}: missing snapshot (run with UPDATE_SNAPSHOTS=1)`);
    assert.deepEqual(actual, JSON.parse(readFileSync(snapshot, 'utf8')), file);
  }
});
