/**
 * What the people in front of the camera are doing, as signals a link can follow like the bass or a knob. Read off the outline
 * and the movement the looks already use, so it is right mirrored, in Reverse and lined up with a wall. The biggest person leads.
 */
import * as THREE from 'three';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { Signals } from '../react/signals';

const W = 64, H = 36;
/** Seconds: a pose held this long becomes the new rest. Going back to rest is quick. */
const SETTLES = 20, RETURNS = .5;
/** Someone who has just come in is not whole yet: for this long their rest follows them at once. */
const ARRIVES = 2;

const fragment = /* glsl */`
uniform sampler2D uPeople, uFlow;
void main() {
  vec2 r = vec2(0.);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) {
    vec2 p = vUv + (vec2(float(x), float(y)) - 1.) / vec2(${W * 3}., ${H * 3}.);
    r += vec2(texture2D(uPeople, p).r, texture2D(uFlow, p).b);
  }
  gl_FragColor = vec4(clamp(r / 9., 0., 1.), 0., 1.);
}`;

/** `reach` and `width` are against the size of the person, so coming closer or another person leading does not change them. */
export interface Pose { area: number; x: number; reach: number; width: number; motion: number }

/** The biggest person in a small picture of the outline (red) and movement (green), bottom row first. */
export function readPose(pixels: Uint8Array, w = W, h = H): Pose | null {
  const columns = new Float32Array(w);
  for (let i = 0; i < w * h; i++) if (pixels[i * 4] > 127) columns[i % w]++;
  let from = 0, to = 0, most = 0;
  for (let x = 0; x < w; x++) {
    if (!columns[x]) continue;
    const start = x; let sum = 0;
    while (x < w && columns[x]) sum += columns[x++];
    if (sum > most) { most = sum; from = start; to = x; }
  }
  if (most < w * h * .004) return null;
  let sumX = 0, sumY = 0, motion = 0, high = 0;
  for (let y = 0; y < h; y++) for (let x = from; x < to; x++) {
    const i = (y * w + x) * 4;
    if (pixels[i] <= 127) continue;
    sumX += x + .5; motion += pixels[i + 1] / 255; sumY += y + .5; high = Math.max(high, y + 1);
  }
  const size = Math.sqrt(most);
  return { area: most / (w * h), x: sumX / most / w, reach: (high - sumY / most) / size, width: (to - from) / size, motion: motion / most };
}

const unit = (v: number) => Math.min(1, Math.max(0, v));

/** Poses into signals. Reach and width are measured from how the person stands. */
export class PoseSignals {
  private reach = 0;
  private width = 0;
  private there = false;
  private since = 0;
  readonly signals: Signals = { 'body.move': 0, 'body.up': 0, 'body.wide': 0, 'body.side': .5, 'body.near': 0 };
  step(pose: Pose | null, seconds: number): void {
    const s = this.signals;
    // Nobody there: everything rests, and Side to side stays where it was.
    if (!pose) { this.there = false; s['body.move'] = s['body.up'] = s['body.wide'] = s['body.near'] = 0; return; }
    if (!this.there) { this.there = true; this.since = 0; this.reach = pose.reach; this.width = pose.width; }
    this.since += seconds;
    const settles = this.since < ARRIVES ? .3 : SETTLES, follow = (rest: number, now: number) => rest + (now - rest) * (1 - Math.exp(-seconds / (now > rest ? settles : RETURNS)));
    this.reach = follow(this.reach, pose.reach); this.width = follow(this.width, pose.width);
    s['body.move'] = unit(pose.motion * 1.6);
    // The first few hundredths are the outline's own trembling.
    s['body.up'] = unit((pose.reach - this.reach - .04) / .36);
    s['body.wide'] = unit((pose.width - this.width - .08) / .82);
    s['body.side'] = unit(pose.x);
    s['body.near'] = unit(Math.sqrt(pose.area / .4));
  }
}

export class Bodies {
  private readonly small: THREE.WebGLRenderTarget;
  private readonly shrink: THREE.ShaderMaterial;
  private readonly pose = new PoseSignals();
  private readonly pixels = new Uint8Array(W * H * 4);
  private reading = false;
  private waited = 0;
  constructor(private readonly passes: Passes) {
    this.small = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false });
    this.small.texture.colorSpace = THREE.NoColorSpace;
    this.shrink = passes.material(fragment, { uPeople: { value: null }, uFlow: { value: null } });
  }
  get signals(): Signals { return this.pose.signals; }
  update(feed: TrackingFeed, seconds: number): void {
    this.waited += seconds;
    if (this.reading) return;
    if (!feed.peopleReady) { this.pose.step(null, 0); return; }
    this.shrink.uniforms.uPeople.value = feed.people; this.shrink.uniforms.uFlow.value = feed.flow;
    this.passes.draw(this.shrink, this.small);
    this.passes.renderer.setRenderTarget(null);
    const taken = this.waited; this.waited = 0; this.reading = true;
    this.passes.renderer.readRenderTargetPixelsAsync(this.small, 0, 0, W, H, this.pixels)
      .then(() => this.pose.step(readPose(this.pixels), taken)).catch(() => {}).finally(() => { this.reading = false; });
  }
  dispose(): void { this.small.dispose(); this.shrink.dispose(); }
}
