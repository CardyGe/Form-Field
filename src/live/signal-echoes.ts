import * as THREE from 'three';
import { SIGNAL_MAX_POSES, type LiveSettings } from './settings';
import type { Passes } from './passes';
import { echoInkGLSL } from '../rendering/echo-ink';

/** One picture per pose. 16 at this size are about 66 MB on the graphics card. */
const SIZE = [960, 540] as const;
/** A new pose may be taken this much early, because people are found about 11 times a second and not on the dot. */
const EARLY = .045;

/**
 * What is kept of a pose. r: its outline. g: how much of it is here. b: the lines inside it, from folds and faces.
 * a: distance to its outline in picture heights. The room never enters: everything is cut by the person.
 */
const captureFragment = /* glsl */`
uniform sampler2D uSubject, uCamera, uBody;
const vec2 SHAPE = vec2(9. / 16., 1.);
/** The cutout, evened out over a few pixels, so a coarse mask still gives a clean line. */
float body(vec2 p) {
  float m = texture2D(uSubject, p).a * .16;
  for (int i = 0; i < 6; i++) {
    float t = float(i) * 1.0471976; vec2 d = vec2(cos(t), sin(t)) * SHAPE;
    m += texture2D(uSubject, p + d * .0026).a * .08 + texture2D(uSubject, p + (d * .866 + d.yx * vec2(-.28125, .8889)) * .0052).a * .06;
  }
  return m;
}
float luma(vec2 p) { return dot(texture2D(uCamera, p).rgb, vec3(.299, .587, .114)); }
void main() {
  const float E = .0022;
  float here = body(vUv);
  vec2 slope = vec2(body(vUv + vec2(E, 0.) * SHAPE) - body(vUv - vec2(E, 0.) * SHAPE), body(vUv + vec2(0., E)) - body(vUv - vec2(0., E))) / (2. * E);
  float steep = length(slope), off = abs(here - .5) / max(steep, 1e-3);
  float line = exp(-off * off / (.0021 * .0021)) * smoothstep(8., 40., steep);
  // Where the picture ends, somebody cut off by it has no outline.
  vec2 wall = min(vUv, 1. - vUv) / SHAPE;
  line *= smoothstep(.03, .055, min(wall.x, wall.y));
  vec2 grain = vec2(luma(vUv + vec2(.0035, 0.) * SHAPE) - luma(vUv - vec2(.0035, 0.) * SHAPE), luma(vUv + vec2(0., .0035)) - luma(vUv - vec2(0., .0035)));
  float inside = smoothstep(.75, 1., here), fold = smoothstep(.16, .42, length(grain)) * inside;
  gl_FragColor = vec4(line, smoothstep(.35, .65, here), fold, texture2D(uBody, vUv).r);
}`;

export const echoGLSL = echoInkGLSL + /* glsl */`
uniform highp sampler2DArray uPoseStack;
/** Newest first. x: its picture. y: strength. z: age. w: seed. */
uniform vec4 uPoses[${SIGNAL_MAX_POSES}];
uniform float uPoseFill, uPoseBreak, uPoseGrow; uniform int uPoseShown;

/** Light, and may go over 1: the finish rolls it off. */
vec3 poseEchoes(vec2 uv) {
  vec3 light = vec3(0.); float through = 1.; vec2 p = uv * vec2(16. / 9., 1.);
  for (int i = 0; i < uPoseShown; i++) {
    vec4 pose = uPoses[i]; float age = pose.z, out_ = age * uPoseGrow * .3;
    // Most of the picture has nothing of this pose: skip it there, further off than a line can crackle.
    vec4 kept = textureLod(uPoseStack, vec3(uv, pose.x), 0.);
    if (kept.r + kept.g < .004 && kept.a > out_ + .02) continue;
    vec2 at = clamp(uv + crackle(p, age, pose.w, uPoseBreak) * vec2(9. / 16., 1.), .001, .999);
    kept = textureLod(uPoseStack, vec3(at, pose.x), 0.);
    float line = kept.r;
    if (uPoseGrow > 0.) { float d = (kept.a - out_) / .0024; line = mix(line, exp(-d * d), smoothstep(.0, .012, out_)); }
    vec3 ink = ageInk(age);
    float life = line + kept.b > .004 ? lineLife(p, age, pose.w, uPoseBreak) : 0., wash = clamp(kept.g * uPoseFill * washLife(age), 0., 1.) * pose.y;
    // A newer pose stands in front: its wash covers the washes behind it, and dims their lines a little.
    light += ink * wash * .55 * through;
    light += (hotLine(ink, line, age) * 1.7 + ink * kept.b * .5 * (1. - .4 * age)) * life * pose.y * mix(.45, 1., through);
    through *= 1. - wash * .8;
  }
  return light;
}`;

