/**
 * Depth in tracking: turns the model's answers into the `depth` texture looks read, lined up with `camera`.
 *
 * The model's edges are soft and a little late, and between a person and the wall it draws a slope, which looks like a
 * sheet of rubber. So near a person's outline depth is taken only from well inside them, and the room's only from well
 * outside. Each person's distance (`place`) is kept apart from their own shape (`relief`), or bodies come out flat.
 *
 * Without depth (no helper, still starting, or Reverse with the camera lined up with the wall, where it sees the picture
 * itself) people stand rounded in front of a plain room, made from their outline alone.
 */
import * as THREE from 'three';
import type { Pair, Passes } from './passes';
import { DEPTH_SIZE, DepthRange, type DepthMap, type DepthProvider } from './DepthProvider';
import { personGLSL } from './Lit';
import { viewGLSL } from './tracking-shaders';

export const DEPTH_FIELD = [640, 360] as const;
const NEAR_SIZE = [480, 270] as const, SPLIT_SIZE = [320, 180] as const, PLACE_SIZE = [80, 45] as const;
/** Seconds depth takes to come in over the plain room, and to go. */
const PRESENCE_SECONDS = .6;

/**
 * For looks. depthAt: r 0 far to 1 near; g how near the person is as a whole; b their own shape, above 0 towards the camera;
 * a how much of a person is there. depthNormal: which way the surface faces, z towards the camera, bent `bold` times.
 */
export const depthGLSL = /* glsl */`
uniform sampler2D uDepth;
vec4 depthAt(vec2 p) { return texture2D(uDepth, clamp(p, vec2(.002), vec2(.998))); }
/** The slope one way: only from sides that are still the same surface, or an outline would read as a cliff. */
float slopeOf(vec4 here, vec4 before, vec4 after) {
  float l = here.r - before.r, r = after.r - here.r;
  float wl = (1. - smoothstep(.02, .05, abs(l))) * (1. - smoothstep(.1, .4, abs(here.a - before.a))), wr = (1. - smoothstep(.02, .05, abs(r))) * (1. - smoothstep(.1, .4, abs(here.a - after.a)));
  return (l * wl + r * wr) / max(wl + wr, 1.);
}
vec3 depthNormal(vec2 p, float bold) {
  vec2 slope = vec2(0.); vec4 here = depthAt(p);
  for (int i = 1; i <= 3; i++) {
    float r = float(i) * .0045; vec2 e = vec2(r * 9. / 16., r);
    slope += vec2(slopeOf(here, depthAt(p - vec2(e.x, 0.)), depthAt(p + vec2(e.x, 0.))), slopeOf(here, depthAt(p - vec2(0., e.y)), depthAt(p + vec2(0., e.y)))) / r;
  }
  return normalize(vec3(-slope / 3. * bold, 1.));
}`;

const alignFragment = /* glsl */`
uniform sampler2D uRaw, uBefore; uniform float uLow, uHigh, uFirst;
${viewGLSL}
void main() {
  vec2 view = clamp(cameraUv(vUv), 0., 1.);
  float now = clamp((texture2D(uRaw, vec2(view.x, 1. - view.y)).r - uLow) / (uHigh - uLow), 0., 1.), before = texture2D(uBefore, vUv).r;
  // What stands still is averaged over several answers; what moves is taken as it is.
  gl_FragColor = vec4(mix(before, now, max(uFirst, mix(.22, 1., smoothstep(.012, .07, abs(now - before))))), 0., 0., 1.);
}`;

/** rg: people's depth and how much of it; ba: the room's. */
const splitFragment = /* glsl */`
uniform sampler2D uNear, uPeople, uBody; uniform vec2 uStep; uniform float uReady, uAcross; uniform sampler2D uHalf;
void main() {
  vec4 sum = vec4(0.);
  for (int i = -5; i <= 5; i++) {
    float w = exp(-float(i * i) / 9.); vec2 p = vUv + uStep * float(i);
    if (uAcross > .5) {
      float d = texture2D(uNear, p).r, m = texture2D(uPeople, p).r * uReady, r = texture2D(uBody, p).r;
      float inside = smoothstep(.5, .9, m) * (.02 + smoothstep(0., .022, -r)), outside = (1. - smoothstep(.1, .5, m)) * (.02 + smoothstep(0., .03, r));
      sum += w * vec4(d * inside, inside, d * outside, outside);
    } else sum += w * texture2D(uHalf, p);
  }
  gl_FragColor = sum;
}`;

