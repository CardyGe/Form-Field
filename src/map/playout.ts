/**
 * The pure rules of playing instruments on the wall: how big each source is drawn, how its clock moves,
 * when the frame-rate governor steps, and how a change fades. The compositor (compositor.ts) applies them.
 */
import { ORBIT_PARAMETERS } from '../core/orbital';
import { playbackPhase } from '../core/playback';
import { ringLoopSeconds } from '../core/rings';
import { frameCount } from '../core/timeline';
import type { Project } from '../shared/types';
import { visibleParameterDefinitions } from '../core/project';
import { FINISH_EFFECTS, finishAmount } from '../ui/finish-rack';
import { moves } from '../react/links';
import { reactable } from './targets';
import { STAGE_SIZE, type Point } from './show';
import type { BlendKind } from '../perform/types';

const TAU = Math.PI * 2;
/** Smallest side a source is drawn at, so a thin shape still gets a picture. */
const MIN_SOURCE_SIDE = 64;
/** A frame that took longer than this (a hidden window, a stall) moves the clock only this far. */
const MAX_STEP_SECONDS = 0.1;

/** Sizes go up in steps, so a shape being dragged does not resize its instrument (and reset its history) on every move. */
const SIZE_STEP = 16;

/** The pixel size to draw a source at for one shape: its bounding box on the stage, times the governor's scale. */
export function sourceSize(points: Point[], scale: number): { width: number; height: number } {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const side = (span: number, stage: number) => Math.min(stage, Math.max(MIN_SOURCE_SIDE, Math.ceil(span * stage * scale / SIZE_STEP) * SIZE_STEP));
  return { width: side(Math.max(...xs) - Math.min(...xs), STAGE_SIZE.width), height: side(Math.max(...ys) - Math.min(...ys), STAGE_SIZE.height) };
}

/** How long one loop of a composition lasts, in seconds, as Studio plays it. */
export const loopSeconds = (project: Project) => frameCount(project) * project.fps.den / project.fps.num;

/**
 * Real seconds per loop of a Map/Perform source, for Rings' Safety cap. Loop layers follow the tempo sync (beats / pace at
 * the clock's bpm) when there is one; Endless always runs on speed; a source with both takes the faster, so neither breaks the cap.
 */
export function realLoopSeconds(base: number, speed: number, sync?: { beats: number; pace: number; bpm?: number }, playback = { loop: true, endless: false }): number {
  const free = ringLoopSeconds(base, speed), bpm = sync?.bpm;
  if (!sync || !playback.loop || !(sync.pace > 0) || bpm === undefined || !(bpm > 0 && Number.isFinite(bpm))) return free;
  const tempo = ringLoopSeconds(base, 1, { beats: sync.beats / sync.pace, bpm });
  return playback.endless ? Math.min(free, tempo) : tempo;
}

/** A Map/Perform source's real loop: its visible rings layers' playback, and the first tempo heard in `bpms` (live, carried, show). */
export function sourceLoopSeconds(project: Project, speed: number, tempoSync: number | null | undefined, pace: number, bpms: (number | undefined)[]): number {
  const rings = project.layers.filter(l => l.visible && l.kind === 'rings');
  return realLoopSeconds(loopSeconds(project), speed, tempoSync ? { beats: tempoSync, pace, bpm: bpms.find(b => b !== undefined) } : undefined,
    { loop: rings.some(l => l.params.ringPlayback !== 1), endless: rings.some(l => l.params.ringPlayback === 1) });
}

/** Real seconds for a source's phase to go round once, whatever its layers: Strata's Safety cap counts lines against this. */
export function phaseLoopSeconds(project: Project, speed: number, tempoSync: number | null | undefined, pace: number, bpms: (number | undefined)[]): number {
  return realLoopSeconds(loopSeconds(project), speed, tempoSync ? { beats: tempoSync, pace, bpm: bpms.find(b => b !== undefined) } : undefined);
}

/** The composition's phase after `seconds` at `speed`. Uses Studio's own rule, so evolving compositions stop at their end. */
export function advancePhase(phase: number, seconds: number, project: Project, speed: number): number {
  const step = Math.min(Math.max(seconds, 0), MAX_STEP_SECONDS);
  if (step === 0) return phase;
  return playbackPhase(phase, step / loopSeconds(project) * TAU * speed, project);
}

/**
 * The frame-rate governor. level 0 draws instruments at full size; each step lowers their drawing size
 * (GOVERNOR_SCALES), and the last also draws them every other frame. slow and fast count consecutive frames; debt catches repeated expensive frames between cheap callbacks.
 */
