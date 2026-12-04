// Fluted Glass model: the breath, safety tiers and governor. Pure maths; the renderer only reads the frame.
const TAU = Math.PI * 2;
export const LOBE = .5; // one marble lobe in field units: the shift at which the default marble's correlation halves (measured .48)
export const FLOW_REACH = 1.5 * LOBE, SWAY_REACH = .3 * LOBE, ORBIT_REACH = .6 * LOBE; // distances at slider 1

export interface FluteTier { name: 'Gentle' | 'Show' | 'Open'; contrast: number; flowHz: number; edgeHz: number; pixelFloor: number; driftRate: number; breathFloor: number }
// index = glassSafety
export const FLUTE_TIERS: readonly FluteTier[] = [
  { name: 'Gentle', contrast: .2, flowHz: 1, edgeHz: 3, pixelFloor: 3, driftRate: .05, breathFloor: 8 },
  { name: 'Show', contrast: .4, flowHz: 2.5, edgeHz: 3, pixelFloor: 2, driftRate: .12, breathFloor: 4 },
  { name: 'Open', contrast: 1, flowHz: Infinity, edgeHz: Infinity, pixelFloor: 2, driftRate: Infinity, breathFloor: 0 },
];

type Params = Record<string, number>;
const num = (p: Params, key: string, fallback: number) => Number.isFinite(p[key]) ? p[key] : fallback;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fract = (v: number) => v - Math.floor(v);
const positive = (v: number, fallback: number) => v > 0 && Number.isFinite(v) ? v : fallback;
const unit = (p: Params, key: string, fallback: number) => clamp(num(p, key, fallback), 0, 1);

/** The rib luminance moved toward `body` just far enough that Michelson |rib - body| / (rib + body) <= cap. */
export function capContrast(rib: number, body: number, cap: number): number {
  if (cap >= 1 || !(rib + body > 0) || Math.abs(rib - body) / (rib + body) <= cap) return rib;
  return rib > body ? body * (1 + cap) / (1 - cap) : body * (1 - cap) / (1 + cap);
}

export type FluteLimit = 'breath' | 'flow' | 'drift' | 'ribs';
export const FLUTE_CHOICES: Record<string, string[]> = { glassSafety: FLUTE_TIERS.map(t => t.name) };
export interface FluteFrame { window: number; pitch: number; warp: number; seamA: number; seamB: number; flowA: number; flowB: number; flowMix: number; flowDist: number; orbit: number; swayAmp: number; angle: number; drift: number; contrast: number; soft: number; floorPx: number; edgeHz: number; flowRate: number; driftRate: number; limits: FluteLimit[] }

// Everything that shapes the governor; read once per call from the loose parameter bag.
const read = (p: Params) => ({
  tier: Math.round(clamp(num(p, 'glassSafety', 1), 0, 2)), motion: unit(p, 'motion', 1), cycles: Math.max(1, Math.round(num(p, 'cycles', 1))),
  open: clamp(num(p, 'paneOpen', .7), .35, 1), breath: unit(p, 'paneBreath', .8), width: unit(p, 'fluteWidth', .285), rib: unit(p, 'fluteRib', .3),
  flow: unit(p, 'marbleFlow', .5), drift: unit(p, 'marbleDrift', .5), sway: unit(p, 'fluteSway', .3),
  warp: unit(p, 'warp', 0), warpScale: clamp(num(p, 'warpScale', 1.2), .25, 6), spread: clamp(num(p, 'marbleSpread', 1.4), .4, 3),
});
type Knobs = ReturnType<typeof read>;

/** LOBE as the luminance sees it: the colour ramp covers ~spread/1.4 times the default turns per unit of field, so lobes shrink above the default Spread. */
export const lobeAt = (spread: number) => LOBE / Math.max(1, spread / 1.4);

const smooth = (t: number) => t * t * (3 - 2 * t);
/** Window and pitch (frame-height units, clamped to 12..60 ribs) at breath fraction x with swing scale g. Width is a position from 60 ribs across the narrowest window to 12 across the widest, built from constants only, so ribs never move when the window grows and it works at any shape. */
function shape(x: number, g: number, k: Knobs, aspect: number) {
  const b = 1 - k.motion * g * (1 - smooth(1 - Math.abs(2 * x - 1)));
  const window = k.open + (1 - k.open) * k.breath * b, wide = k.open + (1 - k.open) * k.breath;
  const pMin = k.open * aspect / 60 / (1 - .47 * k.breath), base = pMin * (wide * aspect / 12 / pMin) ** k.width; // log-lerp pMin..pMax
  return { window, pitch: clamp(base * (1 - .47 * k.breath * (1 - b)), window * aspect / 60, window * aspect / 12) };
}

interface Governor { g: number; f: number; d: number; edgeHz: number; minPitch: number; flowRate: number; driftRate: number }
const cache = new Map<string, Governor>();

