import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { KIND_LABELS } from '../src/core/library';
import { createLayer, createProject } from '../src/core/project';
import type { LayerKind } from '../src/shared/types';

const { validateProject } = createRequire(import.meta.url)('../electron/export-manager.cjs');

// The desktop side keeps its own list of layer kinds; one missing there can be played but never saved or exported.
for (const kind of Object.keys(KIND_LABELS) as LayerKind[]) test(`the desktop app saves and exports a ${kind} layer`, () => {
  assert.equal(validateProject({ ...createProject(), layers: [createLayer(kind)] }).layers[0].kind, kind);
});
