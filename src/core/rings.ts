// Prism Rings model: the rate-aware breath, safety tiers and governor. Pure maths; the renderer only reads the frame.
const TAU = Math.PI * 2;
const CLIP_SLOPE = 22; // rings per height per second: the source clip's own rate
const GROWTH = .55; // ln per second while the count is still sparse
const NOISE_SLOPE = 2.74; // steepest slope of the shader's ringNoise per unit of its argument
const TUNNEL_GAIN = .18 / .02; // Tunnel phase .18*N*ln r moves .18*N/r per unit of centre shift; the shader fades r < .02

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

/** r_max in field units: the farthest screen distance from the ring centre. Each screen corner goes through domain() (Direction, Pattern scale, Field stretch; Field twist only turns it), then the centre offset, the wander and Domain warp's largest push (.7 * warp / Warp scale). */
export function ringExtent(p: Params, aspect: number, viewScale = 1): number {
  // The centre is subtracted after domain(), so it is in field units and is not zoomed with the screen.
  const zoom = Math.max(num(p, 'scale', 1), 1e-3) * positive(viewScale, 1), wander = .015 * Math.abs(num(p, 'ringWander', .4));
  const a = num(p, 'rotation', 0), c = Math.cos(a), s = Math.sin(a), stretch = Math.max(num(p, 'stretch', 1), .05);
  const x = zoom * positive(aspect, 16 / 9) / 2, y = zoom * .5, cx = num(p, 'ringCentreX', 0), cy = num(p, 'ringCentreY', 0);
  let r = 0;
  // GLSL spin(a)*v = (c*vx - s*vy, s*vx + c*vy); domain() divides x by the stretch after turning.
  // Field twist turns each point about the origin, so with a twist only |p| + |centre| bounds the distance.
  const twisted = num(p, 'twist', 0) !== 0, reach = Math.hypot(Math.abs(cx) + wander, Math.abs(cy) + wander);
  for (const [vx, vy] of [[x, y], [x, -y], [-x, y], [-x, -y]]) {
    const px = (c * vx - s * vy) / stretch, py = s * vx + c * vy;
    r = Math.max(r, twisted ? Math.hypot(px, py) + reach : Math.hypot(Math.abs(px - cx) + wander, Math.abs(py - cy) + wander));
  }
  return r + .7 * warpOf(p) / warpScaleOf(p);
}
const warpOf = (p: Params) => Math.max(0, num(p, 'warp', 0));
const warpScaleOf = (p: Params) => Math.max(num(p, 'warpScale', 1.2), 1e-3);

// Tunnel phase is .18*N*ln r, so a fixed pixel at radius r sees .18*dN/dt*ln r; the shader fades r < .02 to the mean.
const tunnelExtent = (p: Params, aspect: number, viewScale: number) => .18 * Math.max(4, Math.abs(Math.log(ringExtent(p, aspect, viewScale))));

/** extraScale shrinks the wobble, patch and wander travel; spinTurns is the Prism spin after its share of the cap; extraHz is what those add. */
export interface RingGovernor { slope: number; high: number; low: number; flow: number; edgeHz: number; limited: boolean; extraScale: number; extraHz: number; spinTurns: number; size: number }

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

