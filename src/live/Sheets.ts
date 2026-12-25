import * as THREE from 'three';
import { Lit, inkGLSL } from './Lit';
import { depthGLSL } from './Depth';
import type { TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';

const sceneFragment = /* glsl */`
${inkGLSL}
${depthGLSL}
void main() { vec4 d = depthAt(vUv); gl_FragColor = vec4(ink(d.r) * d.r, 1.); }`;

export class Sheets extends Lit {
  private readonly show: THREE.ShaderMaterial;
  constructor(passes: Passes, width: number, height: number) {
    super(passes, width, height);
    this.show = this.own(passes.material(sceneFragment, { uDepth: { value: null }, uInk: this.inks }));
  }
  step(_seconds: number, _time: number, feed: TrackingFeed, settings: LiveSettings): void {
    const p = settings.sheets;
    this.readInks(p.palette); this.show.uniforms.uDepth.value = feed.depth;
    this.draw(this.show, this.scene); this.finish(p.glow);
  }
  clear(): void {}
}
