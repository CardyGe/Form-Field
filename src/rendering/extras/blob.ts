import type * as THREE from 'three';
import { ExtraPass, Soften, type Shot } from './base';

/** Liquid glass: pieces of clear glass that melt into each other, thick in the middle and turned under at the edge, where they bend the picture most. */
export class BlobPass extends ExtraPass {
  private readonly soften = new Soften(f => this.program(f));
  private readonly glass = this.program(/* glsl */`
uniform sampler2D uSource, uSoft; uniform float uAspect, uAmount, uForm, uMany, uSize, uMerge, uBend, uBevel, uZoom, uFrost, uSplit, uShine, uPicture, uDrift, uPhase, uPixel;
// The nearest edge, below 0 inside, and the middle of the pieces near here, each counted by how near it is.
float field(vec2 p, out vec2 mid) {
  float d = 9., sum = 1e-5; mid = vec2(0.); float melt = .002 + uMerge * uSize * .55;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= uMany) break; float k = float(i); vec2 h = hash2(vec2(k, 7.)), g = hash2(vec2(k, 31.));
    // Spread over the frame by the golden angle, so no two begin on top of each other.
    float a = k * 2.39996 + 1.1, ring = sqrt((k + .35) / uMany); vec2 c = vec2(cos(a) * uAspect, sin(a)) * ring * .44;
    c += uDrift * vec2(uAspect * .2 * sin(uPhase * (h.x > .5 ? 1. : -1.) + g.x * TAU), .24 * cos(uPhase * (h.y > .6 ? 2. : 1.) + g.y * TAU));
    float r = uSize * (.55 + .45 * g.x) * .5; vec2 q = p - c; float e;
    if (uForm < .5) e = length(q) - r;
    else if (uForm < 1.5) { q *= spin(.5 + uDrift * .5 * sin(uPhase + g.y * TAU)); q.x -= clamp(q.x, -r * 1.5, r * 1.5); e = length(q) - r * .55; }
    else if (uForm < 2.5) e = abs(length(q) - r) - r * .3;
    else if (uForm < 3.5) { q *= spin(h.x * TAU + uDrift * .6 * sin(uPhase + g.x * TAU)); vec2 b = abs(q) - r * .55; e = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - r * .35; }
    else { float x = (k + .5) / uMany - .5; q.x = p.x - x * uAspect - uDrift * uAspect * .3 / uMany * sin(uPhase + k * 1.3); e = abs(q.x) - r * .42; q.y = 0.; c = vec2(p.x - q.x, p.y); }
    float w = exp(-max(e, -.02) * 26.); mid += c * w; sum += w;
    float s = max(melt - abs(d - e), 0.) / melt; d = min(d, e) - s * s * melt * .25;
  }
  mid /= sum; return d;
}
void main() {
  vec2 shape = vec2(uAspect, 1.), p = (vUv - .5) * shape, mid, other; float d = field(p, mid), e = .0015;
  vec4 plain = texture2D(uSource, vUv); plain.rgb *= mix(1., uPicture, uAmount);
  // A soft shadow falls beside the glass.
  plain.rgb *= 1. - .4 * uAmount * exp(-max(field(p + vec2(.012, .018), other), 0.) * 34.) * smoothstep(0., .01, d);
  float inside = smoothstep(uPixel, -uPixel, d); if (inside <= 0.) { gl_FragColor = plain; return; }
  vec2 n = vec2(field(p + vec2(e, 0.), other) - d, field(p + vec2(0., e), other) - d); n /= max(length(n), 1e-5);
  float wide = uSize * .5 * uBevel * .8, t = clamp(-d / wide, 0., 1.), rise = sqrt(max(1. - (1. - t) * (1. - t), 1e-4)), steep = min((1. - t) / rise, 4.);
  vec2 seen = mix(p, mid + (p - mid) * exp(-uZoom), smoothstep(0., .8, t)), bend = -n * steep * steep * uBend * wide * .55;
  vec3 sum = vec3(0.), weight = vec3(0.), solid = vec3(0.); float grain = (hash(gl_FragCoord.xy) - .5);
  for (int i = 0; i < 9; i++) {
    float s = (float(i) + .5 + grain * .8) / 9., side = s - .5; vec3 w = max(1. - abs(s - vec3(.15, .5, .85)) * 2.6, 0.) + .003;
    vec2 q = fold((seen + bend * (1. + side * uSplit * 1.3)) / shape + .5); vec4 c = mix(texture2D(uSource, q), texture2D(uSoft, q), uFrost);
    sum += c.rgb * w; solid += c.a * w; weight += w;
  }
  solid /= weight; vec4 c = vec4(sum / weight, max(solid.r, max(solid.g, solid.b))); c.rgb = c.rgb * (1. + uFrost * .15) + uFrost * .025;
  // Light from above left, and its reflection off the far edge.
  float edge = pow(1. - t, 3.), way = dot(n, normalize(vec2(-.55, .83))); vec3 around = texture2D(uSoft, fold((p + n * .16) / shape + .5)).rgb;
  float lip = smoothstep(uPixel * 4., 0., -d) , shine = (pow(max(way, 0.), 3.) + .55 * pow(max(-way, 0.), 5.)) * (edge * edge * .5 + lip * 1.1) + .16 * lip;
  c.rgb = c.rgb * (1. - .25 * edge * (1. - max(way, 0.))) + (around * edge * .8 + (around * 1.2 + .6) * shine) * uShine; c.a = max(c.a, clamp(shine * uShine, 0., 1.));
  gl_FragColor = mix(plain, c, inside);
}`);

  render(shot: Shot): THREE.Texture {
    const { p, width, height, phase } = shot, aspect = width / height, amount = Math.min(1, p.blobAmount);
    const soft = this.soften.draw('soft', .004 + .035 * (p.blobFrost ?? 0), 360, shot.source, aspect, this.into, this.with(shot));
    return this.run(shot, this.glass, { uSource: shot.source, uSoft: soft, uAspect: aspect, uAmount: amount, uForm: Math.round(p.blobForm ?? 0), uMany: Math.round(p.blobCount ?? 7), uSize: (p.blobSize ?? .42) * Math.sqrt(amount), uMerge: p.blobMerge ?? 0, uBend: (p.blobBend ?? .6) * amount, uBevel: p.blobBevel ?? .5,
      uZoom: (p.blobZoom ?? 0) * .8 * amount, uFrost: p.blobFrost ?? 0, uSplit: p.blobSplit ?? 0, uShine: (p.blobShine ?? 0) * amount, uPicture: p.blobPicture ?? 1, uDrift: p.blobDrift ?? 0, uPhase: Math.round(p.blobTurns ?? 1) * phase, uPixel: .7 / height }, this.target('glass', width, height));
  }
}