/** `shown`: live only, the count the extras are sized for while the limiter moves the count (at least the count on screen); `size` is the count they settle at. */
export function ringGovernor(p: Params, loopSeconds: number, aspect: number, height: number, viewScale = 1, shown?: number): RingGovernor {
  const tier = tierOf(p), loop = loopOf(loopSeconds), open = !Number.isFinite(tier.edgeHz);
  const want = Math.round(num(p, 'ringFlow', 2));
  const flow = Math.sign(want) * Math.min(Math.abs(want), open ? Infinity : Math.floor(.4 * tier.edgeHz * loop)) + 0;
  const extent = num(p, 'ringSpacing', 0) > .5 ? tunnelExtent(p, aspect, viewScale) : ringExtent(p, aspect, viewScale);
  const wanted = Math.max(1, num(p, 'ringsHigh', 115));
  // rings are field units: on screen the period is height / (N * scale * viewScale)
  const zoom = Math.max(num(p, 'scale', 1), 1e-3) * positive(viewScale, 1);
  const high = Math.min(wanted, positive(height, 1080) / (tier.pixelFloor * zoom));
  const low = clamp(num(p, 'ringsLow', 7), 1, Math.max(1, high));
  // Worst-case edge cycling of the other motions with the breath at n rings, in rings per second (see the rings shader and domain()).
  const omega = TAU * cyclesOf(p) / loop, motion = num(p, 'motion', 1), wantSpin = Math.round(num(p, 'prismSpin', 0));
  const budget = (n: number) => {
    const nGain = n * (num(p, 'ringSpacing', 0) > .5 ? TUNNEL_GAIN : 1);
    const travel = 1.6 * num(p, 'ringWobble', .5) * NOISE_SLOPE * .7 * num(p, 'ringWobbleSpeed', 1) * omega // wobble noise on its circle
      + nGain * .015 * num(p, 'ringWander', .4) * 1.22 * omega // centre wander; 1.22 bounds |d(sin(a+.5), cos a)/da|
      + nGain * .0056 * num(p, 'prismPatches', 1) * NOISE_SLOPE * .5 * Math.SQRT2 * omega // patch offsets travel on the same circle at .5
      + nGain * .21 * warpOf(p) * motion * omega / warpScaleOf(p) // warp: orbit moves q at .3*motion*omega, curl's Jacobian is at most 1, push is .7*warp/Warp scale
      + .125 * num(p, 'ringWeightDrift', .6) * motion * omega; // weight drift: edges sit at phi = w/2 and w moves .25*drift*motion*omega
    const perTurn = nGain * .0042 * num(p, 'prismAmount', 1) * TAU / loop;
    // Finite tiers give the extras a quarter of the cap and Prism spin a quarter of that, in whole turns so the loop closes.
    const extraScale = open || travel + perTurn * Math.abs(wantSpin) <= 0 ? 1 : Math.min(1, .25 * tier.edgeHz / (travel + perTurn * Math.abs(wantSpin)));
    const spinTurns = open || perTurn <= 0 ? wantSpin : Math.sign(wantSpin) * Math.min(Math.abs(wantSpin), Math.floor(.0625 * tier.edgeHz / perTurn)) + 0;
    const extraHz = travel * extraScale + perTurn * Math.abs(spinTurns);
    const slope = open ? CLIP_SLOPE : Math.min(CLIP_SLOPE, Math.max(.2, tier.edgeHz - Math.abs(flow) / loop - extraHz) / extent);
    return { extraScale, spinTurns, extraHz, slope };
  };
  // Size the extras by the count the breath really reaches: fewer rings leave more of the cap for the breath, which then reaches more.
  // Bisect the fixed point, keeping the end at or above the reached count so the extras are never under-counted.
  const top = Math.max(high, low), tb = loop / cyclesOf(p), reach = (n: number) => ramp(tb / 2, low, top, budget(n).slope);
  let lo = low, hi = top;
  if (reach(top) < top) for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (reach(mid) > mid) lo = mid; else hi = mid; }
  const { extraScale, spinTurns, extraHz, slope } = budget(shown ?? hi);
  const g: RingGovernor = { slope, high: Math.max(high, low), low, flow, edgeHz: 0, limited: false, extraScale, extraHz, spinTurns, size: hi };
  const steps = 192;
  let fastest = 0, last = ringCount(0, g, p, loop);
  for (let i = 1; i <= steps; i++) { const n = ringCount(i / steps, g, p, loop); fastest = Math.max(fastest, Math.abs(n - last) / (tb / steps)); last = n; }
  g.edgeHz = fastest * extent + Math.abs(flow) / loop + extraHz;
  const tierLowersPeak = !open && ramp(tb / 2, low, g.high, CLIP_SLOPE) - ramp(tb / 2, low, g.high, slope) > 1;
  g.limited = high < wanted || flow !== want || tierLowersPeak || extraScale < 1 || spinTurns !== wantSpin;
  return g;
}

/** lo, the wander, the weight drift and motion (the warp orbit's uMotion) are already shrunk by extraScale; tearSteps re-deals the tear at most at the tier cap; floor is the tier's pixel floor; slope is the live limiter's rate (Infinity at Open).
 * flowRate (rings per second) and spinRate (radians per second) are how fast flowPhase and spin move, for the live hook to integrate. */
