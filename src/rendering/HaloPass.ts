import * as THREE from 'three';
import { BloomPyramid, bloomWeights, lightTarget, setWrap } from './bloom';
import { fullscreenVertex } from './shaders';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;

/** Light spilling off a lit screen (LED wall, Characters, CRT): the picture's own soft copies laid back over it. */
export class HaloPass {
  private readonly pyramid = new BloomPyramid();
  private readonly output = lightTarget();
  private readonly add = new THREE.ShaderMaterial({
    vertexShader: fullscreenVertex,
    fragmentShader: /* glsl */`
      precision highp float; varying vec2 vUv; uniform sampler2D uSource, uL0, uL1, uL2, uL3, uL4; uniform float uWeights[5];
      void main() {
        vec4 c = texture2D(uSource, vUv);
        vec3 light = texture2D(uL0, vUv).rgb * uWeights[0] + texture2D(uL1, vUv).rgb * uWeights[1] + texture2D(uL2, vUv).rgb * uWeights[2]
          + texture2D(uL3, vUv).rgb * uWeights[3] + texture2D(uL4, vUv).rgb * uWeights[4];
        // Light needs no surface to land on, so over a gap it shows as itself.
        gl_FragColor = vec4(c.rgb + light, max(c.a, clamp(max(light.r, max(light.g, light.b)), 0., 1.)));
      }`,
    uniforms: { uSource: { value: null }, uL0: { value: null }, uL1: { value: null }, uL2: { value: null }, uL3: { value: null }, uL4: { value: null }, uWeights: { value: [0, 0, 0, 0, 0] } },
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  /** For compiling before the first frame. */
  readonly programs = [this.pyramid.blur, this.add];

  render(source: THREE.Texture, amount: number, size: number, width: number, height: number, draw: Draw, wrap: boolean): THREE.Texture {
    if (amount <= 0) return source;
    const u = this.add.uniforms, levels = this.pyramid.render(source, width, height, draw, wrap);
    if (this.output.width !== width || this.output.height !== height) this.output.setSize(width, height);
    setWrap(this.output, wrap);
    u.uSource.value = source; u.uWeights.value = bloomWeights(amount, size);
    levels.forEach((level, i) => { u[`uL${i}`].value = level; });
    draw(this.add, this.output);
    return this.output.texture;
  }

  /** Frees the pictures and keeps the programs: they are built once, ahead of need. */
  release(): void { this.pyramid.release(); this.output.dispose(); }
  dispose(): void { this.pyramid.dispose(); this.output.dispose(); this.add.dispose(); }
}