const placeFragment = /* glsl */`
uniform sampler2D uSplit, uBefore; uniform vec2 uStep; uniform float uAcross, uFollow;
void main() {
  vec2 sum = vec2(0.);
  for (int i = -12; i <= 12; i++) sum += exp(-float(i * i) / 60.) * texture2D(uSplit, vUv + uStep * float(i)).rg;
  if (uAcross > .5) { gl_FragColor = vec4(sum, 0., 1.); return; }
  vec4 before = texture2D(uBefore, vUv);
  gl_FragColor = sum.y > .001 ? vec4(before.a > .5 ? mix(before.r, sum.x / sum.y, uFollow) : sum.x / sum.y, 0., 0., 1.) : vec4(before.rgb, 0.);
}`;

const resolveFragment = /* glsl */`
${personGLSL}
uniform sampler2D uNear, uSplit, uPlace, uBody; uniform float uPresence, uTime;
void main() {
  float m = person(vUv), r = texture2D(uBody, vUv).r;
  // From the outline alone: people rounded, on a floor that comes towards the camera.
  float round = sqrt(clamp(-r * 9., 0., 1.)), plainRoom = .1 + .3 * pow(1. - vUv.y, 2.2), plainPlace = .62;
  vec4 plain = vec4(mix(plainRoom, plainPlace - .06 + .16 * round, m), plainPlace, (round - .4) * .16 * m, m);
  if (uPresence <= 0.) { gl_FragColor = plain; return; }
  vec4 split = texture2D(uSplit, vUv); float near = texture2D(uNear, vUv).r;
  float body = split.g > .001 ? split.r / split.g : near, room = split.a > .001 ? split.b / split.a : near, place = texture2D(uPlace, vUv).r;
  // Well inside, the model's own finer answer.
  body = mix(body, near, .6 * smoothstep(.02, .05, -r));
  gl_FragColor = mix(plain, vec4(mix(room, body, m), mix(body, place, .9), (body - place) * m, m), uPresence);
}`;

export class Depth {
  private readonly near: Pair;
  private readonly half: THREE.WebGLRenderTarget;
  private readonly split: THREE.WebGLRenderTarget;
  private readonly placeHalf: THREE.WebGLRenderTarget;
  private readonly place: Pair;
  private readonly field: THREE.WebGLRenderTarget;
  private readonly align: THREE.ShaderMaterial;
  private readonly divide: THREE.ShaderMaterial;
  private readonly average: THREE.ShaderMaterial;
  private readonly resolve: THREE.ShaderMaterial;
  private readonly raw: THREE.DataTexture;
  private readonly range = new DepthRange();
  private last: DepthMap | null = null;
  private lastAt = 0;
  private clock = 0;
  private first = true;
  /** 0 to 1: how far real depth has come in. */
  presence = 0;
  /** Answers taken, for the checks. */
  found = 0;

  constructor(private readonly passes: Passes) {
    this.near = passes.pair(...NEAR_SIZE);
    this.half = passes.target(...SPLIT_SIZE); this.split = passes.target(...SPLIT_SIZE);
    this.placeHalf = passes.target(...PLACE_SIZE); this.place = passes.pair(...PLACE_SIZE);
    this.field = passes.target(...DEPTH_FIELD);
    this.raw = new THREE.DataTexture(new Uint16Array(DEPTH_SIZE[0] * DEPTH_SIZE[1]), ...DEPTH_SIZE, THREE.RedFormat, THREE.HalfFloatType);
    this.raw.minFilter = this.raw.magFilter = THREE.LinearFilter; this.raw.needsUpdate = true;
    this.align = passes.material(alignFragment, { uRaw: { value: this.raw }, uBefore: { value: null }, uLow: { value: 0 }, uHigh: { value: 1 }, uFirst: { value: 1 }, uMirror: { value: 0 }, uWarp: { value: new THREE.Matrix3() } });
    this.divide = passes.material(splitFragment, { uNear: { value: null }, uPeople: { value: null }, uBody: { value: null }, uHalf: { value: null }, uStep: { value: new THREE.Vector2() }, uReady: { value: 0 }, uAcross: { value: 1 } });
    this.average = passes.material(placeFragment, { uSplit: { value: null }, uBefore: { value: null }, uStep: { value: new THREE.Vector2() }, uAcross: { value: 1 }, uFollow: { value: .3 } });
    this.resolve = passes.material(resolveFragment, { uNear: { value: null }, uSplit: { value: this.split.texture }, uPlace: { value: null }, uBody: { value: null }, uPeople: { value: null }, uReady: { value: 1 }, uPresence: { value: 0 }, uTime: { value: 0 } });
  }

