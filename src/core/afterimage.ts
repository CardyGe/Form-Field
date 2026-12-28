/**
 * Afterimage's figure. A dance is a row of key poses, one a beat; between them the body travels, hits and holds. Everything
 * is worked out from the moment alone, so an echo is simply the same figure at an earlier moment and any loop closes exactly.
 * Metres: x to the right, y up, z towards you, the floor at 0.
 */
export type Vec3 = [number, number, number];
/** One bone or muscle: a cone with round ends. */
export interface Bone { a: Vec3; b: Vec3; ra: number; rb: number; cloth?: boolean }

/** Hands: outwards, up and forwards from their own shoulder. Feet: outwards from the middle, up, forwards. */
interface Key { x?: number; drop?: number; hop?: number; lean?: number; bend?: number; yaw?: number; twist?: number; nod?: number; tilt?: number; l: Vec3; r: Vec3; lf?: Vec3; rf?: Vec3 }

const LOW: Vec3 = [.40, -.36, .10], HIGH: Vec3 = [.27, .50, .02], OUT: Vec3 = [.56, .06, .02], STAND: Vec3 = [.17, 0, 0];
/** Eight beats each. A turn is told in whole turns so the end meets the start. */
export const DANCES: { name: string; keys: Key[]; turns?: number }[] = [
  { name: 'Wings', keys: [
    { drop: .10, l: LOW, r: LOW, lf: [.24, 0, 0], rf: [.24, 0, 0], bend: .12, nod: .2 },
    { drop: 0, l: HIGH, r: HIGH, nod: -.35, bend: -.1 },
    { x: -.16, drop: .06, lean: .22, l: OUT, r: [.40, .38, .05], lf: [.34, 0, 0], tilt: .2, twist: .2 },
    { x: .16, drop: .06, lean: -.22, l: [.40, .38, .05], r: OUT, rf: [.34, 0, 0], tilt: -.2, twist: -.2 },
    { drop: .16, l: [-.24, .06, .34], r: [-.24, .02, .38], bend: .22, nod: .35, lf: [.26, 0, 0], rf: [.26, 0, 0] },
    { drop: 0, hop: .05, l: [.44, .34, -.04], r: [.44, .34, -.04], nod: -.3, bend: -.14 },
    { x: -.10, drop: .08, lean: -.16, l: [.50, -.24, .05], r: [.12, .54, .04], tilt: -.25, twist: .3, lf: [.30, 0, 0] },
    { x: .10, drop: .08, lean: .16, l: [.12, .54, .04], r: [.50, -.24, .05], tilt: .25, twist: -.3, rf: [.30, 0, 0] },
  ] },
  { name: 'Vogue', keys: [
    { drop: .02, l: [-.02, .20, .16], r: [.30, -.34, .12], twist: .35, tilt: .2, lf: [.20, 0, .08] },
    { x: .06, drop: .05, l: [.55, .03, 0], r: [-.06, .26, .14], twist: -.3, lean: .1, rf: [.30, 0, .05] },
    { drop: .02, l: [.02, .55, 0], r: [.02, .55, 0], bend: -.12, nod: -.3 },
    { x: -.08, drop: .14, l: [.16, .30, .20], r: [.55, -.02, .04], lean: -.2, twist: .4, lf: [.36, 0, 0], tilt: -.25 },
    { drop: .05, l: [-.20, .14, .26], r: [-.06, -.10, .28], twist: 0, nod: .25 },
    { x: .10, drop: .10, l: [.30, -.40, .05], r: [.20, .50, .05], lean: .24, twist: -.45, rf: [.36, 0, 0], tilt: .3 },
    { drop: .20, l: [.36, .16, .26], r: [.36, .16, .26], bend: .18, lf: [.32, 0, 0], rf: [.32, 0, 0] },
    { drop: 0, l: [.10, .22, -.10], r: [.44, -.30, .08], twist: .2, tilt: -.2, bend: -.08 },
  ] },
  { name: 'Club', keys: [
    { x: -.12, drop: .12, l: [.16, .46, .10], r: [.30, .02, .28], lean: .10, lf: [.28, 0, 0], rf: [.12, .10, .06] },
    { x: -.05, drop: .02, l: [.10, .54, .06], r: [.22, .30, .26], twist: .2, nod: -.2 },
    { x: .12, drop: .12, l: [.30, .02, .28], r: [.16, .46, .10], lean: -.10, rf: [.28, 0, 0], lf: [.12, .10, .06] },
    { x: .05, drop: .02, l: [.22, .30, .26], r: [.10, .54, .06], twist: -.2, nod: -.2 },
    { drop: .18, l: [.26, .20, .30], r: [.26, .20, .30], bend: .2, nod: .3, lf: [.27, 0, 0], rf: [.27, 0, 0] },
    { drop: 0, hop: .14, l: [.18, .53, .04], r: [.18, .53, .04], bend: -.1, nod: -.35, lf: [.14, .08, -.12], rf: [.14, .08, -.12] },
    { drop: .15, l: [.42, .10, .20], r: [.12, .42, .24], lean: .14, twist: .3, lf: [.32, 0, 0] },
    { drop: .06, l: [.12, .42, .24], r: [.42, .10, .20], lean: -.14, twist: -.3, rf: [.32, 0, 0] },
  ] },
  { name: 'Pirouette', turns: 1, keys: [
    { drop: .14, l: [.42, -.10, .22], r: [.10, .02, .42], lf: [.22, 0, 0], rf: [.24, 0, .10], bend: .05 },
    { drop: 0, l: [.52, .20, .04], r: [.52, .20, .04], rf: [.16, .30, .16], nod: -.1 },
    { drop: 0, l: [.02, .10, .44], r: [.02, .10, .44], rf: [.10, .46, .12] },
    { drop: 0, l: [.12, .52, .10], r: [.12, .52, .10], rf: [.10, .46, .12], nod: -.2 },
    { drop: 0, l: [.16, .54, .02], r: [.54, .12, .02], rf: [.20, .24, -.20], bend: .05 },
    { drop: .02, l: [.44, .36, .02], r: [.52, -.10, -.10], rf: [.24, .42, -.62], bend: .42, nod: -.5 },
    { drop: .10, l: [.54, .06, .06], r: [.54, .06, .06], rf: [.30, 0, -.22], lean: .06 },
    { drop: .18, l: [.36, -.34, .16], r: [.36, -.34, .16], lf: [.24, 0, 0], rf: [.24, 0, 0], bend: .3, nod: .4 },
  ] },
];

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const size = (a: Vec3) => Math.sqrt(dot(a, a));
const unit = (a: Vec3): Vec3 => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, sub(b, a), t);
const fract = (v: number) => v - Math.floor(v);
/** 0 at `from`, 1 at `to`, eased: a limb that changes its mind does it over a little way, never at once. */
const ease = (from: number, to: number, v: number) => { const u = Math.min(1, Math.max(0, (v - from) / (to - from))); return u * u * (3 - 2 * u); };
/** Turns about x (bend forwards), z (lean) and y (yaw), in that order. */
function turn([x, y, z]: Vec3, bend: number, lean: number, yaw: number): Vec3 {
  let c = Math.cos(bend), s = Math.sin(bend); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(lean); s = Math.sin(lean); [x, y] = [x * c + y * s, y * c - x * s];
  c = Math.cos(yaw); s = Math.sin(yaw); return [x * c + z * s, y, z * c - x * s];
}
/** The joint between two bones of these lengths, bent towards `pole`; and the end, pulled in if it is out of reach. */
export function bendJoint(from: Vec3, to: Vec3, upper: number, lower: number, pole: Vec3): { joint: Vec3; end: Vec3 } {
  const way = sub(to, from), far = Math.min(Math.max(size(way), Math.abs(upper - lower) + .02), (upper + lower) * .995), dir = unit(way);
  const along = (upper * upper - lower * lower + far * far) / (2 * far), out = Math.sqrt(Math.max(0, upper * upper - along * along));
  let side = add(pole, dir, -dot(pole, dir)); if (size(side) < 1e-4) side = [dir[1], -dir[0], 0];
  return { joint: add(add(from, dir, along), unit(side), out), end: add(from, dir, far) };
}

