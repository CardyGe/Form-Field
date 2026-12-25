/** Live feed: the camera as it is, for effects to work on. People and the room fade apart, so either can stand alone. */
import * as THREE from 'three';
import { inkGLSL, personGLSL } from './Lit';
import type { Look, TrackingFeed } from './look';
import type { Passes } from './passes';
import type { LiveSettings } from './settings';

const fragment = /* glsl */`
uniform sampler2D uCamera; uniform vec3 uGround; uniform float uPeopleShown, uRoom, uBright, uContrast, uColour, uTint, uSoft;
${inkGLSL}
${personGLSL}
void main() {
  vec3 c = texture2D(uCamera, vUv).rgb;
  c = clamp((c - .5) * uContrast + .5, 0., 1.);
  c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  float light = dot(c, vec3(.2126, .7152, .0722));
  c = max(mix(vec3(light), c, uColour), 0.);
  // The palette from dark to light, the ground first.
  float t = clamp(pow(light, 1. / 2.2) * 1.05, 0., 1.);
  c = mix(c, mix(uGround, ink(t * .799), smoothstep(0., .25, t)), uTint) * uBright;
  float shown = uRoom;
  if (uPeopleShown != uRoom) { float m = person(vUv); shown = mix(uRoom, uPeopleShown, smoothstep(.5 - .5 * uSoft - .001, .5 + .5 * uSoft + .001, m)); }
  gl_FragColor = vec4(mix(uGround, c, shown), 1.);
}`;

export class Feed implements Look {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly show: THREE.ShaderMaterial;
  constructor(private readonly passes: Passes, width: number, height: number) {
    this.target = passes.target(width, height);
    this.show = passes.material(fragment, { uCamera: { value: null }, uPeople: { value: null }, uReady: { value: 0 }, uInk: { value: Array.from({ length: 5 }, () => new THREE.Color()) }, uGround: { value: new THREE.Color() },
      ...Object.fromEntries(['uPeopleShown', 'uRoom', 'uBright', 'uContrast', 'uColour', 'uTint', 'uSoft'].map(name => [name, { value: 0 }])) });
  }
  get output(): THREE.Texture { return this.target.texture; }
  step(_seconds: number, _time: number, feed: TrackingFeed, { feed: s }: LiveSettings): void {
    const u = this.show.uniforms;
    u.uCamera.value = feed.camera; u.uPeople.value = feed.people; u.uReady.value = Number(feed.peopleReady);
    (u.uInk.value as THREE.Color[]).forEach((c, i) => c.set(s.palette[i])); (u.uGround.value as THREE.Color).set(s.palette[5]);
    u.uPeopleShown.value = s.people; u.uRoom.value = s.room; u.uBright.value = s.bright; u.uContrast.value = s.contrast; u.uColour.value = s.colour; u.uTint.value = s.tint; u.uSoft.value = s.soft;
    this.passes.draw(this.show, this.target);
  }
  resize(width: number, height: number): void { this.target.setSize(width, height); }
  clear(): void {}
  dispose(): void { this.target.dispose(); this.show.dispose(); }
}
