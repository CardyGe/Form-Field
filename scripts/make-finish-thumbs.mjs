// Renders the Add effect thumbnails with the real effects on one shared source.
// Run: node scripts/make-finish-thumbs.mjs [--only=id,id]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'work/finish-thumbs');
const assets = path.join(root, 'src/ui/assets/finish');
const RECIPES = {
  colour: { saturation: 1.8, hue: 1.1 }, tone: { toneContrast: 1.8, toneGamma: .72 }, balance: { gradeTemperature: .85, gradeTint: .3 },
  gradient: { gradMix: 1, gradPalette: 10 }, key: { keyMix: 1, keyLow: .42, keySoftness: .05 }, glow: { glowMix: 1.7, glowThreshold: .32, glowSize: .62 },
  split: { splitAmount: 34, splitSamples: 9 }, print: { printMix: 1, printSize: 15 }, flat: { toonMix: 1, toonBands: 4, toonOutline: 2.5 },
  time: { slitShift: 1, slitSpan: 70, slitShape: 4, slitBlocks: 5, slitSlices: 8 }, feedback: { echo: 1, echoZoom: 1.035, echoRotate: 1.5, echoHue: -3, echoWindow: .55, echoRound: 1, echoSquare: 1, echoBlend: 1 },
  warp: { bendAmount: .5, bendField: 5 }, liquid: { liquidAmount: .3, liquidStyle: 0, liquidScale: 1.6 },
  led: { ledAmount: 1, ledSize: 44, ledShape: 0, ledDot: .8, ledBrightness: 2, ledGlow: .6 }, chars: { charAmount: 1, charSize: 72, charContrast: 1.3, charSet: 4, charWeight: .4, charGlow: .4, charFill: .06 }, tiles: { tileAmount: 1, tileStyle: 3, tileSize: 90, tileRelief: .7, tileShine: .6 },
  lumaWarp: { lumaWarpAmount: .6, lumaWarpMode: 2, lumaWarpSoft: .5 }, polar: { polarAmount: 1, polarMode: 2, polarRepeats: 3 }, mirror: { mirrorAmount: 1, mirrorMode: 3, mirrorSegments: 6 },
  // The source turned near upright, so the sideways tape wobble and torn rows cut across its bands and read at 240 px.
  vhs: { rotation: 1.2, vhsAmount: 1, vhsTracking: 1, vhsBleed: 1, vhsNoise: 1, vhsHeadSwitch: 1, vhsAge: .6, vhsRoll: 1 },
  drop: { dropAmount: 1, dropChance: .45, dropBands: 9, dropFill: 1 },
  crt: { crtAmount: 1, crtCurve: .3, crtLines: 120, crtLineDepth: .9, crtMask: 1, crtMaskSize: 10, crtCorners: .7, crtBezel: 1, crtGlow: .6, crtBrightness: 1.65 },
  jpeg: { jpegAmount: 1, jpegQuality: 0, jpegBlock: 28, jpegChroma: 1, jpegGlitch: .3 },
  databend: { databendAmount: 1, databendMode: 5, databendSplit: .6, databendRows: 40, databendDistance: 240 },
  // Almost the whole range sorted down runs as tall as the card, on the source turned a quarter, so its bands and the
  // streaks both run straight down.
  pop: { popAmount: 1, popSoft: .45, popTiltY: .8 }, raster: { rasterAmount: 1, rasterLines: 26, rasterWidth: 7, rasterHeight: .5 }, rays: { rayAmount: 1.2, rayDim: .5, rayStreaks: .8 },
  neon: { neonAmount: 1, neonDetail: .2, neonWidth: 7, neonGlow: .6 }, cloud: { pointsAmount: 1, pointsForm: 1, pointsSize: 5, pointsGlow: .15 },
  mosh: { moshAmount: 1, moshPush: 3, moshBlock: 44 },
  sort: { rotation: 1.5708, sortAmount: 1, sortShape: 0, sortAngle: 90, sortLow: .05, sortHigh: .95, sortLength: 2048, sortChance: 1 },
  maze: { mazeAmount: 1, mazeSize: 62, mazeRelief: .8 }, chrome: { chromeAmount: 1, chromeSoft: .7, chromeRelief: .7, chromeCover: .8 },
  blocks: { blocksAmount: 1, blocksCount: 14, blocksHeight: .75, blocksGap: .16 }, arc: { arcAmount: 1, arcCount: 4, arcSize: 1.6, arcWidth: 6, arcGlow: 1.2, arcPicture: .1 },
  bokeh: { bokehAmount: 1, bokehSize: 1, bokehMany: 5, bokehBlur: .9, bokehLight: 1.2 }, cutup: { cutupAmount: 1, cutupLevels: 3, cutupLine: 9 },
  shatter: { shatterAmount: 1, shatterCount: 4, shatterHits: 0, shatterGap: .5, shatterEdge: .9 }, rain: { rainAmount: 1, rainSize: 3, rainDrops: .8, rainFog: .3, rainShine: .8 },
  dome: { domeAmount: 1, domeGlass: 1, domeHits: 0, domeSize: .43, domeWidth: .5, domeScale: 3, domeRim: 1 },
  track: { trackAmount: 1, trackCount: 3, trackSize: .8, trackWidth: 5, trackText: 0, trackLinks: 1 }, punch: { punchAmount: 1, punchHits: 0, punchZoom: .8, punchShake: .5, punchBlur: 1, punchSplit: 1 },
  aura: { auraAmount: 1, auraGap: .07, auraWidth: 5, auraFrom: .5 },
  laser: { laserAmount: 1, laserCount: 9, laserWidth: 7, laserLight: 1.5, laserPicture: .25 },
  spark: { sparkAmount: 1, sparkSize: 14, sparkMany: 3, sparkTail: .6, sparkPicture: .3 },
  vapour: { vapourAmount: 1, vapourLength: .8, vapourPicture: .3, vapourLight: 1.5 },
  scan: { scanAmount: 1, scanTrail: .5, scanWidth: 7, scanWires: 1, scanForm: 2 },
  blob: { blobAmount: 1, blobCount: 5, blobSize: .6, blobShine: 1 },
  grate: { grateAmount: 1, grateFrom: .8, grateLight: 2, gratePicture: .25 },
  sink: { sinkAmount: 1, sinkSize: .26, sinkOrbit: 0 },
  water: { waterAmount: 1, waterScale: 3, waterLight: 1.6 },
  defocus: { defocusAmount: 1, defocusKeep: .1 },
  refold: { refoldAmount: 1, refoldDepth: 3 },
  hyper: { hyperAmount: 1, hyperSides: 5, hyperMeet: 4 },
  smear: { smearAmount: 1, smearAt: .2, smearWave: .6 },
  vault: { vaultAmount: 1, vaultCount: 5 },
  extrude: { extrudeAmount: 1, extrudeFrom: .72, extrudeDepth: .9, extrudeForm: 1, extrudeAngle: -70 },
  wrap: { wrapAmount: 1, wrapSize: .9 },
  terrain: { terrainAmount: 1, terrainHeight: .6 },
  chamber: { chamberAmount: 1, chamberEdge: .7 },
  flight: { flightAmount: 1, flightFrom: .72, flightEdge: 1 },
  lake: { lakeAmount: 1, lakeLine: .45 },
  silk: { silkAmount: 1, silkDepth: .7 },
  fur: { furAmount: 1, furLength: .7, furFine: .25 },
  brush: { brushAmount: 1, brushSize: .6, brushRelief: .8 },
  weave: { weaveAmount: 1, weaveCount: 26 },
  burn: { burnAmount: .5, burnSwing: 0, burnScale: 2 },
  jolt: { joltAmount: 1, joltHold: 1, joltSteps: 1, joltShift: .8 },
  aerial: { aerialAmount: 1, aerialGhost: .8, aerialBend: .8 },
  circuit: { circuitAmount: 1, circuitLines: 112, circuitSwap: .5 },
  meter: { meterAmount: 1, meterLight: 1.5 },
  wobb: { wobbAmount: 1, wobbLines: 60, wobbForce: .7 },
  strata: { strataAmount: 1, strataAngle: 90, strataDensity: .42, strataWidth: 4, strataFill: .3, strataColours: 10 },
};
// --only=warp,liquid renders just those, so the thumbnails already in the app stay byte for byte.
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean);
for (const id of only ?? []) if (!(id in RECIPES)) throw new Error('No recipe for ' + id);
const chosen = Object.fromEntries(Object.entries(RECIPES).filter(([id]) => !only || only.includes(id)));
await fs.mkdir(out, { recursive: true }); await fs.mkdir(assets, { recursive: true });
await build({ stdin: { contents: "export {StudioRenderer} from './src/rendering/StudioRenderer';export {createProject,createLayer} from './src/core/project';", resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: path.join(out, 'renderer.js'), loader: { '.png': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'error' });
await fs.writeFile(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><canvas id="a" width="480" height="240"></canvas>');
await fs.writeFile(path.join(out, 'main.cjs'), `const {app,BrowserWindow}=require('electron');app.commandLine.appendSwitch('user-data-dir',${JSON.stringify(path.join(out, 'profile'))});app.whenReady().then(()=>{const w=new BrowserWindow({show:false,width:640,height:400,webPreferences:{backgroundThrottling:false,contextIsolation:true}});w.loadFile(${JSON.stringify(path.join(out, 'index.html'))});});`);
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(out, 'main.cjs')], env });
try {
  const page = await app.firstWindow();
  await page.waitForLoadState();
  const images = await page.evaluate(async recipes => {
    const m = await import('./renderer.js'), renderer = new m.StudioRenderer(document.querySelector('#a')), result = {};
    for (const [id, params] of Object.entries(recipes)) {
      const layer = m.createLayer('surface'); layer.params.seed = 1729; Object.assign(layer.params, params);
      const project = { ...m.createProject(), background: '#111114', transparent: false, layers: [layer] };
      await renderer.prepare(project);
      const bytes = await renderer.exportPNG(project, 2.2, 480, 240, 1);
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(240, 120); canvas.getContext('2d').drawImage(bitmap, 0, 0, 240, 120);
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: .82 });
      result[id] = [...new Uint8Array(await blob.arrayBuffer())];
    }
    return result;
  }, chosen);
  for (const [id, bytes] of Object.entries(images)) await fs.writeFile(path.join(assets, `${id}.jpg`), Buffer.from(bytes));
  console.log(`Wrote ${Object.keys(images).length} thumbnails`);
} finally { await app.close(); }
