/**
 * Lino Masks, Clay, Paper Stage, Brush and Dancers on the beat. A picture is worked out from the layer's settings and the place in the
 * loop alone, so any loop closes exactly and an export is the same drawings. LoopHold adds what only a live picture has: another one waits
 * for the beat or the bar. Every random draw is made in a fixed order; keep it, or saved pictures change.
 */
export const LOOP_KINDS = ['masks', 'clay', 'paperstage', 'brush', 'dancers'] as const;
export type LoopKind = typeof LOOP_KINDS[number];
/** Each kind's own settings start with this. */
export const LOOP_PREFIX: Record<LoopKind, string> = { masks: 'face', clay: 'clay', paperstage: 'stage', brush: 'stroke', dancers: 'dance' };
export const isLoopKind = (kind: string): kind is LoopKind => (LOOP_KINDS as readonly string[]).includes(kind);

type Params = Record<string, number>;
export interface LoopFrame {
  /** The place in the loop and its length, in beats, and which held drawing this is. */
  beat: number; beats: number; n: number;
  /** 24 numbers that make this one itself. */ genes: number[]; hit: number; energy: number; strange: number;
  /** What the shader's own settings and shapes are. */ options: number[]; parts: Record<string, number[]>;
  /** The same for as long as the drawing is held. */ drawing: string;
}
const TAU = Math.PI * 2, frac = (x: number) => x - Math.floor(x), hash = (n: number) => frac(Math.sin(n * 127.1 + 3.7) * 43758.5453);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (i: number, n: number) => ((i % n) + n) % n;

export function loopGenes(kind: LoopKind, who: number, seed: number): number[] {
  let s = (who * 7919 + seed % 100_003 * 31 + LOOP_KINDS.indexOf(kind) * 104_729) | 0;
  return Array.from({ length: 24 }, () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; });
}

/** One layer's live memory: which one is on, and which waits. */
export class LoopHold {
  private now: number | null = null; private extra = 0; private pressed = false; private at = 0; private last = 0; private beats = 0; private due: number | null = null; private want = 0;
  frame(chosen: number, next: number, swap: number, beat: number, L: number, playing: boolean): number {
    let step = this.beats === L ? wrap(beat - this.last, L) : 0;
    // A clock that follows a heard beat may step back a little: that is standing still, not a jump.
    if (playing && step > L - 1) step = 0;
    this.last = beat; this.beats = L; this.at += step;
    if (!playing && step !== 0) this.extra = 0;
    if (playing && next >= .5 && !this.pressed && this.now !== null) this.extra++;
    this.pressed = next >= .5;
    const want = chosen + this.extra;
    // Paused, a choice shows at once: there is no beat to wait for. After a jump the wait is over as well.
    if (this.now === null || !playing || swap < .5 || want === this.now) { this.now = want; this.due = null; }
    else {
      if (this.due === null || want !== this.want) { const grid = swap < 1.5 ? 1 : 4; this.due = this.at + grid - beat % grid; }
      if (this.at >= this.due - 1e-6 || step > 4) { this.now = want; this.due = null; }
    }
    this.want = want; return this.now;
  }
}

export const loopLength = (kind: LoopKind, p: Params) => 4 * Math.max(1, Math.round(p[LOOP_PREFIX[kind] + 'Bars']));
/** The drawing for a place in the loop (radians). seconds: how long the loop really lasts, so drawings keep their pace at any tempo. */
export function loopFrame(kind: LoopKind, p: Params, phase: number, seconds: number, hold?: LoopHold, playing = false): LoopFrame {
  const own = (key: string) => p[LOOP_PREFIX[kind] + key], L = loopLength(kind, p), turns = p.motion > 0 ? phase / TAU : 0, place = frac(turns) * L, still = own('Hold'), smooth = still < .02;
  // A whole, even number of drawings a beat: one always lands on the beat, and every loop is the same drawings.
  const per = 2 * Math.max(1, Math.round((smooth ? 30 : mix(30, 8, still)) * (seconds > 0 && Number.isFinite(seconds) ? seconds : 10) / L / 2)), n = Math.floor(place * per + 1e-4) % (L * per), beat = smooth ? place : n / per;
  const chosen = Math.round(own('Who')), who = hold ? hold.frame(chosen, own('Next'), own('Swap'), beat, L, playing) : chosen;
  // Motion fades every movement that is not the loop's own travel; Kick is a hit played by hand or by the sound.
  const energy = own('Energy') * Math.min(1, p.motion * 2), kick = clamp(own('Kick')), hit = Math.max(p.motion > 0 ? (1 - beat % 1) ** 3 : 0, kick), genes = loopGenes(kind, who, p.seed);
  return { beat, beats: L, n, genes, hit, energy: Math.max(energy, kick), strange: own('Strange'), ...PARTS[kind](p, genes, beat, L, energy, own('Strange'), kick), drawing: `${who} ${smooth ? beat : n} ${Math.round(kick * 12)}` };
}

