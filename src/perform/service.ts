/**
 * The Perform service: one per studio window, above the sections, so a running show survives moving between them.
 * It joins the clock, the launcher and the controls to the wall. It only reads the Map show and never edits it,
 * and sound reaches it as numbers for this frame: nothing here is saved or sent anywhere but the wall's values.
 */
import { acceptMapMessage, wallInputs, type MapMessage } from '../map/messages';
import { LIVE_SOURCE_ID, type ShowDocument } from '../map/show';
import type { LiveSettings } from '../live/settings';
import { reactivity, studioMidi, type AudioStatus } from '../react/engine';
import type { MidiInput } from '../react/midi';
import type { Signals } from '../react/signals';
import type { TempoClock } from '../react/tempo';
import { applyControl, fadersHeld, holdForReconnect, initialControls, knobOffset, screenControls, speedFactor, type ControlEvent, type ControlValues, type PerformAction } from './controls';
import { armList, bankBack, bankNext, initialLauncher, landed, launchNow, queueCell, queueScene, queueZone, refollow, retime, returnZone, stopZone, type Launch, type LauncherState } from './launcher';
import { PerformMidimix } from './midimix';
import { linkedZones, zoneShapes, type ZonePicture } from './resolve';
import { bandSignal, breathValue, BURST_TIMES, reactionSpeed, stepReaction, unit, zoneBrightness, type ReactionState } from './reaction';
import { dueFollow } from './sequence';
import { beatAt, LATE_GRACE_MS, launchPhaseOffset, msAtBeat, nextBoundary, type ClockSnapshot } from './timing';
import { BEATS_PER_BAR, STUCK_AFTER_BARS, ZONE_COUNT, type Clip, type Scene } from './types';
import { MAX_WALL_LAUNCHES, shiftLaunch, toSystemMs, type PerformValues, type WallLaunch } from './wall-perform';

export interface PerformView {
  running: boolean; clock: ClockSnapshot; launcher: LauncherState; controls: ControlValues; shift: boolean; audio: AudioStatus; midi: 'none' | 'connected' | 'lost';
  /** In a show whose saved source is MIDI clock: whether it leads, is silent, or Tap took over. Null otherwise. */
  midiClock: 'leading' | 'silent' | 'operator' | null;
  bursts: boolean[];
  /** The sources the wall says are ready. */
  armed: string[];
  /** Asked for and not ready yet (the amber dot). */
  waiting: string[];
  /** Asked for and still not ready after two whole bars (the red dot). */
  stuck: string[];
  notices: string[];
  /** Milliseconds each source took from being asked for to being ready (the first time). In memory only. */
  prepareMs: Record<string, number>;
}
export interface WallLink { send(m: MapMessage): void; isOpen(): boolean; sendWholeShow(): void }
export interface ClockLink {
  snapshot(nowMs: number): ClockSnapshot; begin(): void; end(): void; tap(): void; follow(): void; setBarStart(): void; subscribe(fn: (signals: Signals) => void): () => void;
  /** The sound input's status, when the clock has it. */
  audio?(): AudioStatus;
  /** During a show whose saved source is MIDI clock: whether it leads, is silent, or Tap or Follow took over. */
  midiClock?(): 'leading' | 'silent' | 'operator' | null;
}
interface Deps { wall: WallLink; clock: ClockLink; show: () => ShowDocument; now: () => number; id: () => string; random: () => number; live?: () => LiveSettings | null; midi?: () => MidiInput }

const MAX_ARMED = 8;
const VALUES_EVERY_MS = 1000 / 30;
const VIEW_EVERY_MS = 100;
/** Queued this long before the bar, so the wall has it in time. */
const FOLLOW_LOOKAHEAD_MS = 200;
/** A due launch the wall has not reported for this long is waiting on a source, not on its way back. */
const IN_FLIGHT_MS = 250;
/** A cancel sent this close to a launch's time can cross it landing, so its report is still listened for. */
const CANCEL_RACE_MS = 50;
/** How far the clock may drift from a queued launch before it is sent again, and how near the bar it is left alone. */
const DRIFT_MS = 10, DRIFT_SETTLED_MS = 50;
/** A launch far off may drift by this share of its wait first: a tempo reading wobbles, and that wobble grows with the distance. */
const DRIFT_SHARE = 0.01;
const HUE_RANGE = 180;
const CEILING = ZONE_COUNT - 1;
/** The launcher names the waiting ceiling part of a launch with this suffix. */
const CEILING_PART = ':ceiling';
const STOPPED: ClockSnapshot = { anchorMs: 0, anchorBeat: 0, bpm: 120, state: 'manual', barOffset: 0 };

const wrapHue = (deg: number) => { const h = ((deg + 180) % 360 + 360) % 360 - 180; return h === -180 ? 180 : h; };
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const zeros = () => Array.from({ length: ZONE_COUNT }, () => 0);
const calm = (): ReactionState[] => Array.from({ length: ZONE_COUNT }, () => ({ envelope: 0, burst: 0 }));