  get texture(): THREE.Texture { return this.field.texture; }
  get target(): THREE.WebGLRenderTarget { return this.field; }

  /** One display frame. `provider` is null where depth cannot be found. `changed`: people were found anew. */
  update(step: number, provider: DepthProvider | null, firstFrameId: number, feed: { people: THREE.Texture; body: THREE.Texture; mirror: boolean; warp: THREE.Matrix3; changed: boolean }): void {
    const { passes } = this, map = provider?.latest() ?? null;
    this.clock += step;
    const fresh = map !== null && map !== this.last && map.frameId >= firstFrameId;
    if (fresh) {
      this.last = map; this.found++;
      this.range.update(map.data, Math.min(.5, this.clock - this.lastAt)); this.lastAt = this.clock;
      (this.raw.image.data as unknown as Uint16Array).set(map.data); this.raw.needsUpdate = true;
      const a = this.align.uniforms;
      a.uBefore.value = this.near.read.texture; a.uLow.value = this.range.low; a.uHigh.value = this.range.high; a.uFirst.value = this.first ? 1 : 0;
      a.uMirror.value = feed.mirror ? 1 : 0; (a.uWarp.value as THREE.Matrix3).copy(feed.warp);
      passes.draw(this.align, this.near.write); this.near.swap(); this.first = false;
    }
    const before = this.presence, ready = !!provider?.ready && !this.first;
    this.presence = Math.min(1, Math.max(0, this.presence + (ready ? 1 : -1) * step / PRESENCE_SECONDS));
    if (!fresh && !feed.changed && this.presence === before) return;
    if (this.presence > 0) {
      const d = this.divide.uniforms, p = this.average.uniforms;
      d.uNear.value = this.near.read.texture; d.uPeople.value = feed.people; d.uBody.value = feed.body; d.uReady.value = 1;
      // Not even bound while it is drawn into: WebGL then refuses the whole draw.
      d.uHalf.value = null; d.uAcross.value = 1; d.uStep.value.set(1 / SPLIT_SIZE[0], 0); passes.draw(this.divide, this.half);
      d.uHalf.value = this.half.texture; d.uAcross.value = 0; d.uStep.value.set(0, 1 / SPLIT_SIZE[1]); passes.draw(this.divide, this.split);
      p.uSplit.value = this.split.texture; p.uAcross.value = 1; p.uStep.value.set(1 / PLACE_SIZE[0], 0); passes.draw(this.average, this.placeHalf);
      p.uSplit.value = this.placeHalf.texture; p.uBefore.value = this.place.read.texture; p.uAcross.value = 0; p.uStep.value.set(0, 1 / PLACE_SIZE[1]);
      passes.draw(this.average, this.place.write); this.place.swap();
    }
    const r = this.resolve.uniforms;
    r.uNear.value = this.near.read.texture; r.uPlace.value = this.place.read.texture; r.uBody.value = feed.body; r.uPeople.value = feed.people; r.uPresence.value = this.presence;
    passes.draw(this.resolve, this.field);
  }

  /** Another source, or the camera lands elsewhere in the picture: nothing found before still fits. */
  reset(): void { this.first = true; this.presence = 0; this.last = null; this.range.reset(); }

  dispose(): void { for (const item of [this.near, this.half, this.split, this.placeHalf, this.place, this.field, this.raw, this.align, this.divide, this.average, this.resolve]) item.dispose(); }
}
