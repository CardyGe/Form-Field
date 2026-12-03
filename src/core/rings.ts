// Prism Rings model: the rate-aware breath, safety tiers and governor. Pure maths; the renderer only reads the frame.
const TAU = Math.PI * 2;
const CLIP_SLOPE = 22; // rings per height per second: the source clip's own rate
const GROWTH = .55; // ln per second while the count is still sparse

export interface RingTier { name: 'Gentle' | 'Show' | 'Open'; edgeHz: number; contrast: number; pixelFloor: number }
// index = ringSafety
export const RING_TIERS: readonly RingTier[] = [
  { name: 'Gentle', edgeHz: 3, contrast: .5, pixelFloor: 4 },
  { name: 'Show', edgeHz: 8, contrast: 1, pixelFloor: 3 },
  { name: 'Open', edgeHz: Infinity, contrast: 1, pixelFloor: 2 },
];

type Params = Record<string, number>;
const num = (p: Params, key: string, fallback: number) => Number.isFinite(p[key]) ? p[key] : fallback;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fract = (v: number) => v - Math.floor(v);
const tierOf = (p: Params) => RING_TIERS[clamp(Math.round(num(p, 'ringSafety', 1)), 0, 2)];
const loopOf = (seconds: number) => seconds > 0 && Number.isFinite(seconds) ? seconds : 20;
const positive = (v: number, fallback: number) => v > 0 && Number.isFinite(v) ? v : fallback;
const cyclesOf = (p: Params) => Math.max(1, Math.round(num(p, 'cycles', 1)));

/** r_max in field units: the farthest screen distance from the centre, including Pattern scale and Field stretch. */
export function ringExtent(p: Params, aspect: number, viewScale = 1): number {
  return Math.max(num(p, 'scale', 1), 1e-3) * Math.hypot(positive(aspect, 16 / 9) / 2 / Math.max(num(p, 'stretch', 1), .05), .5) * positive(viewScale, 1);
}

// Tunnel phase is .18*N*ln r, so a fixed pixel at radius r sees .18*dN/dt*ln r; the shader fades r < .02 to the mean.
const tunnelExtent = (p: Params, aspect: number, viewScale: number) => .18 * Math.max(4, Math.abs(Math.log(ringExtent(p, aspect, viewScale))));

export interface RingGovernor { slope: number; high: number; low: number; flow: number; edgeHz: number; limited: boolean }

// Count at time tau from the sparse end of a half-breath: exponential, then linear at `slope`, then a soft ceiling at `high`.
function ramp(tau: number, low: number, high: number, slope: number): number {
  const knee = slope / GROWTH;
  let n: number;
  if (low >= knee) n = low + slope * tau;
  else { const t1 = Math.log(knee / low) / GROWTH; n = tau <= t1 ? low * Math.exp(GROWTH * tau) : knee + slope * (tau - t1); }
  const c = .85 * high;
  return n < c ? n : c + (high - c) * (1 - Math.exp(-(n - c) / (high - c)));
}

/** Ring count (rings per height) at breath fraction x in [0,1). */
export function ringCount(x: number, g: RingGovernor, p: Params, loopSeconds: number): number {
  const tau = (1 - Math.abs(2 * x - 1)) * loopOf(loopSeconds) / cyclesOf(p) / 2;
  const n = Math.min(ramp(tau, g.low, g.high, g.slope) * Math.min(1, num(p, 'ringHold', 1.35) / 1.35), g.high);
  const blend = clamp(num(p, 'ringBreath', 1) * num(p, 'motion', 1), 0, 1);
  return Math.exp(Math.log(g.low) + (Math.log(Math.max(n, g.low)) - Math.log(g.low)) * blend);
}

export function ringGovernor(p: Params, loopSeconds: number, aspect: number, height: number, viewScale = 1): RingGovernor {
  const tier = tierOf(p), loop = loopOf(loopSeconds), open = !Number.isFinite(tier.edgeHz);
  const want = Math.round(num(p, 'ringFlow', 2));
  const flow = Math.sign(want) * Math.min(Math.abs(want), open ? Infinity : Math.floor(.4 * tier.edgeHz * loop)) + 0;
  const extent = num(p, 'ringSpacing', 0) > .5 ? tunnelExtent(p, aspect, viewScale) : ringExtent(p, aspect, viewScale);
  const slope = open ? CLIP_SLOPE : Math.min(CLIP_SLOPE, Math.max(.2, tier.edgeHz - Math.abs(flow) / loop) / extent);
  const wanted = Math.max(1, num(p, 'ringsHigh', 115));
  // rings are field units: on screen the period is height / (N * scale * viewScale)
  const zoom = Math.max(num(p, 'scale', 1), 1e-3) * positive(viewScale, 1);
  const high = Math.min(wanted, positive(height, 1080) / (tier.pixelFloor * zoom));
  const low = clamp(num(p, 'ringsLow', 7), 1, Math.max(1, high));
  const g: RingGovernor = { slope, high: Math.max(high, low), low, flow, edgeHz: 0, limited: false };
  const steps = 192, tb = loop / cyclesOf(p);
  let fastest = 0, last = ringCount(0, g, p, loop);
  for (let i = 1; i <= steps; i++) { const n = ringCount(i / steps, g, p, loop); fastest = Math.max(fastest, Math.abs(n - last) / (tb / steps)); last = n; }
  g.edgeHz = fastest * extent + Math.abs(flow) / loop;
  const tierLowersPeak = !open && ramp(tb / 2, low, g.high, CLIP_SLOPE) - ramp(tb / 2, low, g.high, slope) > 1;
  g.limited = high < wanted || flow !== want || tierLowersPeak;
  return g;
}

export interface RingFrame { count: number; flowPhase: number; drift: number; spin: number; lo: [number, number]; centre: [number, number]; weight: number; contrast: number; tunnel: 0 | 1 }

/** Everything the shader needs for one instant. `phase` is the loop phase in radians; slow phases stay periodic over it. */
export function ringFrame(p: Params, phase: number, loopSeconds: number, aspect: number, height: number, viewScale = 1): RingFrame {
  const g = ringGovernor(p, loopSeconds, aspect, height, viewScale), motion = num(p, 'motion', 1);
  const live = motion > 0 && Number.isFinite(phase), ph = live ? phase : 0;
  const local = live ? ph * cyclesOf(p) + num(p, 'phaseOffset', 0) * TAU : Math.PI / 2; // motion 0 holds x = .25
  const x = fract(local / TAU), angle = TAU * x, wander = .015 * num(p, 'ringWander', .4);
  return {
    count: ringCount(x, g, p, loopSeconds),
    flowPhase: fract(g.flow * ph / TAU),
    drift: angle,
    spin: TAU * fract(Math.round(num(p, 'prismSpin', 0)) * ph / TAU),
    lo: [Math.sin(angle), Math.cos(angle)],
    centre: [num(p, 'ringCentreX', 0) + wander * Math.sin(angle + .5), num(p, 'ringCentreY', 0) + wander * Math.cos(angle)],
    weight: clamp(num(p, 'ringWeight', .5) + num(p, 'ringWeightDrift', .6) * motion * .25 * Math.sin(local), .05, .95),
    contrast: Math.min(num(p, 'ringContrast', 1), tierOf(p).contrast),
    tunnel: num(p, 'ringSpacing', 0) > .5 ? 1 : 0,
  };
}
