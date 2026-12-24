/**
 * Who is in front of the wall, in Reverse. The model that finds people elsewhere cannot do this: it takes the projected
 * picture for people. But Live knows what it just projected and has seen the wall both dark and white, so it knows how the
 * bare wall must look now. Whatever does not look like that is in the way of the light.
 */
import { READY_MS, type Mask, type MaskProvider, type PeopleStatus } from './MaskProvider';

/** Working size, in the camera's view. Pixels are RGBA bytes, row 0 at the bottom, as the GPU gives them. */
export const SHADOW_SIZE = [192, 108] as const;
const [W, H] = SHADOW_SIZE, N = W * H;
/** The wall with nothing projected and with white projected, as linear RGB, how long the camera takes to see a change, and the Master level it was learnt at. */
export interface WallLevels { dark: Float32Array; white: Float32Array; delayMs: number; master: number }

const LINEAR = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
const ROOT = Float32Array.from({ length: 4097 }, (_, v) => Math.sqrt(v / 4096));
const root = (v: number) => ROOT[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096 + .5) | 0];
/** RGBA bytes to linear RGB. */
export function linear(pixels: Uint8Array): Float32Array {
  const out = new Float32Array(pixels.length / 4 * 3);
  for (let i = 0, j = 0; i < pixels.length; i += 4) { out[j++] = LINEAR[pixels[i]]; out[j++] = LINEAR[pixels[i + 1]]; out[j++] = LINEAR[pixels[i + 2]]; }
  return out;
}
/** Shown this much earlier or later than the measured delay still counts as what the camera sees now. */
const SLACK_MS = 55;
/** A wall-like patch inside a person smaller than this share of the view is still the person. */
const POCKET = .025;
/** With this much of the picture blocked for this many frames, the light in the room has changed. */
const CHANGED = .7, CHANGED_FRAMES = 40;
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Shown { at: number; low: Float32Array; high: Float32Array; inside: Uint8Array }

export class WallShadow implements MaskProvider {
  status: PeopleStatus = { state: 'running', ms: 0 };
  private readonly shown: Shown[] = [];
  private mask: Mask | null = null;
  private lastAt = -Infinity;
  /** The room's light and the projector's, against when the wall was learnt: cameras change their exposure. */
  private room = 1;
  private projector = 1;
  private readonly held = new Float32Array(N);
  private blocked = 0;
  private frames = 0;
  constructor(private readonly levels: WallLevels, private readonly now: () => number = () => performance.now()) {}

  get ready(): boolean { return this.now() - this.lastAt <= READY_MS; }
  submit(): void {}
  latest(): Mask | null { return this.mask; }
  dispose(): void { this.shown.length = 0; }

  /** What the projector showed at a moment, as the camera would frame it, under a Master level (which is in linear light). Alpha: inside the picture. */
  show(pixels: Uint8Array, at: number, master: number): void {
    const dimmed = master / this.levels.master, values = linear(pixels).map(v => v * dimmed), low = values.slice(), high = values.slice(), inside = new Uint8Array(N);
    for (let i = 0; i < N; i++) inside[i] = pixels[i * 4 + 3] > 250 ? 1 : 0;
    // The camera and the picture never line up to the pixel.
    for (const o of [-3, 3, -3 * W, 3 * W]) for (let i = 3 * W; i < N * 3 - 3 * W; i++) { const v = values[i + o]; if (v < low[i]) low[i] = v; if (v > high[i]) high[i] = v; }
    this.shown.push({ at, low, high, inside });
    while (this.shown.length > 2 && at - this.shown[0].at > this.levels.delayMs + 400) this.shown.shift();
  }

