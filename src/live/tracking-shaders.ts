/** Shaders for movement tracking. GLSL ES 1.00, run through Passes.material. */
import { BOX_EDGE } from './maths';

/** From a point in the picture to the same point in the camera's 16:9 view: mirrored when asked, and lined up with the wall in Reverse. */
export const viewGLSL = /* glsl */`
uniform float uMirror; uniform mat3 uWarp;
vec2 cameraUv(vec2 uv) { vec3 q = uWarp * vec3(mix(uv.x, 1. - uv.x, uMirror), uv.y, 1.); return q.xy / q.z; }`;

/** For finding who blocks the wall: the camera, small and averaged in light. */
export const wallSeenFragment = /* glsl */`
uniform sampler2D uImage; uniform vec2 uCrop, uCell;
void main() {
  vec3 sum = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) * .25 * uCell;
    sum += pow(texture2D(uImage, (uv - .5) * uCrop + .5).rgb, vec3(2.2));
  }
  gl_FragColor = vec4(pow(sum / 16., vec3(1. / 2.2)), 1.);
}`;
/** The picture on the wall as the camera frames it, averaged the same way. Alpha: how much of the cell is inside the picture. */
export const wallShownFragment = /* glsl */`
uniform sampler2D uImage; uniform mat3 uToPicture; uniform vec2 uCell;
void main() {
  vec3 sum = vec3(0.); float inside = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 q = uToPicture * vec3(vUv + (vec2(float(x), float(y)) - 1.5) * .25 * uCell, 1.);
    vec2 uv = q.xy / q.z;
    if (uv == clamp(uv, 0., 1.)) { sum += pow(texture2D(uImage, uv).rgb, vec3(2.2)); inside += 1.; }
  }
  gl_FragColor = vec4(pow(sum / max(inside, 1.), vec3(1. / 2.2)), inside / 16.);
}`;

/** The source fitted to 16:9 by cropping, mirrored when asked. */
export const cameraFragment = /* glsl */`
uniform sampler2D uImage; uniform vec2 uCrop;
${viewGLSL}
void main() {
  vec2 uv = cameraUv(vUv);
  gl_FragColor = vec4(texture2D(uImage, (uv - .5) * uCrop + .5).rgb, 1.);
}`;

/**
 * Brightness of the camera, averaged over 8 × 8 camera pixels, for the tracker to work on.
 * A small sharp patch cannot tell which way an edge is moving, only that it moved; a wider,
 * softer view sees corners and curves, and follows faster movement.
 */
export const lumaFragment = /* glsl */`
uniform sampler2D uImage;
const vec2 PX = vec2(1. / 1280., 1. / 720.);
void main() {
  float sum = 0.;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++)
    sum += dot(texture2D(uImage, vUv + (vec2(float(x), float(y)) - 1.5) * 2. * PX).rgb, vec3(.299, .587, .114));
  gl_FragColor = vec4(sum / 16., 0., 0., 1.);
}`;

/**
 * Movement between two camera frames, by local least squares on brightness
 * gradients (Lucas–Kanade) over a 5 × 5 window of the averaged brightness.
 * rg: movement in uv per camera frame. b: how much changed, 0..1. Everything
 * is multiplied by the soft interaction box, so outside the box is exactly zero.
 */
export const flowFragment = /* glsl */`
uniform sampler2D uNow, uBefore; uniform float uNoise, uSensitivity, uShare; uniform vec4 uBox;
const vec2 PX = vec2(1. / 160., 1. / 90.);
float now(vec2 p) { return texture2D(uNow, p).r; }
float before(vec2 p) { return texture2D(uBefore, p).r; }
float box(vec2 p) {
  return smoothstep(uBox.x, uBox.x + ${BOX_EDGE}, p.x) * (1. - smoothstep(uBox.y - ${BOX_EDGE}, uBox.y, p.x))
    * smoothstep(uBox.z, uBox.z + ${BOX_EDGE}, p.y) * (1. - smoothstep(uBox.w - ${BOX_EDGE}, uBox.w, p.y));
}
void main() {
  float a = 0., b = 0., c = 0., d = 0., e = 0., motion = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 p = vUv + vec2(float(x), float(y)) * PX;
    float gx = (now(p + vec2(PX.x, 0.)) - now(p - vec2(PX.x, 0.))) * .5;
    float gy = (now(p + vec2(0., PX.y)) - now(p - vec2(0., PX.y))) * .5;
    float gt = now(p) - before(p);
    gt = sign(gt) * max(0., abs(gt) - uNoise);
    a += gx * gx; b += gx * gy; c += gy * gy; d += gx * gt; e += gy * gt; motion += abs(gt);
  }
  float det = (a + .0005) * (c + .0005) - b * b;
  vec2 flow = vec2(-(c + .0005) * d + b * e, b * d - (a + .0005) * e) / max(det, 1e-7) * PX;
  flow = clamp(flow, vec2(-.04), vec2(.04));
  gl_FragColor = vec4(flow * uShare, clamp(motion * .4 * uSensitivity, 0., 1.), 1.) * box(vUv);
}`;

/**
 * Reverse: the camera sees the picture itself, so nothing may be measured from it. The tracker is given this instead, a soft
 * slope across each person's outline, and finds the same movement from the people alone.
 */
export const bodySlopeFragment = /* glsl */`
uniform sampler2D uBody;
void main() { gl_FragColor = vec4(clamp(.5 - texture2D(uBody, vUv).r * 4., 0., 1.), 0., 0., 1.); }`;

/** Reverse: what looks get as the camera. Light falling away from the people, nothing of the room. */
export const standInFragment = /* glsl */`
uniform sampler2D uBody;
void main() { gl_FragColor = vec4(vec3(.92 * exp(-max(texture2D(uBody, vUv).r, 0.) * 2.6)), 1.); }`;

export const smoothFragment = /* glsl */`
uniform sampler2D uOld, uNew;
void main() { gl_FragColor = mix(texture2D(uOld, vUv), texture2D(uNew, vUv), .6); }`;

/** Operator setup view: the camera, dimmed, with movement drawn over it and the box outlined. */
export const trackingViewFragment = /* glsl */`
uniform sampler2D uCamera, uFlow; uniform vec4 uBox;
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.); }
void main() {
  vec3 camera = texture2D(uCamera, vUv).rgb;
  vec3 flow = texture2D(uFlow, vUv).rgb;
  vec3 c = camera * .55 + hue(atan(flow.y, flow.x) / 6.2831853) * flow.b;
  vec2 inside = step(uBox.xz, vUv) * step(vUv, uBox.yw);
  float within = inside.x * inside.y;
  vec2 edge = min(abs(vUv - uBox.xz), abs(vUv - uBox.yw));
  float line = within * (1. - step(.003, min(edge.x * 16. / 9., edge.y)));
  c = mix(c * mix(.35, 1., within), vec3(.2, 1., .45), line);
  gl_FragColor = vec4(c, 1.);
}`;
