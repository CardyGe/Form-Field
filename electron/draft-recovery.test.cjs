'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { draftRecovery } = require('./draft-recovery.cjs');
const project = { schemaVersion: 1, id: 'p', name: 'Picture', seed: 1, layers: [], embeddedPicture: 'data:image/png;base64,' + 'x'.repeat(6 * 1024 * 1024) };
test('restart keeps large embedded bytes and associations; queued cleanup cannot resurrect a draft', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'draft-recovery-'));
  try {
    const file = path.join(dir, 'draft.json'), store = draftRecovery(file);
    assert.equal(await store.load(), null);
    const value = { version: 1, sourceId: 's', sourceProjectId: 'p', project, studio: { ...project, id: 'own' }, copy: { sceneId: 'scene', replaces: null } };
    await store.save(value);
    assert.deepEqual(await draftRecovery(file).load(), value);
    await Promise.all([store.save(value), store.save(null)]);
    assert.equal(await draftRecovery(file).load(), null);
    await fs.writeFile(file, '{damaged');
    const damaged = draftRecovery(file);
    await assert.rejects(damaged.load());
    await assert.rejects(damaged.save(null));
    assert.equal(await fs.readFile(file, 'utf8'), '{damaged');
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