  /** A camera frame. */
  see(pixels: Uint8Array, frameId: number, at: number): void {
    const started = this.now(), target = at - this.levels.delayMs;
    // The camera is still seeing something from before this began.
    if (!this.shown.length || this.shown[0].at > target + SLACK_MS) return;
    const nearest = this.shown.reduce((a, b) => Math.abs(b.at - target) < Math.abs(a.at - target) ? b : a);
    const band = this.shown.filter(s => s === nearest || Math.abs(s.at - target) <= SLACK_MS), low = band[0].low.slice(), high = band[0].high.slice(), { inside } = nearest;
    for (const s of band.slice(1)) for (let i = 0; i < low.length; i++) { if (s.low[i] < low[i]) low[i] = s.low[i]; if (s.high[i] > high[i]) high[i] = s.high[i]; }
    const camera = linear(pixels);
    // The camera has just settled again after the white wall, so the first frame starts from what it sees now.
    this.fit(camera, low, high, inside, this.frames === 0);
    let result = this.compare(camera, low, high, inside);
    if (result.share > CHANGED) {
      if (++this.blocked > CHANGED_FRAMES) {
        const kept = [this.room, this.projector]; this.blocked = 0;
        this.fit(camera, low, high, inside, true); this.held.fill(0);
        const again = this.compare(camera, low, high, inside);
        if (again.share < result.share / 2) result = again; else [this.room, this.projector] = kept;
      }
    } else this.blocked = 0;
    const data = fillPockets(soften(result.blocks));
    this.held.set(data); this.frames++;
    const bytes = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) bytes[(H - 1 - y) * W + x] = data[y * W + x] * 255;
    this.mask = { data: bytes, width: W, height: H, frameId };
    this.lastAt = this.now(); this.status = { state: 'running', ms: this.lastAt - started };
  }

  /** How bright the room and the projector are now, from the wall nobody is in front of. */
  private fit(camera: Float32Array, low: Float32Array, high: Float32Array, inside: Uint8Array, everywhere: boolean): void {
    const { dark, white } = this.levels, rooms: number[] = [], beams: number[] = [];
    for (let i = 11; i < N; i += 23) {
      if (!inside[i] || (!everywhere && this.held[i] > .5)) continue;
      let c = 0, d = 0, s = 0;
      for (let k = i * 3; k < i * 3 + 3; k++) { c += camera[k]; d += dark[k]; s += Math.max(0, white[k] - dark[k]) * (low[k] + high[k]) / 2; }
      if (s < d * .2) { if (d > .003) rooms.push(c / (d + s)); } else if (s > d * 2 && s > .02) beams.push((c - d * this.room) / s);
    }
    const ease = everywhere ? 1 : .15;
    if (rooms.length > 15) this.room += (between(middle(rooms), .2, 6) - this.room) * ease;
    if (beams.length > 15) this.projector += (between(middle(beams), .3, 3) - this.projector) * ease;
  }

  private compare(camera: Float32Array, low: Float32Array, high: Float32Array, inside: Uint8Array): { blocks: Float32Array; share: number } {
    const { dark, white } = this.levels, blocks = new Float32Array(N), closing = this.frames % 6 === 0; let blocked = 0, all = 0;
    for (let i = 0; i < N; i++) {
      if (!inside[i]) continue;
      let out = 0, unlit = true; const j = i * 3, most = Math.max(high[j], high[j + 1], high[j + 2]);
      for (let k = j; k < j + 3; k++) {
        const room = dark[k] * this.room, beam = Math.max(0, white[k] - dark[k]) * this.projector;
        // The projector's colours leak into each other in the camera, so brighter than expected says less than darker.
        const a = root(room + beam * low[k]), b = root(room + beam * (high[k] + .3 * most)), c = root(camera[k]);
        out = Math.max(out, (a - c) / (.022 + .12 * a), (c - b) / (.05 + .2 * b));
        if (a > .055 || c > .08) unlit = false;
      }
      let value = between((out - .8) / .7, 0, 1);
      if (unlit && value < 1) {
        // Too dark to tell somebody from the wall, as in the middle of their own shadow. It closes in slowly from its edge
        // until the light touches them again.
        const x = i % W, h = this.held; let keep = h[i];
        if (closing) keep = Math.min(keep, x > 0 ? h[i - 1] : keep, x < W - 1 ? h[i + 1] : keep, i >= W ? h[i - W] : keep, i < N - W ? h[i + W] : keep);
        value = Math.max(value, keep);
      }
      blocks[i] = value; all++; if (value > .5) blocked++;
    }
    return { blocks, share: blocked / Math.max(1, all) };
  }
}

/** Averages over 5 × 5, so single noisy points are nobody. */
function soften(values: Float32Array): Float32Array {
  const across = new Float32Array(N), out = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let o = -2; o <= 2; o++) t += values[y * W + between(x + o, 0, W - 1)]; across[y * W + x] = t / 5; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let o = -2; o <= 2; o++) t += across[between(y + o, 0, H - 1) * W + x]; out[y * W + x] = t / 5; }
  return out;
}

/** Clothes the same brightness as the wall leave gaps inside a person: small ones that do not reach the open wall are filled. */
function fillPockets(values: Float32Array): Float32Array {
  const seen = new Uint8Array(N);
  for (let start = 0; start < N; start++) {
    if (seen[start] || values[start] > .5) continue;
    const patch = [start]; let open = false; seen[start] = 1;
    for (let n = 0; n < patch.length; n++) {
      const i = patch[n], x = i % W;
      if (x === 0 || x === W - 1 || i < W || i >= N - W) open = true;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !seen[j] && values[j] <= .5) { seen[j] = 1; patch.push(j); }
    }
    if (!open && patch.length < N * POCKET) for (const i of patch) values[i] = 1;
  }
  return values;
}