export interface RingFrame { count: number; motion: number; flowPhase: number; flowRate: number; drift: number; spin: number; spinRate: number; lo: [number, number]; centre: [number, number]; weight: number; contrast: number; tunnel: 0 | 1; extraScale: number; tearSteps: number; floor: number; slope: number; size: number }

/** Everything the shader needs for one instant. `phase` is the loop phase in radians; slow phases stay periodic over it.
 * Endless: `phase` is unwrapped; the breath keeps its period and every other slow term runs on a longer, unrelated one, so nothing gets faster and the whole never realigns. */
export function ringFrame(p: Params, phase: number, loopSeconds: number, aspect: number, height: number, viewScale = 1, endless = false, shown?: number): RingFrame {
  const g = ringGovernor(p, loopSeconds, aspect, height, viewScale, shown), motion = num(p, 'motion', 1);
  const live = motion > 0 && Number.isFinite(phase), ph = live ? phase : 0;
  const local = live ? ph * cyclesOf(p) + num(p, 'phaseOffset', 0) * TAU : Math.PI / 2; // motion 0 holds x = .25
  const x = fract(local / TAU), angle = TAU * x, s = g.extraScale, wander = .015 * num(p, 'ringWander', .4) * s, tier = tierOf(p);
  // Endless period factors, all >= 1 so the cap holds; held (motion 0) frames stay the Loop picture.
  const e = endless && live, slow = (k: number) => TAU * fract(local / TAU / k);
  const drift = e ? slow(1.272) : angle, wanderAt = e ? slow(1.414) : angle, weightAt = e ? slow(1.618) : local;
  return {
    count: ringCount(x, g, p, loopSeconds),
    motion: live ? motion * s : 0,
    flowPhase: fract(g.flow * ph / TAU),
    flowRate: live ? g.flow / loopOf(loopSeconds) : 0,
    drift,
    spin: TAU * fract(g.spinTurns * ph / TAU / (e ? 1.732 : 1)),
    spinRate: live ? TAU * g.spinTurns / loopOf(loopSeconds) / (e ? 1.732 : 1) : 0,
    lo: [s * Math.sin(drift), s * Math.cos(drift)],
    centre: [num(p, 'ringCentreX', 0) + wander * Math.sin(wanderAt + .5), num(p, 'ringCentreY', 0) + wander * Math.cos(wanderAt)],
    weight: clamp(num(p, 'ringWeight', .5) + num(p, 'ringWeightDrift', .6) * motion * s * .25 * Math.sin(weightAt), .05, .95),
    contrast: Math.min(num(p, 'ringContrast', 1), tier.contrast),
    tunnel: num(p, 'ringSpacing', 0) > .5 ? 1 : 0,
    extraScale: s,
    // each step is a full-contrast re-deal, cycles times a loop: at most 2 a second (or the cap); 0 holds one tear
    tearSteps: Number.isFinite(tier.edgeHz) ? Math.max(0, Math.min(24, Math.floor(Math.min(2, tier.edgeHz) * loopOf(loopSeconds) / cyclesOf(p)))) : 24,
    floor: tier.pixelFloor,
    slope: Number.isFinite(tier.edgeHz) ? g.slope : Infinity,
    size: g.size,
  };
}

/** Live rate guard: moves the shown count toward `target` no faster than `slope` rings per second; a reset (no previous, a jump in time, Open) passes the target through. */
export function ringSlew(prev: number | undefined, target: number, dt: number, g: { slope: number }): number {
  if (prev === undefined || !Number.isFinite(prev) || !Number.isFinite(target) || !(dt > 0 && dt <= .25) || !(g.slope > 0 && g.slope < Infinity)) return target;
  const step = g.slope * dt;
  // the natural curve climbs at exactly `slope` on its linear part; 1e-9 keeps rounding from biting it
  return Math.abs(target - prev) <= step + 1e-9 ? target : prev + Math.sign(target - prev) * step;
}

/** Real seconds per loop: the base loop over the speed, or the synced beats at the tempo. A stopped or broken speed holds (3600 s). */
export function ringLoopSeconds(base: number, speed: number, synced?: { beats: number; bpm: number }): number {
  if (!(speed > 0 && Number.isFinite(speed))) return 3600;
  return synced && synced.bpm > 0 && Number.isFinite(synced.bpm) && synced.beats > 0 && Number.isFinite(synced.beats) ? synced.beats * 60 / synced.bpm : base / speed;
}
