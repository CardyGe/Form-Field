/** Holds a screen's drawing to what the graphics card can take: ask `due` on every refresh, and say `sent` after each picture. */
import { Rhythm } from '../mix/pace';

/** How many frames the graphics card may have in hand: with fewer it waits for the page, with more they pile up. */
const IN_HAND = 3;

export class FrameGate {
  private readonly rhythm = new Rhythm();
  /** Frames the graphics card has been given and not finished. */
  private readonly hand: WebGLSync[] = [];
  constructor(private readonly gl: WebGL2RenderingContext) {}

  /** False leaves the picture as it is this time. */
  due(now: number): boolean {
    const { gl, hand } = this;
    // Anything but "not yet" is done: marks from before the graphics were reset are never answered.
    while (hand.length && (gl.isContextLost() || gl.getSyncParameter(hand[0], gl.SYNC_STATUS) !== gl.UNSIGNALED)) gl.deleteSync(hand.shift()!);
    return this.rhythm.due(now, hand.length < IN_HAND, !hand.length);
  }
  sent(): void {
    const sync = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.hand.push(sync);
    this.gl.flush();
  }
}
