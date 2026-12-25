/**
 * Where depth comes from: how near everything in the camera's picture is. The real one (HelperDepthProvider) asks the
 * native helper, which runs Depth Anything V2 Small on the Mac's Neural Engine. Like person finding, one picture is asked
 * about at a time and the rest are dropped, so depth is at most a picture or two behind.
 */
/** The size the model takes. The camera's 16:9 middle is squeezed 2% to fit it. */
export const DEPTH_SIZE = [364, 210] as const;

/** Half floats, row 0 at the top. Bigger is nearer; the scale means nothing by itself. */
export interface DepthMap { data: Uint16Array<ArrayBuffer>; frameId: number }
export type DepthStatus = { state: 'loading' } | { state: 'running'; ms: number } | { state: 'failed' };
export interface DepthProvider {
  /** Offers a frame. Ignored while the last one is still being worked on. */
  submit(frame: HTMLVideoElement | HTMLCanvasElement, frameId: number): void;
  latest(): DepthMap | null;
  readonly status: DepthStatus;
  /** An answer came in the last second. */
  readonly ready: boolean;
  dispose(): void;
}

/** The middle of a frame that Tracking shows, at 16:9: left, top, width, height in its own pixels. */
export function middle(width: number, height: number): [number, number, number, number] {
  const w = Math.min(width, height * 16 / 9), h = Math.min(height, width * 9 / 16);
  return [(width - w) / 2, (height - h) / 2, w, h];
}

/** Follows the nearest and furthest things there are, so depth reads 0 far to 1 near without the room breathing. */
export class DepthRange {
  low = 0;
  high = 1;
  private started = false;
  /** Someone coming nearer than anyone before is followed at once; when they leave, the scale takes this long to forget them. */
  static readonly FORGETS = 20;
  private static readonly FOLLOWS = .2;
  /** A bare wall has next to no depth: its noise is not stretched to fill the scale. */
  private static readonly LEAST = 1.2;

  update(data: Uint16Array<ArrayBuffer>, seconds: number): void {
    const values = new Float16Array(data.buffer, data.byteOffset, data.length), some: number[] = [];
    // One value in 17, which steps through every column.
    for (let i = 0; i < values.length; i += 17) if (Number.isFinite(values[i])) some.push(values[i]);
    if (!some.length) return;
    some.sort((a, b) => a - b);
    const low = some[Math.floor(some.length * .02)], high = Math.max(some[Math.floor(some.length * .985)], low + DepthRange.LEAST);
    if (!this.started) { this.low = low; this.high = high; this.started = true; return; }
    const ease = (from: number, to: number, wider: boolean) => from + (to - from) * (1 - Math.exp(-seconds / (wider ? DepthRange.FOLLOWS : DepthRange.FORGETS)));
    this.low = ease(this.low, low, low < this.low); this.high = ease(this.high, high, high > this.high);
  }
  reset(): void { this.started = false; }
}