export interface Governor { level: 0 | 1 | 2 | 3; slow: number; fast: number; debt?: number }
export const GOVERNOR_SCALES = [1, 0.75, 0.5, 0.5] as const;
/** A frame slower than this is late (the 16.7 ms budget at 60 fps, less a margin). */
const LATE_MS = 15;
/** A frame faster than this leaves room to draw more. */
const EASY_MS = 10;
const STEP_DOWN_AFTER = 30;
const STEP_UP_AFTER = 120;

export const initialGovernor = (): Governor => ({ level: 0, slow: 0, fast: 0 });

/** A frame interval this long means the screen missed a refresh (two at 120 Hz, one and a half at 60 Hz). */
const MISSED_REFRESH_MS = 24;
/** Longer than this is a stall (a hidden window, a dialog), not a slow frame. */
const STALL_MS = 250;
/**
 * What a frame cost, for the governor. Usually the work the compositor did; but when the GPU is the bottleneck the
 * CPU work looks small while frames arrive late, so a missed refresh counts as its full interval.
 */
export function frameCost(workMs: number, intervalMs: number): number {
  return intervalMs > MISSED_REFRESH_MS && intervalMs < STALL_MS ? Math.max(workMs, intervalMs) : workMs;
}

/** An interval this share over the display's own means a refresh was missed; the display's own is this low share of a second's intervals. */
const MISSED_SHARE = 1.5, REFRESH_PERCENTILE = .25;
/** A display that reads slower is believed slowly (2 % a second), so a slow show is not taken for a slow display. */
const REFRESH_DRIFT = 1.02;
/** Below this the limiter is really dimming the picture, not finishing its release. */
const DIMMED_BELOW = .95;

/**
 * An output's last second, for the operator: the frames that showed a new picture, the refreshes missed (counted against
 * the display's own rate, so a 30 Hz projector misses none), and whether the flash limiter dimmed the picture.
 */
export class FrameTally {
  fps = 0; dropped = 0; dimmed = false;
  private readonly intervals: number[] = [];
  private refresh = Infinity; private drawn = 0; private lowest = 1; private since: number | null = null; private last = 0;

  push(now: number, drew: boolean, light: number): void {
    if (this.since === null) { this.since = this.last = now; return; }
    this.intervals.push(now - this.last); this.last = now;
    if (drew) this.drawn++;
    this.lowest = Math.min(this.lowest, light);
    if (now - this.since < 1000) return;
    const usual = [...this.intervals].sort((a, b) => a - b)[Math.floor(this.intervals.length * REFRESH_PERCENTILE)];
    this.refresh = Math.min(usual, this.refresh * REFRESH_DRIFT);
    this.dropped = this.intervals.reduce((n, ms) => n + (ms > this.refresh * MISSED_SHARE ? Math.round(ms / this.refresh) - 1 : 0), 0);
    this.fps = this.drawn * 1000 / (now - this.since); this.dimmed = this.lowest < DIMMED_BELOW;
    this.intervals.length = 0; this.drawn = 0; this.lowest = 1; this.since = now;
  }
}

export function governorStep(g: Governor, frameMs: number): Governor {
  if (!Number.isFinite(frameMs) || frameMs < 0) return g;
  // Bound single spikes, but retain sustained excess work across cheap callbacks.
  // 900 ms of accumulated excess cannot be supplied by one compilation or dialog.
  const debt = Math.min(900, Math.max(0, (g.debt ?? 0) + Math.min(100, frameMs) - LATE_MS));
  if (debt >= 900 && g.level < 3) return { level: (g.level + 1) as Governor['level'], slow: 0, fast: 0, debt: 0 };
  if (frameMs > LATE_MS) {
    const slow = g.slow + 1;
    if (slow >= STEP_DOWN_AFTER && g.level < 3) return { level: (g.level + 1) as Governor['level'], slow: 0, fast: 0, debt: 0 };
    return { level: g.level, slow, fast: 0, debt };
  }
  if (frameMs < EASY_MS) {
    const fast = g.fast + 1;
    if (fast >= STEP_UP_AFTER && g.level > 0) return { level: (g.level - 1) as Governor['level'], slow: 0, fast: 0, debt: 0 };
    return { level: g.level, slow: 0, fast, debt };
  }
  // Inside budget but without room to spare: hold, and start counting again.
  return { level: g.level, slow: 0, fast: 0, debt };
}