/** Keeps the last poses, one picture each, taken only when people have really been found anew. */
export class SignalEchoes {
  private readonly capture: THREE.ShaderMaterial;
  private readonly stack: THREE.WebGLArrayRenderTarget;
  private readonly times = Array<number>(SIGNAL_MAX_POSES).fill(-Infinity);
  private readonly seeds = Array<number>(SIGNAL_MAX_POSES).fill(0);
  private readonly poses = Array.from({ length: SIGNAL_MAX_POSES }, () => new THREE.Vector4());
  private readonly inks = Array.from({ length: 5 }, () => new THREE.Vector3());
  private next = 0;
  private taken = 0;
  private due = -Infinity;

  constructor(private readonly passes: Passes) {
    this.stack = new THREE.WebGLArrayRenderTarget(...SIZE, SIGNAL_MAX_POSES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.stack.texture.colorSpace = THREE.NoColorSpace;
    this.capture = passes.material(captureFragment, { uSubject: { value: null }, uCamera: { value: null }, uBody: { value: null } });
  }

  uniforms(): Record<string, THREE.IUniform> {
    return { uPoseStack: { value: this.stack.texture }, uPoses: { value: this.poses }, uEchoInk: { value: this.inks }, uPoseFill: { value: 0 }, uPoseBreak: { value: 0 }, uPoseGrow: { value: 0 }, uPoseShown: { value: 0 } };
  }

  /** fresh: people were found anew in this frame. */
  apply(from: { subject: THREE.Texture; camera: THREE.Texture; body: THREE.Texture }, time: number, fresh: boolean, settings: LiveSettings['signal'], uniforms: Record<string, THREE.IUniform>): void {
    const { poseSpacing: spacing, poseCount } = settings, amount = settings.removeBackground ? settings.poseEcho : 0;
    uniforms.uPoseShown.value = 0;
    if (amount === 0) { if (this.due !== -Infinity) this.clear(); return; }
    if (fresh && !settings.hold && time >= this.due - EARLY) {
      const u = this.capture.uniforms;
      u.uSubject.value = from.subject; u.uCamera.value = from.camera; u.uBody.value = from.body;
      this.passes.draw(this.capture, this.stack, this.next);
      this.times[this.next] = time; this.seeds[this.next] = this.taken++ * .618034 % 1;
      this.next = (this.next + 1) % SIGNAL_MAX_POSES;
      // Keeps the pace on average, without catching up after a gap.
      this.due = Math.max(this.due + spacing, time + spacing * .5);
    }
    let shown = 0;
    for (let rank = 0; rank < poseCount; rank++) {
      const slot = (this.next + SIGNAL_MAX_POSES - 1 - rank) % SIGNAL_MAX_POSES, old = time - this.times[slot], age = old / (spacing * poseCount);
      if (!(age < 1)) break;
      this.poses[shown++].set(slot, amount * Math.min(1, old / (spacing * .5)), age, this.seeds[slot]);
    }
    const colour = new THREE.Color();
    this.inks.forEach((v, i) => { colour.set(settings.palette[i]); v.set(colour.r, colour.g, colour.b); });
    uniforms.uPoseShown.value = shown; uniforms.uPoseFill.value = settings.poseFill;
    uniforms.uPoseBreak.value = settings.poseBreak; uniforms.uPoseGrow.value = settings.poseGrow;
  }

  clear(): void { this.times.fill(-Infinity); this.next = 0; this.due = -Infinity; }
  dispose(): void { this.capture.dispose(); this.stack.dispose(); }
}