type Parts = (p: Params, G: number[], b: number, L: number, energy: number, strange: number, kick: number) => Pick<LoopFrame, 'options' | 'parts'>;
const clay: Parts = (p, G, b, L, energy, strange, kick) => {
  const A: number[] = [], B: number[] = [], N = Math.floor(b) + 1, t = b - Math.floor(b);
  for (let c = 0; c < 3; c++) {
    const piece = (i: number) => {
      const k = wrap(i, L) + c * 37 + Math.floor(G[10] * 500), type = Math.floor(hash(k * 1.3) * 9), R = mix(.52, .90, hash(k * 2.1)) * (1 + strange * .25 * (hash(k * 3.3) - .5));
      const H = type === 1 || type === 6 ? mix(.17, .26, hash(k * 4.7)) : type === 2 || type === 5 ? mix(.17, .40, hash(k * 4.7)) : type === 3 ? mix(.32, .55, hash(k * 4.7)) : mix(.28, .44, hash(k * 4.7)) * (1 + strange * .4 * hash(k));
      return { type, R, H, r: hash(k * 6.1) * TAU, col: Math.floor(hash(k * 7.7) * 3), look: hash(k * 8.9) };
    };
    // Oldest first; the last one is falling, and lands as the beat ends. The pile sinks to make room for it.
    const P = Array.from({ length: 8 }, (_, k) => piece(N - 7 + k)); let y = -2 * P[7].H * ease(0, .75, t); for (let k = 0; k < 7; k++) y -= 2 * P[k].H;
    P.forEach((q, k) => {
      const late = Math.max(0, t - (6 - k) * .05), s = k === 7 ? 1 + .35 * energy * t * (1 - ease(.86, 1, t)) : 1 - .62 * .62 ** (6 - k) * energy * Math.exp(-late * 5.5) * Math.sin(late * 17) - .22 * kick, h = q.H * s;
      let up = y + h, r = q.r + .25 * strange * Math.sin(TAU * b / L); if (k === 7) { up += 4.6 * (1 - t * t); r += (1 - t) * 4; } else y += 2 * h * (q.type === 0 ? .94 : 1);
      A.push(up, h, s, q.type); B.push(q.R, r, q.col, q.look);
    });
  }
  return { options: [p.clayPiles, p.claySide, p.clayHigh, p.clayDisc, p.clayEyes, p.clayMarks, p.clayThumbs, 0], parts: { uPA: A, uPB: B } };
};
export const STROKES = ['Any', 'Ring', 'Spiral', 'Wave', 'Zigzag', 'Swipe', 'Curls', 'Eight'];
/** Points along one stroke, at the size of the frame's half height. */
const strokeAt = (kind: number, u: number, dir: number): [number, number] => {
  if (kind === 0) { const a = u * TAU * .93 * dir; return [Math.cos(a) * .62, Math.sin(a) * .62]; }
  if (kind === 1) { const a = u * TAU * 1.6 * dir, r = .16 + .55 * u; return [Math.cos(a) * r, Math.sin(a) * r]; }
  if (kind === 2) return [mix(-1.15, 1.15, u), .40 * Math.sin(u * TAU * 1.25)];
  if (kind === 3) return [mix(-1.1, 1.1, u), .5 * Math.asin(.94 * Math.sin(u * TAU * 2.25)) / Math.asin(.94)];
  if (kind === 4) return [mix(-1.5, 1.5, u), .16 * Math.sin(u * 3.1)];
  if (kind === 5) return [mix(-1, 1, u) + .32 * Math.sin(u * TAU * 2), .34 * Math.cos(u * TAU * 2)];
  return [.95 * Math.sin(u * TAU * dir), .45 * Math.sin(2 * u * TAU * dir)];
};
const brush: Parts = (p, G, b, L, energy, strange, kick) => {
  const P: number[] = [], K: number[] = [], X: number[] = [], rate = L < 8 ? 2 : Math.round(p.strokeRate), all = L * rate, x = b * rate, now = Math.floor(x + 1e-6), many = p.strokeFold > 0;
  for (let k = 7; k >= 0; k--) {
    const id = wrap(now - k, all), age = x - now + k, key = id * 5.3 + Math.floor(G[4] * 900), h = (n: number) => hash(key + n * 11.7);
    const head = 1 - (1 - clamp(age / .8)) ** 2.6, tail = ease(6.4, 7.95, age), kind = p.strokeKind > 0 ? p.strokeKind - 1 : Math.floor(frac(h(1) + G[5]) * 7), big = mix(.45, 1, h(2)) * (many ? .62 : 1);
    const w0 = mix(.07, .21, h(3)) * p.strokeWidth * 2 * (1 + .6 * kick + .35 * energy * (1 - frac(b)) ** 3) * (many ? .7 : 1) * (1 + .4 * strange * h(9)), a0 = h(4) * TAU, cx = many ? mix(.25, 1.25, h(5)) : mix(-1.05, 1.05, h(5)), cy = many ? mix(-.35, .35, h(6)) : mix(-.5, .5, h(6)), dir = h(7) > .5 ? 1 : -1, c = Math.cos(a0), s = Math.sin(a0);
    const at = (u: number) => { const [X, Y] = strokeAt(kind, u, dir); return [cx + big * (X * c - Y * s), cy + big * (X * s + Y * c)]; };
    let total = 0, last = at(0); for (let j = 1; j <= 40; j++) { const q = at(j / 40); total += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q; }
    // Length is measured from the true start, so the streaks stay put while the tail dries.
    const from = tail * head, box = [9, 9, -9, -9]; let len = total * from; last = at(from);
    for (let j = 0; j <= 45; j++) {
      const u = from + (head - from) * j / 45, q = at(u), w = w0 * (.62 + .38 * Math.sin(Math.min(1, u * 5) * 1.57)) * (1 - .35 * ease(.75, 1, u)) * (1 + .18 * Math.sin(u * 9 + key)) * (1 - .8 * ease(.6, 1, tail));
      len += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q; P.push(q[0], q[1], len, w);
      box[0] = Math.min(box[0], q[0] - w); box[1] = Math.min(box[1], q[1] - w); box[2] = Math.max(box[2], q[0] + w); box[3] = Math.max(box[3], q[1] + w);
    }
    K.push(id + Math.floor(G[7] * 3), total, mix(0, 1.45, p.strokeDry) * mix(.6, 1.4, h(8)), h(10)); X.push(...(tail >= .999 || head <= .0001 ? [9, 9, -9, -9] : box));
  }
  return { options: [p.strokeFold, p.strokeSplash, 0, 0, 0, 0, 0, 0], parts: { uP: P, uK: K, uBox: X } };
};
// Angles in degrees from straight down, outward is plus: arms (left upper, fore, right upper, fore), legs (left thigh, shin, right thigh, shin), lean, head, hip.
const POSES = [[160, 150, 160, 150, 20, 5, 20, 5, 0, 0, 0], [95, 175, 95, 175, 38, -5, 38, -5, 0, 10, 0], [170, 190, 40, 100, 15, 0, 75, -25, -14, -10, -.05], [60, -30, 60, -30, 55, -10, 55, -10, 0, 0, 0],
  [100, 30, 150, 200, 10, 0, 85, 10, 16, 14, .06], [130, 60, 130, 60, 65, 0, 12, -10, -8, -12, .05], [30, 120, 165, 175, 40, 20, 30, -40, 20, -14, 0], [90, 90, 90, 90, 60, -30, 60, -30, 0, 0, 0],
  [175, 175, 15, 60, 8, 0, 45, -70, -10, 12, -.04], [120, 200, 60, -20, 28, -20, 70, -60, -18, -8, .05], [85, 0, 85, 180, 18, 6, 48, 0, 10, 16, 0], [150, 60, 150, 60, 5, 0, 95, 20, -20, 0, -.06],
  [45, 135, 45, 135, 75, -75, 20, 0, 8, -16, .04], [165, 210, 100, 20, 60, 10, 25, 10, -24, 10, 0]];