/** At the last level instruments are drawn every other frame; the shapes keep their last picture in between. */
/**
 * On a show with Meridian, its own governor gives up bloom, tearing and small marks, which cost the picture less than drawing
 * every other frame. So Map's last step (every other frame) waits until every Meridian source is at its floor ('exhausted').
 * Before that Map stays at most at level 2, which only draws other instruments smaller.
 */
export function meridianFirst(g: Governor, meridian: 'none' | 'reducing' | 'exhausted'): Governor {
  return meridian === 'reducing' && g.level === 3 ? { level: 2, slow: 0, fast: 0 } : g;
}

/**
 * Who keeps a renderer when all MAX_LIVE_INSTRUMENTS are taken, highest first: a source a shape plays; the look
 * leaving the ceiling through its dissolve; a source kept ready; a room look still moving while it fades out (it holds
 * as a still instead). Map alone only ever has sources that play, so nothing there is let go for another. A renderer
 * nothing wants this frame has rank -1.
 */
export const RANK = { playing: 3, dissolving: 2, armed: 1, leaving: 0 } as const;

/** A Meridian source with a renderer: its rank this frame, whether Perform keeps it warm, and its own governor's level. */
export interface MeridianSource { rank: number; keptWarm: boolean; quality(): { reduced: boolean; level: number } }
/**
 * Only a source drawn on the stage is paced, so only its quality is real: playing, dissolving or fading out. Perform's
 * looks kept ready, armed and waiting for a launch or kept warm after one, are never paced and stay at full detail.
 * Map alone has no such looks, so with no show this counts every Meridian source as before.
 */
const onStage = (s: MeridianSource) => !s.keptWarm && s.rank !== RANK.armed && s.rank >= RANK.leaving;

/** Whether Meridian on the stage still has detail of its own to give up (level below its floor of 3), or none plays it. */
export function meridianReduction(sources: Iterable<MeridianSource>): 'none' | 'reducing' | 'exhausted' {
  let found = false;
  for (const s of sources) {
    if (!onStage(s)) continue;
    found = true;
    if (s.quality().level < 3 - 1e-6) return 'reducing';
  }
  return found ? 'exhausted' : 'none';
}

/** The most reduced Meridian source on the stage, or null when none plays Meridian there. */
export function meridianQuality(sources: Iterable<MeridianSource>): { reduced: boolean; level: number } | null {
  let found = false, reduced = false, level = 0;
  for (const s of sources) {
    if (!onStage(s)) continue;
    const q = s.quality();
    found = true; reduced ||= q.reduced; level = Math.max(level, q.level);
  }
  return found ? { reduced, level } : null;
}

export const drawsThisFrame = (level: Governor['level'], frameIndex: number) => level < 3 || frameIndex % 2 === 0;

/** The order sources are worked through in a frame: armed ones last and most urgent first, so a queued look gets the frame's one start before a look only kept ready for later. With nothing armed, the order is unchanged. */
export function inStartOrder<T extends { id: string }>(sources: readonly T[], armed: readonly string[]): readonly T[] {
  if (!armed.length) return sources;
  const rest = sources.filter(s => !armed.includes(s.id));
  return [...rest, ...armed.flatMap(id => sources.filter(s => s.id === id))];
}

/** Which renderer gives way to a source of this rank: the lowest rank below it, and among equals the longest unused. */
export function rendererToEvict<T extends { rank: number; lastUsed: number }>(slots: Iterable<readonly [string, T]>, rank: number): readonly [string, T] | null {
  let least: readonly [string, T] | null = null;
  for (const entry of slots) {
    const s = entry[1];
    if (s.rank < rank && (!least || s.rank < least[1].rank || (s.rank === least[1].rank && s.lastUsed < least[1].lastUsed))) least = entry;
  }
  return least;
}

/** How far a crossfade has gone, 0 to 1. */
export function fadeAlpha(startedMs: number, nowMs: number, durationMs = 400): number {
  // A fade of no time is a cut: done at once (never 0 / 0).
  if (!(durationMs > 0)) return 1;
  return Math.min(1, Math.max(0, (nowMs - startedMs) / durationMs));
}

/** A scene switch's glide of a shape's brightness and visibility, from where they were. */
export interface Glide { brightness: number; alpha: number; start: number; duration: number }
/** Where a glide to this brightness and visibility has got to; with none, it is there. */
export function glideNow(glide: Glide | undefined, nowMs: number, brightness: number, shown: boolean): { brightness: number; alpha: number } {
  const t = glide ? fadeAlpha(glide.start, nowMs, glide.duration) : 1, alpha = shown ? 1 : 0;
  return glide && t < 1 ? { brightness: glide.brightness + (brightness - glide.brightness) * t, alpha: glide.alpha + (alpha - glide.alpha) * t } : { brightness, alpha };
}

