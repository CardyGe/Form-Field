/**
 * Where Live gets its frames: a webcam, or a video file standing in for one.
 * Video only; audio is never requested. Nothing is recorded.
 */
import type { FrameSource } from './look';

export type SourceState =
  | { status: 'idle' } | { status: 'starting' }
  | { status: 'running'; label: string; width: number; height: number }
  | { status: 'refused' } | { status: 'none' } | { status: 'lost' }
  | { status: 'error'; message: string };

export const CAMERA_FAILED = 'The camera could not start. Close other apps that use it, or reconnect it.';

export function stateFromError(name: string): SourceState {
  if (name === 'NotAllowedError' || name === 'SecurityError') return { status: 'refused' };
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return { status: 'none' };
  return { status: 'error', message: CAMERA_FAILED };
}

export async function listCameras(): Promise<{ deviceId: string; label: string }[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  // Without camera access every id is empty: nothing to choose from yet.
  return devices.filter(d => d.kind === 'videoinput' && d.deviceId).map((d, index) => ({ deviceId: d.deviceId, label: d.label || `Camera ${index + 1}` }));
}

export class LiveSource implements FrameSource {
  element: HTMLVideoElement | null = null;
  frameId = 0;
  onState: (state: SourceState) => void = () => {};
  private stream: MediaStream | null = null;
  private url: string | null = null;
  /** Rises on every open or close, so a slow open that was overtaken is dropped. */
  private generation = 0;
  /** The camera to open again once it is connected; null while one plays and after a close. `lost`: only that camera will do. */
  private awaited: { deviceId: string | null; lost: boolean } | null = null;

  async openCamera(deviceId: string | null): Promise<void> {
    this.close();
    const generation = this.generation;
    this.onState({ status: 'starting' });
    const video = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } };
    let stream: MediaStream;
    try {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { ...video, deviceId: { exact: deviceId } } : video }); }
      catch (error) {
        // A saved camera that is no longer connected: fall back to whichever camera there is.
        if (!deviceId || (error as DOMException).name !== 'OverconstrainedError') throw error;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
      }
    } catch (error) {
      if (generation !== this.generation) return;
      const state = stateFromError((error as DOMException)?.name ?? String(error));
      if (state.status !== 'refused') this.await(deviceId, false);
      this.onState(state);
      return;
    }
    if (generation !== this.generation) { for (const track of stream.getTracks()) track.stop(); return; }
    this.stream = stream;
    const track = stream.getVideoTracks()[0];
    track.addEventListener('ended', () => { if (this.stream === stream) { const id = track.getSettings().deviceId ?? deviceId; this.release(); this.await(id, true); this.onState({ status: 'lost' }); } });
    await this.play(el => { el.srcObject = stream; }, track.label || 'Camera', generation);
  }

  async openFile(file: File): Promise<void> {
    this.close();
    const generation = this.generation, url = URL.createObjectURL(file);
    this.url = url;
    this.onState({ status: 'starting' });
    await this.play(el => { el.src = url; el.loop = true; }, file.name, generation);
  }

  close(): void {
    this.release();
    this.onState({ status: 'idle' });
  }

  private await(deviceId: string | null, lost: boolean): void {
    this.awaited = { deviceId, lost };
    navigator.mediaDevices.addEventListener('devicechange', this.devicesChanged);
  }

  private readonly devicesChanged = async (): Promise<void> => {
    const awaited = this.awaited, cameras = await listCameras().catch(() => []);
    // Another camera never takes the place of a lost one by itself: it may be facing the operator.
    if (awaited && awaited === this.awaited && cameras.some(c => !awaited.lost || c.deviceId === awaited.deviceId)) await this.openCamera(awaited.deviceId);
  };

  private release(): void {
    this.generation++;
    if (this.awaited) { this.awaited = null; navigator.mediaDevices.removeEventListener('devicechange', this.devicesChanged); }
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    if (this.element) { this.element.pause(); this.element.srcObject = null; this.element.removeAttribute('src'); this.element.load(); }
    this.element = null;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }

  private async play(attach: (element: HTMLVideoElement) => void, label: string, generation: number): Promise<void> {
    const element = document.createElement('video');
    element.muted = true; element.playsInline = true;
    attach(element);
    try { await element.play(); }
    catch (error) {
      if (generation === this.generation) { const message = this.stream ? CAMERA_FAILED : (error as Error)?.message || 'This video could not be played.'; this.release(); this.onState({ status: 'error', message }); }
      return;
    }
    if (generation !== this.generation) return;
    this.element = element;
    const tick = () => { if (this.element !== element) return; this.frameId++; element.requestVideoFrameCallback(tick); };
    element.requestVideoFrameCallback(tick);
    this.onState({ status: 'running', label, width: element.videoWidth, height: element.videoHeight });
  }
}