/** The tempo clock as a snapshot in this page's own time. `timeOrigin` turns it into the clock's own seconds. */
export function clockSnapshot(tempo: Pick<TempoClock, 'snapshot'>, nowMs: number, timeOrigin: number): ClockSnapshot {
  const { beats, bpm, state, barOffset } = tempo.snapshot((nowMs - timeOrigin) / 1000);
  return { anchorMs: nowMs, anchorBeat: beats, bpm, state, barOffset };
}

export class PerformService {
  private isRunning = false;
  private launcher = initialLauncher();
  private controls = initialControls();
  private shift = false;
  private hardwareShift = false;
  private audio: AudioStatus = { state: 'off' };
  private midi: PerformView['midi'] = 'none';
  private midimix: PerformMidimix | null = null;
  private midiWatchers = 0;
  private wallArmed: string[] = [];
  private requested: string[] = [];
  /** When each requested source was first asked for. */
  private requestedAt = new Map<string, number>();
  private prepared = new Map<string, number>();
  /** What the wall holds, as last sent. */
  private held = new Map<string, { launch: WallLaunch; key: string; source: Launch }>();
  /** Launches cancelled as they came due: the wall may have landed them, so a late report still counts. */
  private replaced = new Map<string, { launch: Launch; wall: WallLaunch; until: number }>();
  /** When each queued launch was pressed, counted up; never its place in the queue. */
  private presses = new Map<string, number>();
  private lastPress = 0;
  /** The press that last landed on each zone. */
  private landedPress = zeros();
  /** The clip last sent to each zone for each source, so the wall's report of a source names the clip it came from. */
  private sentClips = Array.from({ length: ZONE_COUNT }, () => new Map<string, string>());
  /** The bar offset each source on the wall plays with, kept so a reopened wall gets them back. */
  private phases = new Map<string, number>();
  private bursts = Array.from({ length: ZONE_COUNT }, () => false);
  private hardwareBursts = Array.from({ length: ZONE_COUNT }, () => false);
  private reaction = calm();
  private signals: Signals = {};
  /** The scenes as last seen, to notice a follow rule edited (or undone) while the show runs. */
  private scenes: readonly Scene[] | null = null;
  private lastFrame: number | null = null;
  private valuesAt = -Infinity;
  private valuesKey = '';
  private viewAt = -Infinity;
  private offClock: (() => void) | null = null;
  private readonly listeners = new Set<(v: PerformView) => void>();

  constructor(private readonly deps: Deps) {}

  /** Cheap, for guards that run every frame. */
  get running(): boolean { return this.isRunning; }

  /** Detect the controller on the Perform screen and keep it open for the duration of a show. */
  watchMidimix(): () => void {
    this.midiWatchers++;
    this.updateMidimix();
    return () => { this.midiWatchers--; this.updateMidimix(); };
  }

  private updateMidimix(): void {
    if (!this.isRunning && !this.midiWatchers) {
      this.midimix?.close();
      this.midimix = null;
      this.midi = 'none';
      return;
    }
    if (!this.midimix && this.deps.midi) {
      this.midimix = new PerformMidimix(this.deps.midi(), connected => {
        if (!connected && this.isRunning) { this.controllerLost(); return; }
        // Plugged in during a show that started without it: its controls earn their way in, as after a lost one.
        if (connected && this.isRunning && this.midi === 'none' && this.controls.ready) this.controls = holdForReconnect(this.controls);
        this.midi = connected ? 'connected' : 'none';
        this.publish(true);
      }, events => this.applyControls(events, true));
    }
    this.midimix?.setPlaying(this.isRunning);
  }

  startShow(): void {
    if (this.isRunning) return;
    this.reset();
    this.isRunning = true;
    this.deps.clock.begin();
    this.updateMidimix();
    if (!this.midimix?.connected) this.controls = screenControls();
    this.sendStart();
    this.pushValues(this.deps.now(), true);
    this.sendArm();
    this.offClock = this.deps.clock.subscribe(signals => { this.signals = signals; this.tick(); });
    this.publish(true);
  }

  endShow(): void {
    if (!this.isRunning) return;
    this.offClock?.();
    this.offClock = null;
    this.send({ type: 'performEnd' });
    this.deps.clock.end();
    this.isRunning = false;
    this.updateMidimix();
    this.reset();
    this.publish(true);
  }

  control(e: ControlEvent): void {
    this.applyControls([e], false);
  }

  /** True while the Perform screen holds the controller: Map's knobs stay quiet then. */
  get screenOpen(): boolean { return this.midiWatchers > 0; }

  private applyControls(events: readonly ControlEvent[], hardware: boolean): void {
    if (!this.isRunning) return;
    for (const e of events) {
      // The hardware knobs follow the selected clip now (usePerformKnobs); the on-screen copy still plays Speed, Colour and Audio.
      if (hardware && e.kind === 'knob') continue;
      const { values, actions, shift } = applyControl(this.controls, e, this.shift || this.hardwareShift);
      this.controls = values;
      if (e.kind === 'solo') {
        if (hardware) this.hardwareShift = shift; else this.shift = shift;
      }
      for (const a of actions) {
        if (a.type === 'burst' && hardware) this.hardwareBursts[a.zone] = a.on;
        else this.action(a);
      }
    }
    this.pushValues(this.deps.now());
    this.publish(true);
  }

