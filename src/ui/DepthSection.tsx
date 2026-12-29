import { steadily } from '../core/steady';
import { NEON_COLOURS, NEON_FLOWS } from '../rendering/neon';
import { POINTS_FORMS, DEPTH_FROM, DEPTH_VIEWS, RASTER_COLOURS, depthControlVisible } from '../rendering/depth';
import { EXTRA_CHOICES, EXTRAS, extraControlVisible } from '../rendering/extras';
import { FinishParts } from './FinishParts';
import { ChoiceParameter, Parameter } from './LayerControls';
import { signalAnimatable } from './SignalSections';
import type { WarpSectionProps } from './WarpSections';

const CHOICES: Record<string, string[]> = { popFrom: DEPTH_FROM, popShow: DEPTH_VIEWS, rasterColour: RASTER_COLOURS, pointsForm: POINTS_FORMS, pointsColour: RASTER_COLOURS, neonFlow: NEON_FLOWS, neonColour: NEON_COLOURS, ...EXTRA_CHOICES };
const NAMES: Record<string, string> = { pointsAmount: 'Point cloud', neonAmount: 'Neon trails', ...Object.fromEntries(EXTRAS.map(e => [e.keys[0], e.label])) };
const visible: typeof depthControlVisible = (layer, key) => key in EXTRA_KEY ? extraControlVisible(layer, key) : depthControlVisible(layer, key);
const EXTRA_KEY = Object.fromEntries(EXTRAS.flatMap(e => e.keys.map(key => [key, e.id])));
/** Those with more controls than one screen holds, by the key of their amount. */
const PARTS: Record<string, [string, string[]][]> = {
  pointsAmount: [
    ['Dots', ['pointsForm', 'pointsDots', 'pointsSize', 'pointsHeight', 'pointsSoft', 'pointsScatter']],
    ['View', ['pointsTilt', 'pointsTurn', 'pointsBlur', 'pointsFocus', 'pointsFog']],
    ['Light', ['pointsGlow', 'pointsColour']],
    ['Motion', ['pointsSway', 'pointsTurns', 'pointsSpins', 'pointsTravel']],
  ],
  neonAmount: [
    ['Lines', ['neonDetail', 'neonWidth', 'neonLine', 'neonGlow', 'neonPicture', 'neonColour']],
    ['Hairs', ['neonTrail', 'neonLength', 'neonHair', 'neonFlow', 'neonAngle', 'neonCurl', 'neonScale']],
    ['Motion', ['neonCycles', 'neonPulses']],
  ],
  blocksAmount: [
    ['Blocks', ['blocksForm', 'blocksCount', 'blocksHeight', 'blocksGap', 'blocksVary']],
    ['View', ['blocksTilt', 'blocksTurn', 'blocksFace', 'blocksBody', 'blocksFog']],
    ['Motion', ['blocksSway', 'blocksTurns', 'blocksSpins', 'blocksWave', 'blocksWaves']],
  ],
  shatterAmount: [
    ['Break', ['shatterForm', 'shatterCount', 'shatterSpread', 'shatterTumble', 'shatterGap', 'shatterX', 'shatterY']],
    ['Glass', ['shatterSplit', 'shatterEdge', 'shatterGlint']],
    ['Motion', ['shatterHits', 'shatterReturn', 'shatterDrift']],
  ],
  domeAmount: [
    ['Dome', ['domeGlass', 'domeSize', 'domeWidth', 'domeBend', 'domeRipple', 'domeScale', 'domeX', 'domeY']],
    ['Light', ['domeSplit', 'domeFilm', 'domeShimmer', 'domeRim']],
    ['Motion', ['domeHits', 'domeLife', 'domeBurst', 'domeWander']],
    ['Hold', ['domeHold', 'domeStop']],
    ['Build up', ['domeBuild', 'domeRush', 'domeBuilds']],
  ],
  auraAmount: [
    ['Lines', ['auraForm', 'auraSide', 'auraGap', 'auraWidth', 'auraReach']],
    ['Shape', ['auraFrom', 'auraSmooth', 'auraWave']],
    ['Light', ['auraColour', 'auraGlow', 'auraPicture']],
    ['Motion', ['auraRuns']],
  ],
  laserAmount: [
    ['Beams', ['laserForm', 'laserCount', 'laserSpread', 'laserWidth']],
    ['Light', ['laserLight', 'laserSmoke', 'laserColour', 'laserFollow', 'laserPicture']],
    ['Motion', ['laserSweep', 'laserWave', 'laserSweeps']],
  ],
  sparkAmount: [
    ['Sparks', ['sparkForm', 'sparkMany', 'sparkSize', 'sparkTail']],
    ['Light', ['sparkFrom', 'sparkColour', 'sparkGlow', 'sparkPicture']],
    ['Motion', ['sparkTravel', 'sparkWind', 'sparkLives', 'sparkBlink']],
  ],
  vapourAmount: [
    ['Smoke', ['vapourLength', 'vapourCurl', 'vapourScale', 'vapourWisps', 'vapourAngle']],
    ['Light', ['vapourFrom', 'vapourLight', 'vapourTint', 'vapourPicture']],
    ['Motion', ['vapourRuns']],
  ],
  scanAmount: [
    ['Sweep', ['scanForm', 'scanCount', 'scanAngle', 'scanTrail', 'scanKick']],
    ['Light', ['scanLight', 'scanWidth', 'scanWires', 'scanColour', 'scanRest']],
    ['Motion', ['scanRuns']],
  ],
  blobAmount: [
    ['Glass', ['blobForm', 'blobCount', 'blobSize', 'blobMerge', 'blobBevel']],
    ['Lens', ['blobBend', 'blobZoom', 'blobFrost', 'blobSplit']],
    ['Light', ['blobShine', 'blobPicture']],
    ['Motion', ['blobDrift', 'blobTurns']],
  ],
  grateAmount: [
    ['Glasses', ['grateForm', 'grateSpokes', 'grateReach', 'grateLength', 'grateOrders', 'grateTurn']],
    ['Light', ['grateFrom', 'grateLight', 'gratePure', 'gratePicture']],
    ['Motion', ['grateTurns', 'grateBreath']],
  ],
  sinkAmount: [
    ['Hole', ['sinkCount', 'sinkSize', 'sinkPull', 'sinkSwirl', 'sinkX', 'sinkY']],
    ['Light', ['sinkRing', 'sinkDisc', 'sinkSplit']],
    ['Motion', ['sinkOrbit', 'sinkTurns', 'sinkSpins']],
  ],
  refoldAmount: [
    ['Folds', ['refoldForm', 'refoldDepth', 'refoldTurn', 'refoldShift', 'refoldGrow', 'refoldZoom']],
    ['Light', ['refoldLine', 'refoldShade']],
    ['Motion', ['refoldSway', 'refoldSways', 'refoldTurns']],
  ],
  hyperAmount: [
    ['Tiles', ['hyperForm', 'hyperSides', 'hyperMeet', 'hyperZoom', 'hyperTurn']],
    ['Light', ['hyperLine', 'hyperFlip', 'hyperFade']],
    ['Motion', ['hyperDrift', 'hyperDrifts', 'hyperTurns']],
  ],
  smearAmount: [
    ['Stretch', ['smearForm', 'smearAt', 'smearAngle', 'smearTwist']],
    ['Wave', ['smearWave', 'smearScale']],
    ['Light', ['smearSheen', 'smearFade']],
    ['Motion', ['smearSway', 'smearSways', 'smearRuns']],
  ],
  vaultAmount: [
    ['Rings', ['vaultForm', 'vaultCount', 'vaultTurn', 'vaultZoom']],
    ['Centre', ['vaultX', 'vaultY']],
    ['Light', ['vaultDepth', 'vaultLine']],
    ['Motion', ['vaultMove', 'vaultSwing', 'vaultLag', 'vaultTurns']],
  ],
  extrudeAmount: [
    ['Blocks', ['extrudeForm', 'extrudeDepth', 'extrudeFrom', 'extrudeSmooth', 'extrudeAngle', 'extrudeTwist', 'extrudeX', 'extrudeY']],
    ['Light', ['extrudeSide', 'extrudeFill', 'extrudeBack', 'extrudeFade']],
    ['Bands', ['extrudeRib', 'extrudeRibs', 'extrudeRuns']],
    ['Motion', ['extrudeSway', 'extrudeTurns']],
  ],
  wrapAmount: [
    ['Solid', ['wrapForm', 'wrapSize', 'wrapRepeat', 'wrapRelief']],
    ['Pose', ['wrapTilt', 'wrapLean', 'wrapTurn']],
    ['Light', ['wrapShade', 'wrapShine', 'wrapRim', 'wrapBehind']],
    ['Motion', ['wrapSpins', 'wrapSlides', 'wrapSway']],
  ],
  terrainAmount: [
    ['Land', ['terrainForm', 'terrainHeight', 'terrainScale', 'terrainSmooth', 'terrainLines']],
    ['View', ['terrainTilt', 'terrainNear']],
    ['Light', ['terrainGlow', 'terrainShade', 'terrainFog', 'terrainSky']],
    ['Motion', ['terrainRuns', 'terrainSway']],
  ],
  chamberAmount: [
    ['Room', ['chamberForm', 'chamberDepth', 'chamberLens', 'chamberStretch', 'chamberTwist', 'chamberX', 'chamberY']],
    ['Light', ['chamberEdge', 'chamberFrame', 'chamberShade', 'chamberFog']],
    ['Motion', ['chamberRuns', 'chamberTurns', 'chamberSway', 'chamberSways']],
  ],
  flightAmount: [
    ['Sheets', ['flightSheets', 'flightDepth', 'flightSize', 'flightTwist', 'flightScatter']],
    ['Light', ['flightFrom', 'flightEdge', 'flightFog', 'flightPicture']],
    ['Motion', ['flightRuns', 'flightSway']],
  ],
  lakeAmount: [
    ['Water', ['lakeForm', 'lakeLine', 'lakeRipple', 'lakeScale', 'lakeRings']],
    ['Light', ['lakeLight', 'lakeFade', 'lakeBlur', 'lakeTint', 'lakeGlint']],
    ['Motion', ['lakeRuns', 'lakeDrops']],
  ],
  furAmount: [
    ['Coat', ['furLength', 'furFine', 'furBright', 'furClump', 'furComb']],
    ['Light', ['furShine', 'furShade']],
    ['Wind', ['furWind', 'furGusts', 'furAngle', 'furRuns']],
  ],
  weaveAmount: [
    ['Thread', ['weaveForm', 'weaveCount', 'weaveThick', 'weaveFibre']],
    ['Light', ['weaveShade', 'weaveShine', 'weaveCloth']],
    ['Motion', ['weaveLoose', 'weaveRuns', 'weaveTurns']],
  ],
  burnAmount: [
    ['Holes', ['burnFrom', 'burnScale', 'burnRough', 'burnFollow', 'burnLeft']],
    ['Fire', ['burnForm', 'burnRim', 'burnHeat', 'burnAsh', 'burnChar']],
    ['Motion', ['burnSwing', 'burnTurns', 'burnFlicker', 'burnRuns']],
  ],
  joltAmount: [
    ['Breaks', ['joltSlices', 'joltBlocks', 'joltSize', 'joltShift', 'joltStretch']],
    ['Look', ['joltSplit', 'joltInvert', 'joltLines']],
    ['Timing', ['joltHits', 'joltHold', 'joltSteps', 'joltChance']],
  ],
  aerialAmount: [
    ['Echoes', ['aerialGhost', 'aerialGhosts']],
    ['Hold', ['aerialBend', 'aerialSkew', 'aerialRoll', 'aerialRolls']],
    ['Look', ['aerialSnow', 'aerialRainbow', 'aerialColour', 'aerialHum', 'aerialSoft']],
  ],
  meterAmount: [
    ['Monitor', ['meterForm', 'meterHeight', 'meterFine', 'meterFlip', 'meterMirror', 'meterInner']],
    ['Light', ['meterLight', 'meterColour', 'meterGlow', 'meterGrid', 'meterPicture']],
    ['Motion', ['meterTurns']],
  ],
  wobbAmount: [
    ['Field', ['wobbForm', 'wobbForce', 'wobbWaves']],
    ['Tube', ['wobbLines', 'wobbWidth', 'wobbColour', 'wobbGlow']],
    ['Light', ['wobbPile', 'wobbSplit', 'wobbPicture']],
    ['Motion', ['wobbRuns']],
  ],
};

/** The controls of any effect made only of sliders and choices: the Depth family and those of rendering/extras. */
export function DepthSection({ keys, layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: WarpSectionProps & { keys: string[] }) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const shown = steadily(layer, visible);
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !shown(key)) return null;
    const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
    if (CHOICES[key]) return <div key={key} title={d.description}><ChoiceParameter label={d.label} name={d.label} options={CHOICES[key]} value={value} disabled={disabled} onChange={n => set(key, n)} /></div>;
    return <Parameter key={key} definition={d} value={value} animated={!!layer.modulations[key]} readOnly={disabled} onChange={n => set(key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  const [amount, ...rest] = keys, parts = PARTS[amount];
  if (!parts) return <>{keys.map(row)}</>;
  return <>{row(amount)}{shown(rest[0]) && <FinishParts key={amount} name={NAMES[amount]} parts={parts} row={row} />}</>;
}