/** How much of the outgoing and incoming picture to show, t from 0 to 1. A cut is done at once; a dip goes through black at the halfway point. */
export function blendAlphas(kind: BlendKind, t: number): { from: number; to: number } {
  if (kind === 'cut') return { from: 0, to: 1 };
  // Written so NaN counts as the start.
  const at = t >= 1 ? 1 : t > 0 ? t : 0;
  if (kind === 'dip') return at < .5 ? { from: 1 - at * 2, to: 0 } : { from: 0, to: at * 2 - 1 };
  return { from: 1 - at, to: at };
}

/** What a shape plays, as far as fading is concerned: which source, and which instruments it is made of. */
export interface Playing { sourceId: string | null; kinds: string }

/** A change of source, or of instruments within the source, crossfades; Vary, palette and speed changes do not. */
export function shouldFade(before: Playing | undefined, after: Playing): boolean {
  if (!before) return false;
  return before.sourceId !== after.sourceId || before.kinds !== after.kinds;
}

/**
 * A source is about to change its picture: blends still leaving it stop reading it live and hold a copy of it as it is,
 * so they never jump to the new look.
 */
export function freezeLeaving<T>(fades: Iterable<{ from: T | string; fromSource?: string | null }>, id: string, copy: () => T, free: (picture: T) => void): void {
  for (const fade of fades) {
    if (fade.fromSource !== id) continue;
    if (typeof fade.from !== 'string') free(fade.from);
    fade.from = copy();
    fade.fromSource = null;
  }
}

type Media = { dataUrl?: string } | undefined;
/** Equal pictures, without turning megabytes of embedded image into text to find out. */
const sameMedia = (a: Media, b: Media): boolean => a === b || a?.dataUrl === b?.dataUrl
  && JSON.stringify({ ...a, dataUrl: undefined }) === JSON.stringify({ ...b, dataUrl: undefined });

const ORBIT_LIVE_KEYS = new Set(ORBIT_PARAMETERS.map(definition => definition.key));

/**
 * Whether a changed composition must be prepared again before it plays. Not when only settings that can follow sound
 * changed (the same as links change them for drawing), or Orbital's live numeric settings and look cues: the effect is
 * adjusted in place, never restarted. Nor when only its name or the order of its effects changed.
 */
export function needsPrepare(before: Project, after: Project): boolean {
  if (before === after) return false;
  const { layers: a, name: _na, ...restA } = before, { layers: b, name: _nb, ...restB } = after;
  if (JSON.stringify(restA) !== JSON.stringify(restB) || a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    // Opacity is read each frame when the effect is drawn, as its settings are.
    const { params: pa, opacity: _oa, palette: paletteA, image: imageA, mask: maskA, meridian: meridianA, rack: _ra, order: _da, ...la } = a[i];
    const { params: pb, opacity: _ob, palette: paletteB, image: imageB, mask: maskB, meridian: meridianB, rack: _rb, order: _db, ...lb } = b[i];
    if (!sameMedia(imageA, imageB) || !sameMedia(maskA, maskB) || !sameMedia(meridianA?.mark, meridianB?.mark)) return true;
    if (JSON.stringify([la, { ...meridianA, mark: 0 }]) !== JSON.stringify([lb, { ...meridianB, mark: 0 }])) return true;
    const orbital = lb.kind === 'orbital';
    if (!orbital && JSON.stringify(paletteA) !== JSON.stringify(paletteB)) return true;
    const visible = visibleParameterDefinitions(b[i], true);
    // An effect resting at 0% draws nothing, so its settings can be made ready while the clip plays on.
    const resting = (key: string) => { const effect = FINISH_EFFECTS.find(e => e.keys.includes(key)), amount = effect && finishAmount(effect)?.key; return !!amount && [a[i], b[i]].every(l => !l.params[amount] && !moves(l, amount)); };
    for (const key of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
      if (pa[key] === pb[key] || orbital && ORBIT_LIVE_KEYS.has(key) && Number.isFinite(pb[key]) || typeof pb[key] === 'number' && resting(key)) continue;
      // The definition as shown for this layer: some settings restart the effect only in some modes.
      const d = visible.find(x => x.key === key);
      if (!d || typeof pb[key] !== 'number' || !reactable(d).ok) return true;
    }
  }
  return false;
}
