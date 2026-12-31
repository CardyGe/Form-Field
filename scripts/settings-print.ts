/** Every list behind the controls, for every preset and every effect, as one print: the same before and after a change to how they are worked out. npx tsx scripts/settings-print.ts */
import { createHash } from 'node:crypto';
import { PRESETS, applyPreset, createLayer, visibleParameterDefinitions } from '../src/core/project';
import { steadyDefinitions } from '../src/core/steady';
import { FINISH_EFFECTS, addFinishEffect, changedSettings, finishEffectsFor, finishRackEffects, finishSummary, removeFinishEffect, toggleFinishEffect } from '../src/ui/finish-rack';
import { asleep, deviceDefinitions, dialsOf } from '../src/rack/dials';
import { rackEffects, rackKnobs } from '../src/rack/knobs';
import type { Layer } from '../src/shared/types';

const hash = createHash('sha256'), put = (...all: unknown[]) => { for (const one of all) hash.update(JSON.stringify(one) ?? '-'); };
const [part, parts] = (process.argv[2] ?? '1/1').split('/').map(Number);
PRESETS.forEach((preset, i) => {
  if (i % parts !== part - 1) return;
  let layer: Layer = { ...applyPreset(createLayer(preset.kind), preset.id), id: 'print' };
  for (let n = 0; n < 4; n++) { const e = FINISH_EFFECTS[(i * 7 + n * 19) % FINISH_EFFECTS.length]; layer = addFinishEffect(layer, e, visibleParameterDefinitions(layer)); if (n === 1) layer = toggleFinishEffect(layer, e, visibleParameterDefinitions(layer)); if (n === 2) layer = removeFinishEffect(layer, e, visibleParameterDefinitions(layer)); }
  const all = visibleParameterDefinitions(layer), effects = finishRackEffects(layer, all);
  put(all, visibleParameterDefinitions(layer, true), steadyDefinitions(layer), effects.map(e => e.id), finishEffectsFor(layer, all).map(e => [e.id, changedSettings(layer, e, all), finishSummary(layer, e, all)]), rackEffects(layer, all, {}).map(e => e.id), layer);
  for (const id of ['src', 'layer', ...effects.map(e => e.id), FINISH_EFFECTS[i % FINISH_EFFECTS.length].id]) put(dialsOf(layer, id, {}), deviceDefinitions(layer, id), [...asleep(layer, id)], rackKnobs(layer, id, effects, {}));
});
console.log(hash.digest('hex').slice(0, 24));
