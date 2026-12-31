/** What the lists behind the controls cost, on every instrument with seven effects: npx tsx scripts/bench-settings.ts */
import { createLayer, visibleParameterDefinitions } from '../src/core/project';
import { INSTRUMENT_KINDS } from '../src/core/instruments';
import { FINISH_EFFECTS, addFinishEffect, finishRackEffects } from '../src/ui/finish-rack';
import { deviceDefinitions, asleep } from '../src/rack/dials';
import { rackEffects, rackKnobs } from '../src/rack/knobs';
import { steadyDefinitions } from '../src/core/steady';
import { evaluateLayer } from '../src/core/timeline';
import type { Layer } from '../src/shared/types';

const kinds = ['graphic', 'sculpture', 'surface', ...INSTRUMENT_KINDS] as Layer['kind'][], effects = ['led', 'smear', 'strata', 'feedback', 'chrome', 'mirror', 'sort'].map(id => FINISH_EFFECTS.find(e => e.id === id)!);
const layers = [...new Set(kinds)].map(kind => effects.reduce((l, e) => addFinishEffect(l, e, visibleParameterDefinitions(l)), createLayer(kind)));
const jobs: Record<string, (l: Layer) => unknown> = {
  visibleParameterDefinitions: l => visibleParameterDefinitions(l), steadyDefinitions: l => steadyDefinitions(l), 'finishRackEffects, list given': l => finishRackEffects(l, lists.get(l.kind)!), rackEffects: l => rackEffects(l, visibleParameterDefinitions(l), {}),
  'rackKnobs, instrument': l => rackKnobs(l, 'src', effects, {}), 'rackKnobs, effect': l => rackKnobs(l, 'led', effects, {}), 'settings of 8 devices': l => ['src', ...effects.map(e => e.id)].map(id => [deviceDefinitions(l, id), asleep(l, id)]), evaluateLayer: l => evaluateLayer(l, 1),
};
const lists = new Map(layers.map(l => [l.kind, visibleParameterDefinitions(l)]));
for (const [name, job] of Object.entries(jobs)) { const all: [number, string][] = []; for (let round = 0; round < 3; round++) for (const l of layers) { const fresh = { ...l, params: { ...l.params } }, from = performance.now(); job(fresh); if (round) all.push([performance.now() - from, l.kind]); }
  all.sort((a, b) => a[0] - b[0]); console.log(`${name.padEnd(30)} ${all[all.length >> 1][0].toFixed(2)} ms, most ${all.at(-1)![0].toFixed(1)} (${all.at(-1)![1]})`); }
