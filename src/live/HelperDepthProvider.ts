/** Depth from the native helper, by way of the main process (electron/depth.cjs). */
import DepthWorker from './depth-worker?worker&inline';
import { DEPTH_SIZE, middle, type DepthMap, type DepthProvider, type DepthStatus } from './DepthProvider';
import { MaskGate } from './MaskProvider';

/** Shared by every provider in this window, so none takes another's answer. */
let lastId = 0;
const FRESH_MS = 1000;

export class HelperDepthProvider implements DepthProvider {
  status: DepthStatus = { state: 'loading' };
  private readonly bridge = window.studio?.depth;
  private readonly worker: Worker | null = null;
  private readonly gate = new MaskGate(() => performance.now());
  private readonly stops: (() => void)[] = [];
  private asked = { id: -1, frameId: -1 };
  private map: DepthMap | null = null;
  private foundAt = -Infinity;
  private disposed = false;

  constructor() {
    const { bridge } = this;
    if (!bridge) { this.status = { state: 'failed' }; return; }
    const worker = this.worker = new DepthWorker();
    worker.onmessage = (event: MessageEvent<{ rgba: Uint8Array; id: number }>) => { if (!this.disposed && event.data.id === this.asked.id) bridge.send(event.data.id, event.data.rgba); };
    worker.onerror = () => { this.status = { state: 'failed' }; };
    this.stops.push(bridge.onFound((id, depth, ms) => {
      if (id !== this.asked.id || depth.byteLength !== DEPTH_SIZE[0] * DEPTH_SIZE[1] * 2) return;
      this.gate.received(); this.foundAt = performance.now();
      // Copied: the bytes may start at an odd place in what the bridge hands over.
      this.map = { data: new Uint16Array(depth.slice().buffer as ArrayBuffer), frameId: this.asked.frameId };
      this.status = { state: 'running', ms: this.status.state === 'running' ? this.status.ms * .9 + ms * .1 : ms };
    }), bridge.onLost(final => { this.gate.cancelled(); this.status = { state: final ? 'failed' : 'loading' }; }));
    bridge.warm();
  }

  get ready(): boolean { return this.map !== null && performance.now() - this.foundAt < FRESH_MS; }
  latest(): DepthMap | null { return this.map; }

  submit(frame: HTMLVideoElement | HTMLCanvasElement, frameId: number): void {
    if (this.disposed || !this.worker || this.status.state === 'failed') return;
    const video = frame instanceof HTMLVideoElement, width = video ? frame.videoWidth : frame.width, height = video ? frame.videoHeight : frame.height;
    if (!width || (video && frame.readyState < 2) || !this.gate.offer()) return;
    const id = this.asked.id = lastId = (lastId + 1) % 0xFFFFFFFF;
    this.asked.frameId = frameId;
    createImageBitmap(frame, ...middle(width, height), { resizeWidth: DEPTH_SIZE[0], resizeHeight: DEPTH_SIZE[1], resizeQuality: 'medium' }).then(bitmap => {
      if (this.disposed || id !== this.asked.id) { bitmap.close(); return; }
      this.worker!.postMessage({ bitmap, id }, [bitmap]);
    }, () => this.gate.cancelled());
  }

  dispose(): void { this.disposed = true; this.worker?.terminate(); for (const stop of this.stops) stop(); }
}
