/**
 * The seam between tracking and looks.
 *
 * Tracking publishes plain textures through TrackingFeed. A look reads only
 * from the feed, never from Tracking itself, so new inputs (a person mask) and
 * new readers (other looks, later the studio's own effects) can be added
 * without touching either side.
 */
import type * as THREE from 'three';
import type { LiveSettings } from './settings';
import type { PeopleStatus } from './MaskProvider';
import type { MorphogenPlay } from '../morphogen/play';
import type { MidimixStatus } from '../morphogen/midimix-mode';

export interface TrackingFeed {
  /** The camera image after mirroring, up to 1280 × 720. Stored as it arrives (sRGB values). In Reverse, light falling away from people instead: the camera sees the picture itself. */
  readonly camera: THREE.Texture;
  /** The camera picture the newest people were found in, a moment older than `camera`: cut somebody out of this one and the edge fits. */
  readonly found: THREE.Texture;
  /** 320 × 180. rg: movement in uv per camera frame. b: strength 0..1. The interaction box is already applied. */
  readonly flow: THREE.Texture;
  /** True on display frames where a new camera frame was analysed. */
  readonly fresh: boolean;
  /** True on display frames where `camera` received a new image, including ones too far apart to compare for movement. */
  readonly newImage: boolean;
  /** True while `camera` holds a real picture from the current source, even if that source has stopped sending. */
  readonly hasImage: boolean;
  /** People, lined up with `camera`: likelihood 0..1 with the filters applied. Zero while not ready or not wanted. */
  readonly people: THREE.Texture;
  /** Two timers per point in seconds. r: since any movement nearby (sway counts). g: since deliberate movement. */
  readonly still: THREE.Texture;
  /** The space around people (see BodyField): r distance to the nearest outline in picture heights, negative inside; gb outward; a anybody there. */
  readonly body: THREE.Texture;
  /** How near things are, lined up with `camera`; read it with depthGLSL (Depth.ts). Only for looks that ask for it (usesDepth). Without real depth, people stand rounded in front of a plain room. */
  readonly depth: THREE.Texture;
  /** 0 to 1: how much of `depth` is real. */
  readonly depthPresence: number;
  /** Reverse: people stand in front of the picture, so it grows out of them and never lands on them. `camera` is then a stand-in. */
  readonly reverse: boolean;
  /** True on display frames where people were found anew. */
  readonly newPeople: boolean;
  /** A mask arrived for this source within the last two seconds. */
  readonly peopleReady: boolean;
  readonly peopleStatus: PeopleStatus;
}

export interface Look {
  step(seconds: number, time: number, feed: TrackingFeed, settings: LiveSettings): void;
  /** Linear colour at artwork size. */
  readonly output: THREE.Texture;
  /** False while a look is still forming its first picture. Looks without this are ready at once. */
  readonly ready?: boolean;
  /** This frame's sound, tempo and MIDI, for a look that is played directly. */
  setSignals?(signals: Record<string, number>, operator: LiveSettings): void;
  /** Hands the look the performance that should survive it being rebuilt. */
  adoptPlay?(play: MorphogenPlay): void;
  /** What the operator should see about how the look is being played. */
  readonly midimix?: MidimixStatus;
  resize(width: number, height: number): void;
  clear(): void;
  dispose(): void;
}

/** Where frames come from. frameId rises with every new frame. */
export interface FrameSource {
  readonly element: HTMLVideoElement | HTMLCanvasElement | null;
  readonly frameId: number;
}
