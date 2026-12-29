/**
 * One tempo clock for the show: the beat's phase (0..1), the beat count and the bar, at a BPM taken from the chosen
 * source: the detected beat, tap tempo, MIDI clock (24 ticks a beat), a fixed number, or, during a show, `follow`:
 * the detected beat, held at a tap when the operator gives one.
 */
export type TempoSource = 'beat' | 'tap' | 'midi' | 'fixed' | 'follow';
/** `follow` belongs to a running show and is never saved. */
export type SavedTempoSource = Exclude<TempoSource, 'follow'>;
export type FollowState = 'locked' | 'holding' | 'manual';
export interface TempoState { bpm: number; phase: number; beat: number; bar: number }
export const BPM_RANGE = { min: 40, max: 240 };
const TAP_RESET = 2;
/** Seconds without a MIDI clock tick before a show stops waiting for it and follows the music. */
export const MIDI_SILENT_S = 2;
/** Following the music: the tempos a show starts from, and how fast the clock may run ahead or fall back to reach the beat. It never jumps. */
const FOLLOW = { min: 85, max: 175, slew: 0.25 };
/** Seconds without news of the beat before the clock counts on by itself. */
const UNHEARD_S = 2;
const foldBpm = (bpm: number): number => {
  let folded = bpm;
  while (folded < FOLLOW.min) folded *= 2;
  while (folded > FOLLOW.max) folded /= 2;
  return folded;
};
/** How far from the nearest beat, or from the nearest `unit` of one. */
const offBeat = (beats: number, unit = 1): number => beats - Math.round(beats / unit) * unit;

export class TempoClock {
  source: TempoSource = 'fixed';
  bpm = 120;
  /** What is known of the music's beat. `times`: the operator's ×2 or ÷2. `half`: the operator put the beat on the other half. */
  private follow = { state: 'holding' as FollowState, last: null as { t: number; bpm: number; at: number } | null, times: 1, half: false };
  private bars = 0;
  /** MIDI clock and the other sources are not following anything, so they read as manual. */
  get followState(): FollowState { return this.source === 'follow' ? this.follow.state : 'manual'; }
  /** Whether the beat of the music is known now. Null when the tempo does not come from the music. */
  get hearing(): 'locked' | 'holding' | null { return (this.source === 'beat' || this.source === 'follow') && this.follow.state !== 'manual' ? this.follow.state : null; }
  /** Which beat of 0..3 the bar starts on. */
  get barOffset(): number { return this.bars; }
  /** Beats are counted from an anchor: at time t, `beats` had passed. */
  private anchor: { t: number; beats: number } | null = null;
  /** Beats still to be made up from the anchor on, and the seconds that takes. */
  private slew = { beats: 0, seconds: 1 };
  private taps: number[] = [];
  private midi = { running: false, ticks: 0, base: 0, last: 0, gaps: [] as number[] };

