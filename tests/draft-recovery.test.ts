import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLayer, createProject } from '../src/core/project';
import { readDraftRecovery } from '../src/ui/studio-edit';
const { draftRecovery } = createRequire(import.meta.url)('../electron/draft-recovery.cjs');

test('validated embedded image draft roundtrips through atomic disk recovery without changing either saved picture', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'image-draft-'));
  try {
    const file = join(directory, 'draft.json'), own = createProject(), draft = createProject();
    const image = createLayer('image');
    image.image = { name: 'Pixel.png', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9xkAAAAASUVORK5CYII=', width: 1, height: 1, fit: 'contain' };
    draft.layers = [image];
    const value = readDraftRecovery({ version: 1, sourceId: 'src', sourceProjectId: 'original', shapeName: 'Picture', from: 'perform', project: draft, studio: own })!;
    await draftRecovery(file).save(value);
    const restored = readDraftRecovery(await draftRecovery(file).load())!;
    assert.deepEqual(restored.project, value.project);
    assert.deepEqual(restored.studio, value.studio);
    assert.equal(restored.project.layers[0].image?.dataUrl, image.image.dataUrl);
    assert.equal(await readFile(file, 'utf8'), JSON.stringify(value));
    assert.throws(() => readDraftRecovery({ ...value, version: 2 }));
    assert.equal(readDraftRecovery(null), null);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