function govern(k: Knobs, loop: number, aspect: number): Governor {
  const tier = FLUTE_TIERS[k.tier], tb = loop / k.cycles, steps = 192;
  // fastest rate of the rib coordinate u = .5*aspect/pitch at the frame edge across one breath, and the narrowest pitch
  const scan = (g: number) => {
    let last = .5 * aspect / shape(0, g, k, aspect).pitch, fastest = 0, minPitch = Infinity;
    for (let i = 1; i <= steps; i++) {
      const { pitch } = shape(i / steps, g, k, aspect), u = .5 * aspect / pitch;
      fastest = Math.max(fastest, Math.abs(u - last) / (tb / steps)); last = u; minPitch = Math.min(minPitch, pitch);
    }
    return { fastest, minPitch };
  };
  let g = Math.min(1, tb / tier.breathFloor); // the period floor first, then the edge cap by bisection
  if (scan(g).fastest > tier.edgeHz) {
    let lo = 0, hi = g; // g = 0 is a held window, always inside the cap
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (scan(mid).fastest <= tier.edgeHz) lo = mid; else hi = mid; }
    g = lo;
  }
  const { fastest, minPitch } = scan(g);
  // Shared Domain warp moves the field too: domainAt shifts it by warp*.7/warpScale*curl(q) with q orbiting at .3*motion, and |dcurl/dq| <= 1.
  const warpAt1 = k.warp * .7 * .3 * k.motion / k.warpScale;
  const flowAt1 = (k.flow * k.motion * FLOW_REACH * k.cycles / loop + (k.flow * k.motion * ORBIT_REACH + k.sway * k.motion * SWAY_REACH + warpAt1) * TAU * k.cycles / loop) / lobeAt(k.spread);
  const f = Math.min(1, tier.flowHz / flowAt1);
  const driftAt1 = k.drift * k.motion * .6 * TAU * k.cycles / loop, d = Math.min(1, tier.driftRate / driftAt1);
  return { g, f, d, edgeHz: fastest, minPitch, flowRate: flowAt1 * f, driftRate: driftAt1 * d };
}

/** Everything the shader needs for one instant. `phase` is the loop phase in radians; slow phases stay periodic over it. */
export function fluteFrame(p: Params, phase: number, loopSeconds: number, aspectIn: number, heightIn: number, viewScaleIn = 1): FluteFrame {
  const k = read(p), loop = positive(loopSeconds, 20), aspect = positive(aspectIn, 16 / 9), height = positive(heightIn, 1080), view = positive(viewScaleIn, 1);
  const key = [k.tier, k.motion, k.cycles, k.open, k.breath, k.width, k.rib, k.flow, k.drift, k.sway, k.warp, k.warpScale, k.spread, loop, aspect].join();
  let gov = cache.get(key);
  if (!gov) { if (cache.size > 64) cache.clear(); cache.set(key, gov = govern(k, loop, aspect)); }
  const tier = FLUTE_TIERS[k.tier], live = k.motion > 0 && Number.isFinite(phase);
  const local = (live ? phase * k.cycles : 0) + num(p, 'phaseOffset', 0) * TAU, x = fract(local / TAU);
  const { window, pitch } = shape(x, gov.g, k, aspect);
  const amp = k.drift * k.motion * .6 * gov.d, seamA = clamp(num(p, 'paneSeamA', .5), .05, .88), flowA = x;
  const limits: FluteLimit[] = [];
  if (gov.g < 1 && k.motion > 0 && k.breath > 0) limits.push('breath'); // g is also lowered by the period floor when nothing breathes
  if (gov.f < 1) limits.push('flow');
  if (gov.d < 1) limits.push('drift');
  if (k.rib * gov.minPitch * height / view < tier.pixelFloor) limits.push('ribs');
  return {
    window, pitch, warp: k.warp * gov.f, seamA, seamB: clamp(num(p, 'paneSeamB', .86), seamA + .1, .98),
    flowA, flowB: fract(x + .5), flowMix: 1 - Math.abs(2 * flowA - 1),
    flowDist: k.flow * k.motion * FLOW_REACH * gov.f, orbit: k.flow * k.motion * ORBIT_REACH * gov.f, swayAmp: k.sway * k.motion * SWAY_REACH * gov.f,
    angle: live ? TAU * (fract(x + .5) - .5) : 0, // local mod TAU, centred so the loop seam at phase 0 and TAU agrees
    drift: amp * Math.sin(local), contrast: tier.contrast, soft: unit(p, 'fluteSoft', .2), floorPx: tier.pixelFloor,
    edgeHz: gov.edgeHz, flowRate: gov.flowRate, driftRate: gov.driftRate, limits,
  };
}

/** The one-line note under the Safety choice: what the tier is holding back at these settings, or '' when nothing. */
export function fluteLimitNote(p: Params, loopSeconds: number, aspect: number, height: number, viewScale = 1): string {
  const { limits } = fluteFrame(p, 0, loopSeconds, aspect, height, viewScale);
  return limits.length ? 'Limited here: ' + limits.join(', ') : '';
}
