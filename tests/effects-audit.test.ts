import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject, createLayer, validateProject } from '../src/core/project';
import { FINISH_PARAMETERS } from '../src/core/finishing';
import { currentRows, driverRows, lumaSigma } from '../src/rendering/warp';

const reopened = (change: (params: Record<string, number>) => void) => {
  const project = { ...createProject(), layers: [createLayer('surface')] };
  change(project.layers[0].params);
  return validateProject(JSON.parse(JSON.stringify(project))).layers[0].params.charBrightness;
};
test('Characters saved before Brightness keep their look; a layer without them gets the new start', () => {
  const start = FINISH_PARAMETERS.find(p => p.key === 'charBrightness')!.default;
  assert.equal(reopened(p => { p.charAmount = .7; delete p.charBrightness; }), 1);
  assert.equal(reopened(p => { delete p.charBrightness; }), start);
  assert.equal(reopened(p => { p.charAmount = 1; p.charBrightness = 2; }), 2);
});
test('the Luma driver keeps four rows per sigma and never skips frame pixels', () => {
  for (const height of [270, 540, 1080, 2160]) for (let soft = 0; soft <= 1; soft += .05) {
    const rows = driverRows(soft, height);
    assert.ok(rows <= height && rows >= Math.min(height, height / 8), `${height} ${soft}`);
    if (soft > 0) assert.ok(rows === height || rows * lumaSigma(soft) >= 4 - 1e-9, `${height} ${soft}`);
  }
  assert.equal(driverRows(0, 1080), 1080);
});
test('fine Liquid noise bakes at twice the rows', () => {
  assert.deepEqual([currentRows(2, 3), currentRows(8, 3), currentRows(8, 5)], [540, 540, 1080]);
});