type P2 = [number, number];
const dancers: Parts = (p, G, b, L, energy, strange, kick) => {
  const J: number[] = [], base = Math.floor(G[14] * 200), long = 1 + .5 * strange * G[15], every = L % p.danceEvery ? 1 : p.danceEvery, dress = p.danceDress > 0 ? p.danceDress - 1 : Math.floor(G[17] * 4);
  const pose = (k: number, set: number) => {
    const n = wrap(k, L / every), q = POSES[Math.floor(hash(n * 3.7 + base + set * 31) * POSES.length)];
    return hash(n * 9.1 + base + set) > .5 ? q : [q[2], q[3], q[0], q[1], q[6], q[7], q[4], q[5], -q[8], -q[9], -q[10]];
  };
  const bones = (beat: number, set: number) => {
    const x = beat / every, k = Math.floor(x), t = x - k, e = ease(.62, 1, t), from = pose(k, set), to = pose(k + 1, set), a = from.map((v, i) => mix(v, to[i], e));
    const dip = .07 * energy * Math.exp(-t * 7) * Math.cos(t * 16), jump = .22 * energy * Math.sin(Math.PI * e), rad = Math.PI / 180, lean = a[8] * rad, tilt = lean + a[9] * rad;
    const go = (s: P2, angle: number, l: number, side: number): P2 => [s[0] + side * Math.sin(angle * rad) * l, s[1] - Math.cos(angle * rad) * l];
    const up = (s: P2, angle: number, l: number): P2 => [s[0] + Math.sin(angle) * l, s[1] + Math.cos(angle) * l];
    const hip: P2 = [a[10] * 2, 0], chest = up(hip, lean, .36), neck = up(hip, lean, .47), head = up(neck, tilt, .20);
    const arm = (s: number, u: number, f: number): P2[] => { const c: P2 = [chest[0] + s * .13 * Math.cos(lean), chest[1] - s * .13 * Math.sin(lean)], el = go(c, u, .27 * long, s), h = go(el, f, .25 * long, s); return [c, el, h, go(h, f, .05, s)]; };
    const leg = (s: number, u: number, f: number): P2[] => { const c: P2 = [hip[0] + s * .08, hip[1] - .02], kn = go(c, u, .38 * long, s), ft = go(kn, f, .38 * long, s); return [c, kn, ft, [ft[0] + s * .11, ft[1] - .01]]; };
    const aL = arm(-1, a[0], a[1]), aR = arm(1, a[2], a[3]), lL = leg(-1, a[4], a[5]), lR = leg(1, a[6], a[7]), swing = .10 * Math.sin(TAU * beat / 2);
    const hair: P2 = [head[0] - Math.sin(tilt) * .02 - swing * 1.5 - (to[8] - from[8]) * .004 * Math.sin(Math.PI * e), head[1] - .28], hem: P2 = [(lL[1][0] + lR[1][0]) / 2 * .12 + hip[0] * .88 + swing * .6, hip[1] - .24];
    const second = [arm(-1, a[1] * .5 + 40, a[0]), arm(1, a[3] * .5 + 40, a[2])], one = (m: P2, n: P2) => [...m, ...n], limb = (m: P2[]) => [one(m[0], m[1]), one(m[1], m[2]), one(m[2], m[3])];
    const parts = [one(chest, hip), one(neck, chest), one(head, head), ...limb(aL), ...limb(aR), ...limb(lL), ...limb(lR), dress === 0 ? one(head, hair) : dress === 1 ? one(hip, hem) : one(second[0][0], second[0][1]),
      one(second[0][1], second[0][2]), one(second[1][0], second[1][1]), one(second[1][1], second[1][2])];
    // Feet on the floor, except in the leap between two poses.
    const lift = -.80 - Math.min(lL[2][1], lR[2][1]) + jump - dip + .16 * kick; for (const s of parts) { s[1] += lift; s[3] += lift; }
    return parts.flat();
  };
  for (let set = 0; set < 2; set++) for (let e = 0; e < 5; e++) J.push(...bones(b - e * mix(.12, 1, p.danceLag), set));
  const fat = mix(.7, 1.45, p.danceBuild), hand = mix(.05, .10, G[20]), flare = mix(.05, .13, G[21]), thigh = mix(.085, .125, G[22]), limbs = [[.062, .05], [.05, .034], [hand, hand * .8]], legs = [[thigh, .065], [.062, flare], [.055, .035]], none = [0, 0];
  const W = [[.155, .12], [.05, .10], [.12, .12], ...limbs, ...limbs, ...legs, ...legs, dress === 0 ? [.12, .05] : dress === 1 ? [.12, .23] : dress === 2 ? [.055, .045] : none, ...(dress === 2 ? [[.045, .05], [.055, .045], [.045, .05]] : [none, none, none])];
  return { options: [p.danceCrew, p.danceEchoes, p.danceRings, p.danceCloth, p.danceFloor, p.danceLeaves, 0, 0], parts: { uJ: J, uW: W.flat().map(w => w * fat) } };
};
const PARTS: Record<LoopKind, Parts> = {
  masks: p => ({ options: [p.faceView, p.faceCrown, p.faceEyes, p.faceGround, p.faceGrit, p.faceSing, 0, 0], parts: {} }), clay, brush, dancers,
  paperstage: p => ({ options: [p.stageForm, p.stageCut, p.stageSize, p.stageSun, p.stageShadow, 0, 0, 0], parts: {} }),
};