  action(a: PerformAction): void {
    if (!this.isRunning) return;
    const now = this.deps.now(), set = this.deps.show().performance, clock = this.deps.clock.snapshot(now);
    const press = (next: (s: LauncherState, at: number, id: string) => LauncherState, zone?: number) => this.place(now, (s, at) => next(s, at, this.deps.id()), zone);
    switch (a.type) {
      case 'next': press((s, at, id) => queueZone(s, set, a.zone, 1, clock, at, id), a.zone); break;
      case 'previous': press((s, at, id) => returnZone(s, set, a.zone, clock, at, id), a.zone); break;
      case 'stop': press((s, at, id) => stopZone(s, a.zone, clock, at, id), a.zone); break;
      case 'burst': this.bursts[a.zone] = a.on; break;
      case 'bankNext': press((s, at, id) => bankNext(s, set, clock, at, id)); break;
      case 'bankBack': press((s, at, id) => bankBack(s, set, clock, at, id)); break;
      case 'launchNow': this.place(now, s => launchNow(s, now)); break;
      // Like the hardware's buttons, the grid launches nothing until Send All has finished.
      case 'launchCell': if (this.controls.ready) press((s, at, id) => queueCell(s, set, a.row, a.zone, clock, at, id), a.zone); break;
      case 'launchScene': if (this.controls.ready) press((s, at, id) => queueScene(s, set, a.row, clock, at, id)); break;
      case 'downbeat': this.deps.clock.setBarStart(); this.retimeQueue(now); break;
      case 'tap': this.deps.clock.tap(); this.retimeQueue(now); break;
      case 'follow': this.deps.clock.follow(); break;
    }
    this.syncWall();
    this.publish(true);
  }

  /** What the wall reports: which armed sources are ready, what has landed, and what each zone draws now. */
  wallState(state: { armed?: string[]; landed?: { launchId: string; zones: number[] }[]; drawing?: (string | null)[] }): void {
    if (!this.isRunning) return;
    const now = this.deps.now();
    if (state.armed) {
      this.wallArmed = state.armed;
      for (const id of state.armed) { const at = this.requestedAt.get(id); if (at !== undefined && !this.prepared.has(id)) this.prepared.set(id, Math.max(0, now - at)); }
    }
    const partial = new Set<string>(), overruled = new Set<number>();
    let latestMissed = now;
    const reported = (state.landed ?? []).map(r => r.launchId);
    for (const { launchId, zones } of state.landed ?? []) {
      const before = this.launcher.queue.find(l => l.id === launchId);
      // Replaced as it landed: the picture did change, so what is playing follows it. Nothing of it stays queued.
      const late = before ? undefined : this.replaced.get(launchId);
      const launch = before ?? late?.launch;
      if (!launch) continue;
      // A zone a later press has already landed on stays with that press. The wall is put right below.
      const press = this.pressOf(launchId), accepted = zones.filter(z => this.landedPress[z] <= press);
      for (const z of zones) if (!accepted.includes(z)) overruled.add(z);
      const wall = late?.wall ?? this.held.get(launchId)?.launch;
      if (wall) this.recordPhases(wall, accepted);
      for (const c of launch.changes) if (accepted.includes(c.zone)) this.landedPress[c.zone] = press;
      if (late) {
        const queue = this.launcher.queue;
        this.launcher = { ...landed({ ...this.launcher, queue: [late.launch] }, launchId, accepted, now, this.deps.random), queue };
        continue;
      }
      const queue = this.launcher.queue;
      this.launcher = landed(this.launcher, launchId, accepted, now, this.deps.random);
      if (this.launcher.queue !== queue && this.launcher.queue.some(l => l.id === launchId)) { partial.add(launchId); latestMissed = Math.max(latestMissed, launch.atMs); }
    }
    const swept = this.dropOverruled(now);
    // A due launch pressed before a partial landing's remainder gives up the zones they share.
    const remainders = this.launcher.queue.filter(l => partial.has(l.id));
    const older = this.launcher.queue.filter(l => !partial.has(l.id) && l.atMs <= now && remainders.some(p => this.pressOf(p.id) > this.pressOf(l.id) && p.changes.some(c => l.changes.some(x => x.zone === c.zone))));
    const stale = new Set([...partial, ...older.map(l => l.id)]);
    if (stale.size) this.yieldToNewer(stale);
    // Reported first, then moved: exactly on the missed bar the launch would only retry that same bar.
    const moved = new Set([...stale, ...swept]);
    if (moved.size) this.retimeQueue(latestMissed + 1, moved);
    for (const zone of overruled) this.restoreZone(zone, now);
    // After the restores, which go back to the later press's clip: the wall may show the older one until they land.
    if (state.drawing) this.believeWall(state.drawing);
    this.syncWall();
    for (const id of reported) this.replaced.delete(id);
    this.forgetPresses();
    this.publish(true);
  }

