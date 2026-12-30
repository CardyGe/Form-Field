/**
 * How a setting's number reads: 100 is a full bar, and what runs both ways goes from -100 to 100. Only a count (6), an angle (45°),
 * a rate in a loop (×2) and the layer's size (100%) read as what they are. Typing uses the same numbers; what is kept never changes. Pure.
 */
import type { ParameterDefinition } from '../shared/types';

/** Whole times in one loop. By key, as nothing else about a setting says so. */
export const RATES: ReadonlySet<string> = new Set(('cycles toonCycles slitScroll printScroll charSwaps vhsRoll databendCycles splitTravel gradCycles bendCycles liquidCycles polarTravel mirrorTurns sortSwing sortSpin moshKeys popTurns rasterTurns pointsTurns pointsSpins pointsTravel neonCycles neonPulses rayTurns chromeTurns chromeCycles blocksTurns blocksSpins blocksWaves arcStrikes bokehTurns cutupCuts shatterHits rainFalls domeHits punchHits '
  + 'panelCycle sandCycle cuts switches ringFlow prismSpin soundFlow soundBeats soundSpin totemCycle totemTurns strandClimb strandTwinkle rodRoll lampRise agateTravel agateFlow dotPulse dotTurn barSlide barTravel barHits barScroll barSteps barCycle moireSlide moireCycle raySpin rayChases rayDrift rayCycle naveTravel naveRuns naveCycle shardBeats shardCycle '
  + 'eyeGlances eyeBlinks eyePulses eyeStream eyeDive eyeCycle holeSpin holeOrbit holePulses holeCycle infTurn infRun infPulses infOrbit infCycle ferroOrbit ferroPulses ferroTurn ferroClimb ferroLamps ferroCycle medusaPulses medusaRise medusaTurn medusaSparks medusaCycle boltStrikes boltTurn boltCycle swarmMorphs swarmBursts swarmTurn swarmCycle '
  + 'hallMoves hallWaves hallPulses hallCycle voxMoves voxTurn voxBursts voxCycle afterMoves afterTurn laceGrows laceTurn laceTravel roseTravel domeBuilds laceCycle doodleTravel doodleRedraws doodleSpin doodleFlow doodleWaves doodleCycle roseDrift roseFlow roseTurn roseSwells roseCycle creaseFly creaseMoves creaseRun creaseCycle '
  + 'foldPathCycles spin sculptCycle sculptLineRun sculptRoll colorRun emberPhrases reelLoops turns cellLightCycles orbitTurns patFly patOpen orbitCycles orbitBackgroundCycles orbitColourCycles cloudBeats zoomCycles morphs scoreRepeat dashSpeed tumbleX tumbleY auraRuns laserSweeps sparkLives vapourRuns scanRuns blobTurns grateTurns sinkTurns sinkSpins waterRuns defocusTurns refoldSways refoldTurns hyperDrifts hyperTurns smearSways smearRuns vaultTurns extrudeTurns extrudeRuns wrapSpins wrapSlides terrainRuns chamberRuns chamberTurns chamberSways flightRuns lakeRuns lakeDrops silkRuns furRuns brushTurns weaveRuns weaveTurns burnTurns burnRuns joltHits aerialRolls circuitDeals meterTurns wobbRuns').split(' '));
/** Kept in degrees. Angles kept in radians are told by their range. */
export const DEGREES: ReadonlySet<string> = new Set('glowStreakAngle printAngle tileLight keyHue keyHueRange splitAngle bendAngle lumaWarpAngle mirrorAngle sortAngle strataAngle popLightAngle rasterTilt rasterTurn pointsTilt pointsTurn neonAngle blocksTilt blocksTurn bokehTurn formLight orbitHeading structureRotation spokeOffsetAngle vapourAngle scanAngle grateTurn defocusAngle refoldTurn hyperTurn smearAngle vaultTurn extrudeAngle wrapTilt wrapLean wrapTurn terrainTilt furAngle'.split(' '));

export interface Units { /** With its mark. */ show(value: number): string; /** The number alone. */ plain(value: number): string; parse(text: string): number | null }
type Of = Pick<ParameterDefinition, 'key' | 'min' | 'max' | 'step'>;

/** From a kept value to the number shown, and back. */
function scale(d: Of): { to(v: number): number; from(n: number): number; places: number; before: string; after: string } {
  const by = (k: number, places: number, before = '', after = '') => ({ to: (v: number) => v * k, from: (n: number) => n / k, places, before, after });
  if (d.key === 'transform.scale') return by(100, 0, '', '%');
  if (d.key === 'transform.rotation' || Math.abs(d.max - Math.PI) < .01 && d.min < 0) return by(180 / Math.PI, 0, '', '°');
  if (DEGREES.has(d.key)) return by(1, 0, '', '°');
  if (RATES.has(d.key)) return by(1, 0, '×');
  if (d.step >= .5) return by(1, d.step % 1 ? 1 : 0);
  const places = d.step < .001 ? 2 : 0;
  if (d.min < 0 && d.max > 0) return { to: v => v / (v < 0 ? -d.min : d.max) * 100, from: n => n * (n < 0 ? -d.min : d.max) / 100, places, before: '', after: '' };
  return { to: v => (v - d.min) / (d.max - d.min) * 100, from: n => d.min + n / 100 * (d.max - d.min), places, before: '', after: '' };
}
export function unitsOf(d: Of): Units {
  const s = scale(d), plain = (value: number) => String(Number(s.to(value).toFixed(s.places)) + 0);
  return { plain, show: value => s.before + plain(value) + s.after,
    parse: text => {
      const bare = text.trim().replace(/[×x°%]/g, '').replace(/[−–]/, '-').replace(',', '.'), n = bare ? Number(bare) : NaN;
      if (!Number.isFinite(n)) return null;
      return Math.min(d.max, Math.max(d.min, d.step === 1 ? Math.round(s.from(n)) : Number(s.from(n).toFixed(7))));
    } };
}
/** A setting of a screen's own, as Camera's are: one in seconds or degrees says so, the rest read as a layer's do. */
export function plainUnits(d: Omit<Of, 'key'> & { unit?: string }): Units {
  if (!d.unit) return unitsOf({ ...d, key: '' });
  const plain = (value: number) => String(Number(value.toFixed(d.step >= 1 ? 0 : d.step >= .1 ? 1 : 2)) + 0);
  return { plain, show: value => plain(value) + d.unit, parse: text => {
    const bare = text.trim().replace(/[s°]$/, '').replace(/[−–]/, '-').replace(',', '.').trim(), n = bare ? Number(bare) : NaN;
    return Number.isFinite(n) ? Math.min(d.max, Math.max(d.min, d.step >= 1 ? Math.round(n) : n)) : null;
  } };
}