  /** A new source carries the beat count on from where it was, so beat triggers and synced loops do not jump. */
  setSource(source: TempoSource): void {
    if (source === this.source) return;
    const beats = this.currentBeats(this.lastT);
    this.source = source;
    this.moveTo(this.lastT, beats);
    if (source === 'midi') this.countMidiFrom(beats);
    // A beat already found is kept, so a show starts in time. A tap's hold on the clock is not.
    if (this.follow.state === 'manual') this.follow.state = 'holding';
    if (source === 'follow') this.bpm = foldBpm(this.bpm);
  }
  private currentBeats(t: number): number { return this.source === 'midi' ? this.midi.base + this.midiPosition(t) : this.beatsAt(t); }
  /** Beats since MIDI Start, moving on between ticks. Just short of the next tick, so a beat never starts before its own tick. */
  private midiPosition(t: number): number {
    const { running, ticks, last } = this.midi;
    return (ticks + (running ? Math.min(0.999, Math.max(0, (t - last) * this.bpm * 24 / 60)) : 0)) / 24;
  }
  /** Carries the whole count on. The place within the beat stays MIDI clock's own. */
  private countMidiFrom(beats: number): void { this.midi.base = Math.round(beats - this.midi.ticks / 24); }
  /** A new tempo from the last moment the clock was read, so the beat count carries on without a jump. */
  setBpm(bpm: number): void {
    if (!Number.isFinite(bpm)) return;
    if (this.anchor) this.moveTo(this.lastT, this.beatsAt(this.lastT));
    this.bpm = Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, bpm));
  }
  private lastT = 0;
  private beatsAt(t: number): number {
    if (!this.anchor) return 0;
    const since = t - this.anchor.t;
    return this.anchor.beats + since * this.bpm / 60 + this.slew.beats * Math.min(1, Math.max(0, since / this.slew.seconds));
  }
  private moveTo(t: number, beats: number, slew = 0): void {
    this.anchor = { t, beats };
    this.slew = { beats: slew, seconds: Math.max(0.5, Math.abs(slew) * 60 / (this.bpm * FOLLOW.slew)) };
  }
  /** Starts a beat at time t, keeping the count. */
  private downbeat(t: number): void { this.moveTo(t, this.anchor ? Math.round(this.beatsAt(t)) : 0); this.lastT = t; }

  /** A tap (seconds). Four taps set the tempo; each tap starts a beat. */
  tap(t: number): void {
    if (this.taps.length && t - this.taps[this.taps.length - 1] > TAP_RESET) this.taps = [];
    this.taps.push(t);
    if (this.taps.length > 4) this.taps.shift();
    if (this.taps.length >= 2) {
      const gaps = this.taps.slice(1).map((x, i) => x - this.taps[i]);
      const bpm = 60 / (gaps.reduce((a, b) => a + b, 0) / gaps.length);
      // Keep the count running: re-anchor at the old tempo, then change it.
      this.downbeat(t);
      this.setBpm(bpm);
    } else this.downbeat(t);
  }

  /**
   * News of the music's beat (tracker.ts): its tempo and the time of one of its beats. While it is sure the clock takes the
   * tempo and runs a little fast or slow until it is on the beat. Unsure, the clock counts on as it was.
   */
  track(t: number, music: { bpm: number; at: number; locked: boolean }): void {
    const f = this.follow, before = f.last;
    if (before) {
      // Another tempo is another track, and the beat moving by half is the tracker putting itself right: the operator's corrections were for the old one.
      if (Math.abs(music.bpm / before.bpm - 1) > 0.04) { f.times = 1; f.half = false; }
      else if (Math.abs(offBeat((music.at - before.at) * music.bpm / 60)) > 0.25) f.half = false;
    }
    f.last = { t, bpm: music.bpm, at: music.at };
    if (this.hearing === null) return;
    f.state = music.locked ? 'locked' : 'holding';
    if (!music.locked) return;
    const beats = this.beatsAt(t);
    this.bpm = music.bpm * f.times;
    this.moveTo(t, beats, this.offMusic(t, beats));
    this.lastT = Math.max(this.lastT, t);
  }
  /** How many beats this count is behind the music, with the operator's corrections. At half the music's tempo, either of its beats will do. */
  private offMusic(t: number, beats: number): number {
    const { last, times, half } = this.follow;
    return last ? offBeat((t - last.at) * last.bpm * times / 60 + (half ? 0.5 : 0) - beats, Math.min(1, times)) : 0;
  }
  /** Nothing is known of the beat any more: another sound input. The clock counts on. */
  forgetMusic(): void { this.follow.last = null; if (this.follow.state === 'locked') this.follow.state = 'holding'; }
  /** Twice or half as fast, the beat staying where it is. Following the music it stays so until the tempo of the music changes. */
  scaleTempo(by: 2 | 0.5): void {
    const bpm = this.bpm * by;
    if (this.source === 'midi' || bpm < BPM_RANGE.min || bpm > BPM_RANGE.max) return;
    this.setBpm(bpm);
    if (this.hearing && this.follow.last) this.follow.times *= by;
  }
  /**
   * A show whose saved source is MIDI clock. MIDI clock leads it only while it is running and ticking: stopped, or silent
   * for MIDI_SILENT_S, the show follows the music (or keeps a tapped tempo), and it leads again when it runs. Tap hands
   * the show to the operator; Follow, with MIDI clock running, hands it back. `operator`: Tap chose the source.
   */
  private midiShow: { operator: boolean } | null = null;
  beginMidiShow(): void { this.midiShow = { operator: false }; }
  endMidiShow(): void { this.midiShow = null; }
  /** MIDI clock is running and a tick came within the last MIDI_SILENT_S. */
  private midiRunning(t: number): boolean { return this.midi.running && t - this.midi.last < MIDI_SILENT_S; }
  /** Each frame of a MIDI clock show, before the clock is read. */
  midiShowTick(t: number): void {
    const show = this.midiShow;
    if (!show) return;
    this.lastT = Math.max(this.lastT, t);
    if (!this.midiRunning(t)) {
      show.operator = false;
      if (this.source === 'midi') this.setSource('follow');
      return;
    }
    if (this.source === 'follow' && !show.operator && this.follow.state !== 'manual') this.setSource('midi');
  }
  /** For the Perform status: MIDI clock leads the show, is silent (the show follows the music), or the operator chose. */
  midiShowState(t: number): 'leading' | 'silent' | 'operator' | null {
    if (!this.midiShow) return null;
    if (this.source === 'midi') return 'leading';
    return this.midiRunning(t) ? 'operator' : 'silent';
  }
  /** During a MIDI clock show, Tap moves the show off MIDI clock, carrying the beat count on. */
  private operatorTakes(t: number): void {
    if (!this.midiShow) return;
    this.midiShow.operator = true;
    if (this.source !== 'midi') return;
    this.lastT = Math.max(this.lastT, t);
    this.setSource('follow');
  }

  /** Back to the running MIDI clock, carrying the beat count on. The tap tempo and follow state are left for next time. */
  private midiTakesBack(t: number): void {
    if (!this.midiShow) return;
    this.midiShow.operator = false;
    this.lastT = Math.max(this.lastT, t);
    this.setSource('midi');
  }

  /** A tap during a show: the clock is manual until told to follow again. Saved preferences are not touched. */
  manualTap(t: number): void {
    this.operatorTakes(t);
    if (this.source !== 'follow') return;
    this.follow.state = 'manual';
    this.tap(t);
  }
  /** Back to following the music, from the current beat and tempo. In a MIDI clock show with the clock running, back to MIDI clock instead. */
  resumeFollow(t: number): void {
    // Already led by MIDI clock, Follow has nothing to do.
    if (this.midiShow && this.midiRunning(t)) { if (this.source !== 'midi') this.midiTakesBack(t); return; }
    this.operatorTakes(t);
    if (this.source !== 'follow' || this.follow.state !== 'manual') return;
    this.moveTo(t, this.beatsAt(t));
    this.bpm = foldBpm(this.bpm);
    this.lastT = t;
    this.follow = { ...this.follow, state: 'holding', times: 1, half: false };
  }
  /** "This is the 1": the bar now starts on the nearest beat. Only the offset changes, so running loops never jump. */
  setBarStart(t: number): void {
    const beat = Math.round(this.currentBeats(t));
    this.bars = ((beat % 4) + 4) % 4;
  }
  /** Outside a show: the count starts again from 0 on this beat, and every loop and trigger that follows it with it. MIDI clock keeps its place within the beat. */
  resync(t: number): void {
    this.bars = 0;
    if (this.source === 'midi') { this.midi.base -= Math.round(this.currentBeats(t)); return; }
    // Pressed between the beats that are heard: the beat is on the other half, whatever the music seems to say.
    if (this.hearing && this.follow.last && Math.abs(this.offMusic(t, 0)) > 0.25) this.follow.half = !this.follow.half;
    this.moveTo(t, 0);
    this.lastT = t;
  }
  /** A new show starts with no correction from the last one. */
  clearBarStart(): void { this.bars = 0; }
  snapshot(t: number): { beats: number; bpm: number; state: FollowState; barOffset: number } {
    return { beats: this.currentBeats(t), bpm: this.bpm, state: this.followState, barOffset: this.bars };
  }

  /** During a show MIDI Start starts a beat and keeps the count, which scenes that move on by themselves wait for. Outside one it starts from 0. */
  midiStart(t: number): void {
    const beats = this.currentBeats(t);
    this.midi = { running: true, ticks: 0, base: 0, last: t, gaps: [] };
    if (this.midiShow) this.countMidiFrom(beats);
    if (this.source !== 'follow') this.moveTo(t, 0);
  }
  /** Continue: carries on from where Stop left it. */
  midiContinue(t: number): void { this.midi.running = true; this.midi.last = t; }
  midiStop(): void { this.midi.running = false; }
  midiTick(t: number): void {
    // Many devices send clock all the time: while stopped it does not move the beat.
    if (!this.midi.running) return;
    const gap = t - this.midi.last;
    if (gap > 0 && gap < 0.25) { this.midi.gaps.push(gap); if (this.midi.gaps.length > 48) this.midi.gaps.shift(); }
    this.midi.last = t;
    this.midi.ticks++;
    if (this.source === 'midi' && this.midi.gaps.length >= 6) {
      const mean = this.midi.gaps.reduce((a, b) => a + b, 0) / this.midi.gaps.length;
      this.bpm = Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, 60 / (mean * 24)));
    }
  }

  /** Where the clock is at time t (seconds). */
  advance(t: number): TempoState {
    if (!this.anchor) this.moveTo(t, 0);
    if (this.follow.state === 'locked' && t - (this.follow.last?.t ?? -Infinity) > UNHEARD_S) this.follow.state = 'holding';
    this.lastT = t;
    const beats = this.currentBeats(t);
    const beat = Math.floor(beats + 1e-9);
    return { bpm: this.bpm, phase: beats - beat, beat, bar: beats / 4 };
  }
}