/** Between beats: 0 floats from pose to pose, 1 throws itself into each and holds. */
function travel(u: number, snap: number): number {
  const flow = u * u * (3 - 2 * u), v = Math.min(1, u / .55), hit = 1 - (1 - v) ** 3 * (1 + 2.2 * v);
  return flow + (hit - flow) * snap;
}
/** The keys at a moment of the round (0 to 1), `late` for what trails behind the hips. */
function at(dance: typeof DANCES[number], t: number, snap: number) {
  const n = dance.keys.length, x = fract(t) * n, i = Math.floor(x) % n, u = travel(x - Math.floor(x), snap), a = dance.keys[i], b = dance.keys[(i + 1) % n];
  const num = (k: 'x' | 'drop' | 'hop' | 'lean' | 'bend' | 'twist' | 'nod' | 'tilt') => (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * u;
  // A hand goes round its shoulder, not straight through it.
  const swing = (p: Vec3, q: Vec3): Vec3 => { const m = mix(p, q, u), want = size(p) + (size(q) - size(p)) * u, l = size(m); return l > .05 ? add([0, 0, 0], m, 1 + (want / l - 1) * .75) : m; };
  const step = (p: Vec3 = STAND, q: Vec3 = STAND): Vec3 => { const m = mix(p, q, u), moved = Math.hypot(q[0] - p[0], q[2] - p[2]); return [m[0], m[1] + Math.sin(Math.PI * u) * Math.min(.09, moved * .5), m[2]]; };
  return { num, l: swing(a.l, b.l), r: swing(a.r, b.r), lf: step(a.lf, b.lf), rf: step(a.rf, b.rf) };
}

/** `round`: 0 to 1 through the dance. `spin`: extra turn in radians. */
export function dancerBones(danceIndex: number, round: number, snap: number, spin = 0): Bone[] {
  const dance = DANCES[Math.max(0, Math.min(DANCES.length - 1, Math.round(danceIndex)))], beat = 1 / dance.keys.length;
  const hips = at(dance, round, snap), chest = at(dance, round - beat * .07, snap), arms = at(dance, round - beat * .12, snap), head = at(dance, round - beat * .16, snap);
  const yaw = spin + (dance.turns ?? 0) * Math.PI * 2 * fract(round), out: Bone[] = [], bone = (a: Vec3, b: Vec3, ra: number, rb = ra, cloth = false) => out.push({ a, b, ra, rb, cloth });
  // The whole body breathes with the beat.
  const bounce = .018 * Math.cos(fract(round) * dance.keys.length * Math.PI * 2), pelvis: Vec3 = [hips.num('x'), .95 - hips.num('drop') + hips.num('hop') + bounce, 0];
  const world = (v: Vec3, bend: number, lean: number, y: number) => add(pelvis, turn(v, bend, lean, y));
  const bend = chest.num('bend'), lean = chest.num('lean'), turned = yaw + chest.num('twist');
  const waist = world([0, .17, .005], bend * .4, lean * .5, yaw), ribs = world([0, .33, .015], bend, lean, turned), collar = world([0, .475, -.005], bend, lean, turned), neck = world([0, .56, .012], bend, lean, turned);
  const nod = bend + head.num('nod'), tilt = lean + head.num('tilt'), look = turned + head.num('twist') * .5, skull = add(neck, turn([0, .125, .012], nod, tilt, look)), chin = add(neck, turn([0, .062, .052], nod, tilt, look));
  const across = (w: number, v: Vec3, b: number, l: number, y: number): [Vec3, Vec3] => [world([v[0] - w, v[1], v[2]], b, l, y), world([v[0] + w, v[1], v[2]], b, l, y)];
  // The trunk is one shape: flanks from hip to waist to ribs, the shoulders across the top, and a slope up to the neck.
  bone(...across(.066, [0, -.01, 0], 0, 0, yaw), .086, .086, true); bone(waist, ribs, .082, .092, true); bone(pelvis, waist, .09, .08, true);
  bone(...across(.112, [0, .432, 0], bend, lean, turned), .056, .056, true); bone(neck, chin, .038, .043); bone(collar, neck, .05, .037);
  for (const side of [-1, 1]) {
    const flank = world([side * .052, .175, .004], bend * .4, lean * .5, yaw), armpit = world([side * .098, .385, .004], bend, lean, turned);
    bone(world([side * .070, .01, 0], 0, 0, yaw), flank, .084, .066, true); bone(flank, armpit, .066, .066, true); bone(neck, world([side * .15, .458, -.01], bend, lean, turned), .032, .036);
  }
  // One width all through: a change of width shows as a seam across the forehead.
  bone(skull, add(skull, turn([0, .034, -.012], nod, tilt, look)), .079);
  // Hair: tied at the back, each length of it where the head was a little earlier.
  const headAt = (late: number): Vec3 => { const h = at(dance, round - beat * late, snap), t = h.num('lean') + h.num('tilt') * .8, b = h.num('bend') + h.num('nod'); return [h.num('x') + .62 * Math.sin(t), h.num('hop') - h.num('drop') - .25 * Math.abs(b), -.4 * Math.sin(b)]; };
  const now = headAt(.16), swing = (late: number): Vec3 => { const o = sub(headAt(late), now); return [o[0] * 1.15, o[1] * .9, o[2] * .8]; }, knot = add(skull, turn([0, .062, -.092], nod, tilt, look));
  let lock = knot; bone(add(skull, turn([0, .035, -.045], nod, tilt, look)), knot, .040, .034);
  for (const [i, late] of [.34, .5, .66, .82].entries()) { const next = add(add(knot, turn([0, -.075 * (i + 1), -.05 - .012 * i], 0, 0, yaw)), swing(late), .35 + .2 * i); bone(lock, next, [.034, .036, .032, .022][i], [.036, .032, .022, .006][i], true); lock = next; }
  for (const side of [-1, 1]) {
    const reach = side < 0 ? arms.l : arms.r, rise = Math.max(0, reach[1]) * .13, shoulder = world([side * (.178 - rise * .35), .452 + rise, 0], bend, lean, turned);
    const wanted = add(shoulder, turn([reach[0] * side, reach[1], reach[2]], bend * .6, lean, turned)), pole = turn([side * .75, -.75 + .65 * ease(.05, .42, reach[1]), -.5], bend, lean, turned);
    const { joint: elbow, end: wrist } = bendJoint(shoulder, wanted, .285, .255, pole), fore = unit(sub(wrist, elbow));
    bone(shoulder, mix(shoulder, elbow, .45), .051, .043); bone(mix(shoulder, elbow, .4), elbow, .043, .034); bone(elbow, mix(elbow, wrist, .35), .034, .037); bone(mix(elbow, wrist, .3), wrist, .037, .022);
    // The hand: flat, turned to the front, its fingers fanned. It lags the arm a little, as a real one does.
    const thumbward = unit(sub([0, 0, 1].map((v, i) => v - fore[2] * fore[i]) as Vec3, [0, 0, 0])), fan = unit([fore[1] * thumbward[2] - fore[2] * thumbward[1], fore[2] * thumbward[0] - fore[0] * thumbward[2], fore[0] * thumbward[1] - fore[1] * thumbward[0]]), s = -side;
    const palm = add(wrist, fore, .062); bone(add(wrist, fore, .012), palm, .024, .033);
    for (let f = 0; f < 4; f++) {
      const o = (f - 1.5) / 1.5, root = add(add(palm, fan, o * .026 * s), fore, .016), way = unit(add(add(fore, fan, o * .34 * s), thumbward, .10)), length = [.066, .08, .076, .058][f];
      bone(root, add(root, way, length), .0105, .0072);
    }
    bone(add(wrist, fore, .03), add(add(wrist, fore, .074), fan, -.062 * s), .015, .009);
    const step = side < 0 ? hips.lf : hips.rf, foot = turn([step[0] * side, 0, step[2]], 0, 0, yaw), ankle: Vec3 = [pelvis[0] * .55 + foot[0], .085 + step[1], foot[2]], hip = world([side * .074, -.03, 0], 0, 0, yaw);
    const { joint: knee, end: heel } = bendJoint(hip, ankle, .435, .42, turn([side * .45, 0, 1], 0, 0, yaw)), toes = turn([side * .5, -.38 - .92 * ease(0, .09, step[1]), 1], 0, 0, yaw);
    bone(hip, mix(hip, knee, .5), .082, .068, true); bone(mix(hip, knee, .45), knee, .069, .047, true); bone(knee, mix(knee, heel, .35), .047, .05, true); bone(mix(knee, heel, .3), heel, .05, .031, true); bone(heel, add(heel, unit(toes), .155), .038, .026, true);
  }
  return out;
}

/** Two hands reaching up from below, close to: fingers open and close one after another. Placed so they fill the same space as a dancer's upper half. */
export function handBones(round: number, snap: number, spin = 0): Bone[] {
  const out: Bone[] = [], bone = (a: Vec3, b: Vec3, ra: number, rb: number) => out.push({ a, b, ra, rb }), beats = 4, soft = (t: number) => { const x = fract(t) * beats, u = travel(fract(x), snap), i = Math.floor(x); const seq = [0, 1, .25, .8]; return seq[i % 4] + (seq[(i + 1) % 4] - seq[i % 4]) * u; };
  for (const side of [-1, 1]) {
    const t = round + (side > 0 ? .5 : 0), sway = Math.sin(Math.PI * 2 * t), open = soft(t), wrist: Vec3 = [side * (.27 + .20 * open) + .17 * sway, 1.03 + .20 * Math.cos(Math.PI * 4 * t) + .10 * open, 0], lean = side * (.06 + .40 * open) + .42 * sway, yaw = spin + side * (.5 - .9 * open);
    const put = (v: Vec3): Vec3 => add(wrist, turn([v[0] * side, v[1], v[2]], -.12, lean, yaw));
    bone(put([0, -1.5, -.10]), put([0, -.55, -.04]), .13, .105); bone(put([0, -.6, -.04]), put([0, -.05, 0]), .106, .064); bone(put([0, -.05, 0]), put([-.02, .06, 0]), .066, .07);
    for (let f = 0; f < 4; f++) {
      const o = f - 1.5, curl = (1 - soft(t - .035 * f - .02)) * 1.25 + .06, root: Vec3 = [o * .052, .235 - Math.abs(o - .3) * .017, 0], spread = o * (.05 + .13 * open), long = [.125, .14, .13, .10][f];
      bone(put([o * .034, .05, 0]), put(root), .046, .036);
      let p = root, bent = curl * .55;
      for (let j = 0; j < 3; j++) { const l = long * [1, .68, .5][j], next = add(p, [Math.sin(spread) * Math.cos(bent) * l, Math.cos(spread) * Math.cos(bent) * l, Math.sin(bent) * l]); bone(put(p), put(next), [.032, .028, .025][j], [.028, .025, .020][j]); p = next; bent += curl * .8; }
    }
    const pinch = .35 + .5 * open, one = put([-.055, .05, .03]), two = add(one, sub(put([-Math.sin(pinch) * .13, Math.cos(pinch) * .13, .05]), put([0, 0, 0]))), three = add(two, sub(put([-Math.sin(pinch * .7) * .10, Math.cos(pinch * .7) * .10, .02]), put([0, 0, 0])));
    bone(put([-.01, -.02, .01]), one, .05, .042); bone(one, two, .040, .031); bone(two, three, .031, .022);
  }
  return out;
}

/** A bird crossing the frame, after Marey's gulls: wings that beat from the shoulder, the tips a moment behind. */
export function birdBones(round: number, snap: number, spin = 0): Bone[] {
  const out: Bone[] = [], bone = (a: Vec3, b: Vec3, ra: number, rb: number) => out.push({ a, b, ra, rb }), beats = 4, wave = (late: number) => { const s = Math.sin(Math.PI * 2 * (round * beats - late)); return s + (Math.sign(s) * Math.abs(s) ** .45 - s) * snap * .6; };
  const lift = 1.28 - .085 * wave(.05), bank = .35 * Math.sin(Math.PI * 2 * round), put = (v: Vec3): Vec3 => { const p = turn(v, -.35, bank * .5, spin + .55 * Math.sin(Math.PI * 2 * round)); return [p[0] + .12 * Math.sin(Math.PI * 2 * round), p[1] + lift, p[2]]; };
  bone(put([0, .02, .14]), put([0, 0, -.12]), .062, .05); bone(put([0, 0, -.1]), put([0, -.01, -.30]), .05, .014); bone(put([0, .03, .14]), put([0, .06, .25]), .045, .04); bone(put([0, .06, .26]), put([0, .045, .36]), .026, .006);
  for (const f of [-1, 0, 1]) bone(put([0, -.01, -.24]), put([f * .085, -.02, -.44]), .02, .014);
  for (const side of [-1, 1]) {
    let p: Vec3 = [side * .045, .03, .05], angle = 0;
    const joints: Vec3[] = [p];
    for (const [i, l] of [.21, .26, .22].entries()) { angle = [.85, .62, .5][i] * wave(.02 + .075 * i) + (i ? -.10 * i : .1); p = [p[0] + side * Math.cos(angle) * l, p[1] + Math.sin(angle) * l, p[2] + [.07, -.05, -.10][i]]; joints.push(p); }
    for (let i = 0; i < 3; i++) bone(put(joints[i]), put(joints[i + 1]), [.034, .026, .019][i], [.026, .019, .008][i]);
    // Feathers hang back from the arm; the last ones open like fingers.
    for (let f = 0; f < 13; f++) {
      const u = (f + .7) / 13 * 3, i = Math.min(2, Math.floor(u)), root = mix(joints[i], joints[i + 1], u - i), tip = f / 12, l = .17 + .12 * Math.sin(tip * 2.4), away = Math.max(0, tip - .55) * 1.9, up = joints[Math.min(3, i + 1)][1] - joints[i][1];
      bone(put(root), put([root[0] + side * away * l, root[1] + up * .22 * away - .01, root[2] - l * (1 - away * .45)]), .020, .012);
    }
  }
  return out;
}

export const AFTER_FORMS = ['Dancer', 'Hands', 'Bird'] as const;
export function figureBones(form: number, dance: number, round: number, snap: number, spin: number): Bone[] {
  return form === 1 ? handBones(round, snap, spin) : form === 2 ? birdBones(round, snap, spin) : dancerBones(dance, round, snap, spin);
}

/**
 * The moments on show, oldest first. Poses are stamped at whole steps of the loop and stay where they are while they age, so
 * `per` stamps to a loop close it exactly. time: 0 to 1 through the loop.
 */
export function stamps(time: number, per: number, count: number): { at: number; age: number; seed: number }[] {
  const now = fract(time) * per, newest = Math.floor(now + 1e-9);
  return Array.from({ length: count }, (_, i) => { const back = count - 1 - i, index = newest - back; return { at: index / per, age: (now - index) / count, seed: ((index % per + per) % per) * .618034 % 1 }; });
}
