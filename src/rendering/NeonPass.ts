import * as THREE from 'three';
import { NEON_COARSE, NEON_FINE, neonEdgeFragment, neonFlowFragment, neonMixFragment, neonSoftFragment, neonWalkFragment } from './neon';
import { fit, made, map, num, program, vec } from './DepthPass';

type Draw = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) => void;

/** Runs Neon trails (see neon.ts) on any picture, premultiplied and linear. Keeps nothing between frames but its targets. */
export class NeonPass {
  private readonly soft = [made(), made()] as const;
  private readonly flow = made();
  private readonly edges = made();
  private readonly trails = [made(), made()] as const;
  private readonly output = made();
  private readonly soften = program(neonSoftFragment, { uSource: map(), uStep: vec(), uFirst: num() });
  private readonly current = program(neonFlowFragment, { uAspect: num(1), uKind: num(), uCurl: num(), uScale: num(), uTurn: num(), uSeed: num(), uAngle: vec() });
  private readonly edge = program(neonEdgeFragment, { uSource: map(), uSoft: map(), uStep: vec(), uFrom: num(), uAcross: num(1), uColour: num(), uCount: num(1), uAspect: num(1), uTurn: num(), uSeed: num(), uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) } });
  private readonly walk = program(neonWalkFragment, { uSource: map(), uFlow: map(), uAspect: num(1), uStep: num(), uHair: num(), uTurn: num(), uPulses: num(), uFirst: num(), uSeed: num(), uLines: num(1080), uCount: num(NEON_FINE) });
  private readonly mix = program(neonMixFragment, { uSource: map(), uEdges: map(), uTrails: map(), uAmount: num(), uPicture: num(), uLine: num(), uTrail: num() });
  /** For compiling before the first frame. */
  readonly programs = [this.soften, this.current, this.edge, this.walk, this.mix];

  render(source: THREE.Texture, p: Record<string, number>, palette: string[], phase: number, width: number, height: number, draw: Draw): THREE.Texture {
    const amount = Math.min(1, p.neonAmount ?? 0);
    if (amount <= 0) return source;
    // The lines and hairs are drawn at 1080 lines at most: they are soft, and a 4K wall would pay four times over.
    const aspect = width / height, lines = Math.min(height, 1080), wide = Math.round(lines * aspect), seed = Math.floor((p.seed ?? 0) % 1000);
    const [a, b] = this.soft, half = Math.round(lines / 2), sigma = (.6 + 7 * (1 - (p.neonDetail ?? .3)) ** 2) / 1080;
    fit(a, Math.round(half * aspect), half); fit(b, Math.round(half * aspect), half);
    const s = this.soften.uniforms, f = this.current.uniforms, e = this.edge.uniforms, w = this.walk.uniforms, u = this.mix.uniforms;
    s.uSource.value = source; s.uFirst.value = 1; s.uStep.value.set(sigma / aspect, 0); draw(this.soften, a);
    s.uSource.value = a.texture; s.uFirst.value = 0; s.uStep.value.set(0, sigma); draw(this.soften, b);
    const angle = (p.neonAngle ?? 90) * Math.PI / 180, turn = Math.round(p.neonCycles ?? 1) * phase;
    f.uAspect.value = aspect; f.uKind.value = Math.round(p.neonFlow ?? 0); f.uCurl.value = p.neonCurl ?? .6; f.uScale.value = p.neonScale ?? 2.5; f.uTurn.value = turn; f.uSeed.value = seed;
    f.uAngle.value.set(Math.cos(angle), Math.sin(angle));
    draw(this.current, fit(this.flow, Math.round(180 * aspect), 180));
    const reach = (p.neonWidth ?? 2.5) * .6 / 1080, colours = e.uPalette.value as THREE.Color[];
    e.uSource.value = source; e.uSoft.value = b.texture; e.uStep.value.set(reach / aspect, reach); e.uFrom.value = (1 - (p.neonDetail ?? .3)) ** 2 * .1 + .012; e.uAcross.value = Math.max(1, sigma * .8 / reach);
    e.uColour.value = Math.round(p.neonColour ?? 0); e.uCount.value = Math.max(1, Math.min(colours.length, palette.length)); e.uAspect.value = aspect; e.uTurn.value = phase; e.uSeed.value = seed;
    palette.slice(0, colours.length).forEach((c, i) => colours[i].set(c));
    draw(this.edge, fit(this.edges, wide, lines));
    const length = p.neonLength ?? .35, step = length * .4 / (NEON_FINE * NEON_COARSE), trail = p.neonTrail ?? .8;
    u.uTrails.value = this.edges.texture;
    if (length > 0 && trail > 0) {
      const [fine, whole] = this.trails;
      w.uFlow.value = this.flow.texture; w.uAspect.value = aspect; w.uHair.value = p.neonHair ?? .8; w.uTurn.value = phase; w.uPulses.value = Math.round(p.neonPulses ?? 3); w.uSeed.value = seed;
      w.uSource.value = this.edges.texture; w.uFirst.value = 1; w.uStep.value = step; w.uCount.value = NEON_FINE; draw(this.walk, fit(fine, wide, lines));
      w.uSource.value = fine.texture; w.uFirst.value = 0; w.uStep.value = step * NEON_FINE; w.uCount.value = NEON_COARSE; draw(this.walk, fit(whole, wide, lines));
      u.uTrails.value = whole.texture;
    }
    u.uSource.value = source; u.uEdges.value = this.edges.texture; u.uAmount.value = amount; u.uPicture.value = p.neonPicture ?? .05; u.uLine.value = p.neonLine ?? 1; u.uTrail.value = length > 0 ? trail : 0;
    draw(this.mix, fit(this.output, width, height));
    s.uSource.value = e.uSource.value = e.uSoft.value = w.uSource.value = w.uFlow.value = u.uSource.value = u.uEdges.value = u.uTrails.value = null;
    return this.output.texture;
  }

  /** Frees the targets and keeps the programs. */
  release(): void { for (const rt of [...this.soft, this.flow, this.edges, ...this.trails, this.output]) rt.setSize(1, 1); }
  dispose(): void { for (const item of [...this.soft, this.flow, this.edges, ...this.trails, this.output, ...this.programs]) item.dispose(); }
}