  /**
   * The wall's report of what each zone draws is the truth. A landing reported after its launch was given up (a wall
   * stalled past IN_FLIGHT_MS) would otherwise leave the grid showing the wrong clip, and Amber stepping from it.
   * A source no clip in the set plays tells nothing, and is left alone.
   */
  private believeWall(drawing: readonly (string | null)[]): void {
    if (drawing.length !== ZONE_COUNT) return;
    const { playing, launched } = this.launcher, clips = this.deps.show().performance.clips;
    let next: LauncherState | null = null;
    for (let zone = 0; zone < ZONE_COUNT; zone++) {
      const wall = drawing[zone] ?? null, ours = launched[zone] ? this.sourceOf(playing[zone]) : null;
      if (wall === ours) continue;
      const sent = wall === null ? null : this.sentClips[zone].get(wall);
      const clipId = wall === null ? null : sent !== undefined && this.sourceOf(sent) === wall ? sent : clips.find(c => c.sourceId === wall)?.id;
      if (clipId === undefined) continue;
      next ??= { ...this.launcher, playing: [...playing], previous: [...this.launcher.previous], launched: [...launched] };
      if (next.playing[zone] !== clipId) next.previous[zone] = next.playing[zone];
      next.playing[zone] = clipId;
      next.launched[zone] = next.launched[zone] || clipId !== null;
    }
    if (next) this.launcher = next;
  }

  /** The wall window came back, or reloaded: it knows nothing, so it is told everything, Perform first. */
  wallReopened(): void {
    if (!this.isRunning) return;
    const now = this.deps.now();
    this.held.clear();
    this.replaced.clear();
    this.wallArmed = [];
    this.prune();
    this.sendStart();
    // Before the show, so a fresh wall never draws a frame at full master.
    this.pushValues(now, true);
    this.deps.wall.sendWholeShow();
    // A new wall has had no chance to make anything ready, so the wait for each source starts again.
    this.requested = [];
    this.requestedAt.clear();
    this.sendArm(true);
    this.retimeQueue(now, new Set(this.launcher.queue.map(l => l.id)));
    this.syncWall();
    this.publish(true);
  }

  /** Once a frame while a show runs. */
  tick(): void {
    if (!this.isRunning) return;
    const now = this.deps.now();
    this.audio = this.deps.clock.audio?.() ?? this.audio;
    this.stepEnvelopes(now);
    this.prune();
    for (const [id, late] of this.replaced) if (now > late.until) this.replaced.delete(id);
    this.forgetPresses();
    if (this.deps.wall.isOpen()) {
      this.landEmpty(now);
      this.moveWaiting(now);
      this.takeRules(now);
      this.queueFollow(now);
      this.followDrift(now);
    }
    this.syncWall();
    this.sendSignals();
    this.pushValues(now);
    this.updateMidimixLights(now);
    this.publish(false);
  }

  private updateMidimixLights(now: number): void {
    if (!this.midimix?.connected) return;
    const beat = beatAt(this.deps.clock.snapshot(now), now);
    const onBeat = beat - Math.floor(beat) < .3;
    const queued = new Set(this.launcher.queue.flatMap(launch => launch.changes.map(change => change.zone)));
    this.midimix.setLights(
      this.launcher.playing.map((clip, zone) => queued.has(zone) ? onBeat : clip !== null),
      this.bursts.map((on, zone) => on || this.hardwareBursts[zone] || (zone === 0 && onBeat)),
    );
  }

  /** The controller went away: the picture keeps running, and each control has to earn its way back. */
  controllerLost(): void {
    if (!this.isRunning) return;
    this.shift = false;
    this.hardwareShift = false;
    this.bursts.fill(false);
    this.hardwareBursts.fill(false);
    this.controls = holdForReconnect(this.controls);
    this.midi = 'lost';
    this.publish(true);
  }

  subscribe(fn: (v: PerformView) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  view(): PerformView {
    const now = this.deps.now(), clock = this.isRunning ? this.deps.clock.snapshot(now) : STOPPED;
    // A closed wall cannot be asked for anything, so nothing is loading or too heavy. The wait starts when it opens.
    const waiting = this.isRunning && this.deps.wall.isOpen() ? this.requested.filter(id => !this.wallArmed.includes(id)) : [];
    const barMs = BEATS_PER_BAR * 60000 / clock.bpm;
    // Looks start one at a time, so a full row can honestly take two bars.
    const stuck = waiting.filter(id => now - (this.requestedAt.get(id) ?? now) >= STUCK_AFTER_BARS * barMs);
    const notices: string[] = [], midiClock = this.isRunning ? this.deps.clock.midiClock?.() ?? null : null;
    if (this.isRunning) {
      if (['lost', 'missing', 'failed', 'refused'].includes(this.audio.state)) notices.push('Audio lost. The show keeps running on the held tempo.');
      if (this.midi === 'lost') notices.push('MIDImix lost. The picture keeps its values until it reconnects.');
      // A fader at the top can never be moved through its value, so say what does hand the picture over.
      if (this.midi === 'connected' && fadersHeld(this.controls)) notices.push('MIDImix connected. Press Send All on it so its faders take over.');
      if (midiClock === 'silent') notices.push(clock.state === 'manual' ? 'MIDI clock stopped. The show keeps the tapped tempo until it runs again.' : 'MIDI clock stopped. The show follows the music until it runs again.');
      if (midiClock === 'operator') notices.push('MIDI clock running. Press Follow to go back to it.');
      if (!this.deps.wall.isOpen()) notices.push('The projector window is closed. The show carries on and resumes when it opens.');
    }
    return { running: this.isRunning, clock, launcher: this.launcher, controls: this.controls, shift: this.shift || this.hardwareShift, bursts: this.bursts.map((on, zone) => on || this.hardwareBursts[zone]), audio: this.audio, midi: this.midi, midiClock, armed: this.wallArmed, waiting, stuck, notices, prepareMs: Object.fromEntries(this.prepared) };
  }

  // ---- The wall ----
  private send(m: MapMessage): void { if (this.deps.wall.isOpen()) this.deps.wall.send(m); }
  private sourceOf(clipId: string | null): string | null {
    return clipId === null ? null : this.deps.show().performance.clips.find(c => c.id === clipId)?.sourceId ?? null;
  }
  private pictures(): ZonePicture[] {
    const show = this.deps.show(), shapes = zoneShapes(show.performance.zones, show.shapes);
    return Array.from({ length: ZONE_COUNT }, (_, i) => ({ shapeIds: shapes[i] ?? [], sourceId: this.sourceOf(this.launcher.playing[i]), launched: this.launcher.launched[i] }));
  }
  private sendStart(): void { this.send({ type: 'performStart', zones: this.pictures(), phaseOffsets: Object.fromEntries(this.phases) }); }

  /** Sends only the difference between the queue and what the wall holds. */
  private syncWall(): void {
    this.prune();
    this.sendArm();
    if (!this.deps.wall.isOpen()) return;
    const wanted = this.launcher.queue.filter(l => l.changes.length > 0), sentAt = this.deps.now();
    for (const [id, had] of [...this.held]) {
      if (wanted.some(l => l.id === id)) continue;
      this.send({ type: 'performCancel', launchId: id });
      this.held.delete(id);
      if (had.launch.atMs <= sentAt + CANCEL_RACE_MS) this.replaced.set(id, { launch: had.source, wall: had.launch, until: Math.max(sentAt, had.launch.atMs) + IN_FLIGHT_MS });
    }
    if (!wanted.length) return;
    const clock = this.deps.clock.snapshot(this.deps.now()), shapes = zoneShapes(this.deps.show().performance.zones, this.deps.show().shapes);
    for (const l of wanted) {
      // A launch already firing keeps the bar it was sent with: it is not sent again for a correction made after its time.
      const sentPhase = l.atMs <= this.deps.now() ? this.held.get(l.id)?.launch.changes[0]?.phaseOffsetBeats : undefined;
      const changes = l.changes.map(c => ({ zone: c.zone, sourceId: this.sourceOf(c.clipId), shapeIds: shapes[c.zone] ?? [], blend: c.blend, phaseOffsetBeats: sentPhase ?? launchPhaseOffset(clock) }));
      // The tempo moves a little every frame, so the bar length is not part of what counts as a change. The bar offset is:
      // on a one-beat launch grid, "This is the 1" can leave the time as it was and still move the loop's start.
      const key = JSON.stringify([l.atMs, changes.map(c => [c.zone, c.sourceId, c.shapeIds, c.blend, c.phaseOffsetBeats])]);
      const had = this.held.get(l.id);
      if (had?.key === key) { had.source = l; continue; }
      const launch: WallLaunch = { id: l.id, atMs: l.atMs, barMs: BEATS_PER_BAR * 60000 / clock.bpm, changes };
      if (had && had.launch.atMs !== l.atMs) this.send({ type: 'performCancel', launchId: l.id });
      this.send({ type: 'performLaunch', launch });
      for (const c of l.changes) { const source = this.sourceOf(c.clipId); if (source !== null && c.clipId !== null) this.sentClips[c.zone].set(source, c.clipId); }
      this.held.set(l.id, { launch, key, source: l });
    }
  }

  /**
   * Queued sources first, in the launcher's order, then the ones worth keeping warm. Every queued source is armed, even
   * one the studio lists as playing: the wall may have let it go, and a launch of a released source never lands.
   * A source that is only being kept warm needs no arming while it is on the wall.
   */
  private sendArm(force = false): void {
    const show = this.deps.show(), playing = new Set(this.pictures().map(p => p.sourceId));
    const known = (s: string | null): s is string => s !== null;
    const queued = this.launcher.queue.flatMap(l => l.changes).map(c => this.sourceOf(c.clipId)).filter(known);
    const warm = armList(this.launcher, show.performance).map(c => this.sourceOf(c)).filter(known).filter(s => !playing.has(s));
    const ids = [...new Set([...queued, ...warm])].slice(0, MAX_ARMED);
    const same = ids.length === this.requested.length && ids.every((id, i) => id === this.requested[i]);
    if (!same) {
      const now = this.deps.now();
      for (const id of [...this.requestedAt.keys()]) if (!ids.includes(id)) this.requestedAt.delete(id);
      for (const id of ids) if (!this.requestedAt.has(id)) this.requestedAt.set(id, now);
      this.requested = ids;
    }
    if (!same || force) this.send({ type: 'performArm', sourceIds: ids });
  }

  /** The wall's own rule for a source's bar: a source already playing on another zone keeps the one it has. */
  private recordPhases(wall: WallLaunch, zones: readonly number[]): void {
    const sources = this.launcher.playing.map((c, i) => this.launcher.launched[i] ? this.sourceOf(c) : null);
    for (const c of wall.changes) {
      if (!zones.includes(c.zone)) continue;
      sources[c.zone] = c.sourceId;
      if (c.sourceId !== null && !sources.some((s, i) => i !== c.zone && s === c.sourceId)) this.phases.set(c.sourceId, c.phaseOffsetBeats);
    }
    for (const id of [...this.phases.keys()]) if (!sources.includes(id)) this.phases.delete(id);
  }

  private sendSignals(): void {
    const show = this.deps.show(), used = wallInputs(show, this.deps.live?.() ?? null, true);
    // Meridian on the wall keeps the beat on its own while the show's tempo stands on its own (MIDI clock or the operator's
    // tap), as Map tells it outside a show. Only a show that plays Meridian asks for it.
    const signals = used.has('tempo.external') && this.deps.clock.snapshot(this.deps.now()).state === 'manual' ? { ...this.signals, 'tempo.external': 1 } : this.signals;
    this.send({ type: 'signals', signals: Object.fromEntries(Object.entries(signals).filter(([k]) => used.has(k))) });
  }

  // ---- The queue ----
  /** A clip deleted while queued has nothing to play: its change is dropped, and a scene launch stays to move the row. */
  private prune(): void {
    const known = new Set(this.deps.show().performance.clips.map(c => c.id));
    const gone = (c: Launch['changes'][number]) => c.clipId !== null && !known.has(c.clipId);
    if (!this.launcher.queue.some(l => l.changes.some(gone) || (l.changes.length === 0 && l.sceneIndex === null))) return;
    this.launcher = { ...this.launcher, queue: this.launcher.queue.map(l => ({ ...l, changes: l.changes.filter(c => !gone(c)) })).filter(l => l.changes.length > 0 || l.sceneIndex !== null) };
  }

  /** Due, and with the wall or just landing here: its report may be on its way, so nothing may replace it. */
  private isFiring(l: Launch, now: number): boolean {
    return l.atMs <= now && now - l.atMs < IN_FLIGHT_MS && (this.held.has(l.id) || l.changes.length === 0);
  }

  /**
   * Makes a queue change as if the launches now firing had landed, and keeps them queued until their reports say so.
   * The press cannot replace them, and it goes to the next boundary: the bar they fired on has been used.
   * `zone`: a press on one zone. It only waits if a firing launch changes that zone; otherwise it keeps the late-press grace.
   */
  private place(now: number, next: (s: LauncherState, at: number) => LauncherState, zone?: number): void {
    const due = this.launcher.queue.filter(l => this.isFiring(l, now));
    const firing = zone === undefined || due.some(l => l.changes.some(c => c.zone === zone)) ? due : [];
    let after: LauncherState;
    if (firing.length === 0) after = next(this.launcher, now);
    else {
      const landing = firing.reduce((s, l) => landed(s, l.id, l.changes.map(c => c.zone), now, () => 0), this.launcher);
      const moved = next(landing, Math.max(now, ...firing.map(l => l.atMs + LATE_GRACE_MS + 1)));
      if (moved === landing) return;
      after = { ...this.launcher, queue: [...firing, ...moved.queue] };
    }
    // The wall refuses a new launch silently when full, so a change past the limit is not taken.
    if (after.queue.length < MAX_WALL_LAUNCHES) { this.launcher = after; this.stampPresses(); }
  }

  // ---- Who owns a zone: the later press, whatever the queue order. ----
  /** A launch and its `:ceiling` part are one press, and every change in them carries its number. */
  private pressKey(id: string): string { return id.endsWith(CEILING_PART) ? id.slice(0, -CEILING_PART.length) : id; }
  private pressOf(id: string): number { return this.presses.get(this.pressKey(id)) ?? 0; }
  private stampPresses(): void {
    for (const l of this.launcher.queue) if (!this.presses.has(this.pressKey(l.id))) this.presses.set(this.pressKey(l.id), ++this.lastPress);
  }
  private forgetPresses(): void {
    const live = new Set([...this.launcher.queue.map(l => this.pressKey(l.id)), ...[...this.replaced.keys()].map(id => this.pressKey(id))]);
    for (const key of [...this.presses.keys()]) if (!live.has(key)) this.presses.delete(key);
  }
  /** Removes changes a later press has already landed over. Returns the due launches that still have something left to do. */
  private dropOverruled(now: number): Set<string> {
    const changed = new Set<string>();
    const queue = this.launcher.queue.flatMap((l): Launch[] => {
      const changes = l.changes.filter(c => this.landedPress[c.zone] <= this.pressOf(l.id));
      if (changes.length === l.changes.length) return [l];
      if (changes.length === 0 && l.sceneIndex === null) return [];
      if (l.atMs <= now) changed.add(l.id);
      return [{ ...l, changes }];
    });
    this.launcher = { ...this.launcher, queue };
    return changed;
  }
  /** An older launch reached the wall after a later press did: the zone goes back to the later press's clip on the next boundary. */
  private restoreZone(zone: number, now: number): void {
    const { queue, playing } = this.launcher;
    if (queue.length >= MAX_WALL_LAUNCHES - 1 || queue.some(l => l.changes.some(c => c.zone === zone))) return;
    const at = nextBoundary(this.deps.clock.snapshot(now), now, this.deps.show().performance.launchQuantize, 0);
    const launch: Launch = { id: this.deps.id(), beat: at.beat, atMs: at.atMs, sceneIndex: null, changes: [{ zone, clipId: playing[zone], blend: { kind: 'cut', durationMs: 0 } }] };
    this.launcher = { ...this.launcher, queue: [...queue, launch] };
    this.stampPresses();
  }

  /**
   * A launch past its time with no report is waiting on a source. It moves to the next boundary of the clock as it is
   * now, and gives up any zone or scene that a newer press has since queued.
   */
  private moveWaiting(now: number): void {
    const waiting = this.launcher.queue.filter(l => l.changes.length > 0 && now - l.atMs >= IN_FLIGHT_MS);
    if (!waiting.length) return;
    this.yieldToNewer(new Set(waiting.map(l => l.id)));
    this.retimeQueue(now);
  }

  /** Launches left over from an earlier bar give up any zone or scene a later press owns, so the operator's last choice wins. */
  private yieldToNewer(stale: ReadonlySet<string>): void {
    const queue = this.launcher.queue;
    const kept = queue.flatMap((l): Launch[] => {
      if (!stale.has(l.id)) return [l];
      const press = this.pressOf(l.id), newer = queue.filter(o => this.pressOf(o.id) > press);
      const changes = l.changes.filter(c => this.landedPress[c.zone] <= press && !newer.some(o => o.changes.some(x => x.zone === c.zone)));
      const sceneIndex = newer.some(o => o.sceneIndex !== null && o.sceneIndex !== l.sceneIndex) ? null : l.sceneIndex;
      return changes.length > 0 || sceneIndex !== null ? [{ ...l, changes, sceneIndex }] : [];
    });
    this.launcher = { ...this.launcher, queue: kept };
  }

  /** Moves the queue to the clock as it is now. A launch already firing stays where it is, unless named in `force`. */
  private retimeQueue(nowMs: number, force: ReadonlySet<string> = new Set()): void {
    const real = this.deps.now();
    const firing = (l: Launch) => !force.has(l.id) && this.isFiring(l, real);
    const stay = this.launcher.queue.filter(firing);
    const moved = retime({ ...this.launcher, queue: this.launcher.queue.filter(l => !firing(l)) }, this.deps.clock.snapshot(nowMs), this.deps.show().performance, nowMs);
    this.launcher = { ...moved, queue: [...stay, ...moved.queue] };
  }

  /** A scene with nothing to change has nothing for the wall to report: it lands here, so the row and its follow timer move on. */
  private landEmpty(now: number): void {
    for (const l of this.launcher.queue) if (l.changes.length === 0 && l.atMs <= now) this.launcher = landed(this.launcher, l.id, [], now, this.deps.random);
  }

  private takeRules(now: number): void {
    const set = this.deps.show().performance, before = this.scenes;
    if (before === set.scenes) return;
    this.scenes = set.scenes;
    const rows = new Set(set.scenes.flatMap((s, i) => before && JSON.stringify(s.follow) !== JSON.stringify(before[i]?.follow) ? [i] : []));
    if (rows.size) this.launcher = refollow(this.launcher, set, rows, this.deps.clock.snapshot(now), now, this.deps.random);
  }

  private queueFollow(now: number): void {
    const set = this.deps.show().performance, clock = this.deps.clock.snapshot(now);
    const row = dueFollow(this.launcher, set, beatAt(clock, now + FOLLOW_LOOKAHEAD_MS), this.deps.random);
    if (row === null || this.launcher.followAtBeat === null) return;
    // Placed as a press exactly on the bar it is due, so a check made early cannot count as late for the bar before.
    const dueMs = msAtBeat(clock, this.launcher.followAtBeat);
    this.place(now, (s, at) => queueScene(s, set, row, clock, Math.max(at, dueMs), this.deps.id()));
  }

  private followDrift(now: number): void {
    const clock = this.deps.clock.snapshot(now);
    if (this.launcher.queue.some(l => l.atMs > now + DRIFT_SETTLED_MS && Math.abs(msAtBeat(clock, l.beat) - l.atMs) > Math.max(DRIFT_MS, DRIFT_SHARE * (l.atMs - now)))) this.retimeQueue(now);
  }

  // ---- Values ----
  private clipOf(zone: number): Clip | undefined {
    const id = this.launcher.playing[zone];
    return id === null ? undefined : this.deps.show().performance.clips.find(c => c.id === id);
  }

  /** Audio reaction and bursts ease, so a lost input fades out rather than cutting. */
  private stepEnvelopes(now: number): void {
    const dt = this.lastFrame === null ? 0 : Math.max(0, now - this.lastFrame);
    this.lastFrame = now;
    // A lost input counts as silence, so the reaction eases out whatever the last signals were.
    const live = !['lost', 'missing', 'failed', 'refused'].includes(this.audio.state), pulse = live ? unit(this.signals['beat.pulse']) : 0;
    for (let i = 0; i < ZONE_COUNT; i++) {
      const burst = this.bursts[i] || this.hardwareBursts[i];
      if (i === CEILING) {
        // The ceiling's Knob 3 is breath, so it never answers the sound, and its bloom ignores the kick. Both go through the flash guard.
        this.reaction[i] = stepReaction(this.reaction[i], 0, 0, burst, 0, dt / 1000, BURST_TIMES.ceiling, breathValue(this.controls.knobs[i][2], now / 1000));
        continue;
      }
      const band = live ? bandSignal(this.signals, this.clipOf(i)?.audioBand ?? 'level') : 0;
      this.reaction[i] = stepReaction(this.reaction[i], band, this.controls.knobs[i][2], burst, pulse, dt / 1000, BURST_TIMES.room);
    }
  }

  private isLocked(sourceId: string): boolean {
    const show = this.deps.show();
    return !!(show.sources.find(s => s.id === sourceId)?.tempoSync ?? show.videos.find(v => v.id === sourceId)?.tempoSync);
  }

  private computeValues(): PerformValues {
    const pictures = this.pictures(), linked = linkedZones(pictures), { faders, knobs, master, ready } = this.controls;
    const speedOf = (i: number) => {
      const source = pictures[i].sourceId;
      if (source === null || source === LIVE_SOURCE_ID) return 1;
      // Zones sharing a source share one picture, so they share one speed.
      const zones = linked.get(source) ?? [i], offset = mean(zones.map(z => knobOffset(knobs[z][0])));
      return this.isLocked(source) ? speedFactor(offset, true) : reactionSpeed(speedFactor(offset, false), { envelope: mean(zones.map(z => this.reaction[z].envelope)), burst: mean(zones.map(z => this.reaction[z].burst)) });
    };
    return {
      master: ready ? master : 0,
      zones: Array.from({ length: ZONE_COUNT }, (_, i) => ({
        // The wall multiplies by `master` itself, so brightness here only gates on it.
        brightness: zoneBrightness(faders[i], ready ? master : 0, this.reaction[i]),
        hueDeg: wrapHue((this.clipOf(i)?.hueOffset ?? 0) + knobOffset(knobs[i][1]) * HUE_RANGE),
        speed: speedOf(i),
      })),
    };
  }

  private pushValues(now: number, force = false): void {
    if (!this.deps.wall.isOpen() || (!force && now - this.valuesAt < VALUES_EVERY_MS)) return;
    const values = this.computeValues(), key = JSON.stringify(values);
    if (!force && key === this.valuesKey) return;
    this.valuesAt = now;
    this.valuesKey = key;
    this.send({ type: 'performValues', values });
  }

  private publish(now: boolean): void {
    if (!this.listeners.size) return;
    const t = this.deps.now();
    if (!now && t - this.viewAt < VIEW_EVERY_MS) return;
    this.viewAt = t;
    const view = this.view();
    for (const fn of this.listeners) fn(view);
  }

  private reset(): void {
    this.launcher = initialLauncher();
    this.controls = initialControls();
    this.shift = false;
    this.hardwareShift = false;
    this.midi = this.midimix?.connected ? 'connected' : 'none';
    this.wallArmed = [];
    this.requested = [];
    this.requestedAt.clear();
    this.held.clear();
    this.replaced.clear();
    this.presses.clear();
    this.landedPress = zeros();
    for (const sent of this.sentClips) sent.clear();
    this.phases.clear();
    this.bursts.fill(false);
    this.hardwareBursts.fill(false);
    this.reaction = calm();
    this.signals = {};
    this.scenes = null;
    this.lastFrame = null;
    this.valuesAt = -Infinity;
    this.valuesKey = '';
  }
}

/** How the service reaches the wall and the show: given by the Map session, which outlives the Map screen. */
export interface PerformMapLink { send(m: MapMessage): void; isOpen(): boolean; sendWholeShow(): void; show(): ShowDocument; live(): LiveSettings | null }
let mapLink: PerformMapLink | null = null;
export function linkPerformToMap(link: PerformMapLink): void { mapLink = link; }

let service: PerformService | null = null;
let launchIds = 0;
/** The one service for this window. It can detect a MIDImix while Perform is open. */
export function performService(): PerformService {
  if (service) return service;
  const origin = () => performance.timeOrigin;
  service = new PerformService({
    wall: {
      send: m => { const out = shiftLaunch(m, toSystemMs()); if (acceptMapMessage(out)) mapLink?.send(out); },
      isOpen: () => mapLink?.isOpen() ?? false,
      sendWholeShow: () => mapLink?.sendWholeShow(),
    },
    clock: {
      snapshot: nowMs => clockSnapshot(reactivity().tempo, nowMs, origin()),
      begin: () => reactivity().beginShowClock(),
      end: () => reactivity().endShowClock(),
      tap: () => reactivity().showTap(),
      follow: () => reactivity().followAgain(),
      setBarStart: () => reactivity().setBarStart(),
      subscribe: fn => reactivity().subscribe(fn),
      audio: () => reactivity().audio.status,
      midiClock: () => reactivity().showMidiClock(),
    },
    midi: studioMidi,
    show: () => mapLink?.show() ?? (() => { throw new Error('Perform needs the Map session'); })(),
    live: () => mapLink?.live() ?? null,
    now: () => origin() + performance.now(),
    id: () => `launch-${++launchIds}`,
    random: Math.random,
  });
  return service;
}
