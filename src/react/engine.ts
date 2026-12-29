/**
 * The reactivity engine, one per studio window: the sound input, MIDI, the beat and the tempo clock, read once a frame
 * into signals for Map and Live. It runs only while something listens. Device choices belong to this Mac and are kept
 * in the window's own storage.
 */
import { AutoGain, SpectrumGain } from './features';
import { HitDetector, PULSE_DECAY } from './beat';
import { BeatTracker } from './tracker';
import type { Hop } from './onsets';
import { TempoClock, type SavedTempoSource } from './tempo';
import { AudioInput, COMPUTER, TEST_TONE, type AudioStatus } from './audio';
import { MidiInput, type MidiStatus } from './midi';
import { TEMPO_PULSES, type Signals } from './signals';

export interface ReactPrefs { audioDevice: string | null; midi: boolean; tempo: SavedTempoSource; bpm: number; /** Milliseconds the beat of the music comes early, for a slow projector or wireless sound. */ lead: number; /** What `beat.*` is: the kicks heard, or every beat of the tempo. */ beats: 'sound' | 'tempo' }
export const LEAD_MS = 250;
const PREFS_KEY = 'reactivity';
const DEFAULT_PREFS: ReactPrefs = { audioDevice: null, midi: false, tempo: 'beat', bpm: 120, lead: 0, beats: 'sound' };

export function loadPrefs(): ReactPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null') as Partial<ReactPrefs> | null;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    return {
      audioDevice: typeof raw.audioDevice === 'string' ? raw.audioDevice : null,
      midi: raw.midi === true || raw.tempo === 'midi',
      tempo: (['beat', 'tap', 'midi', 'fixed'] as const).includes(raw.tempo as SavedTempoSource) ? raw.tempo as SavedTempoSource : 'beat',
      bpm: typeof raw.bpm === 'number' && Number.isFinite(raw.bpm) ? raw.bpm : 120,
      lead: typeof raw.lead === 'number' && Number.isFinite(raw.lead) ? Math.max(-LEAD_MS, Math.min(LEAD_MS, raw.lead)) : 0,
      beats: raw.beats === 'tempo' ? 'tempo' : 'sound',
    };
  } catch { return { ...DEFAULT_PREFS }; }
}

/** Beats since the last multiple of `every`. */
const beatsInto = (beats: number, every: number): number => beats - Math.floor(beats / every) * every;
/** Kicks, snares and hats, counted from the onsets. */
export class Hits {
  readonly kick = new HitDetector(0.2);
  readonly snare = new HitDetector(0.15, 0.6);
  readonly hat = new HitDetector(0.08);
  hear(hop: Hop): void {
    this.kick.update(hop.low, hop.t);
    // In the middle and the highs at once: a kick's click is not in the highs, a hat hardly in the middle.
    this.snare.update(hop.mid * Math.min(1, hop.high * 2), hop.t);
    this.hat.update(hop.high, hop.t);
  }
}

export class ReactivityEngine {
  readonly audio = new AudioInput();
  readonly tempo = new TempoClock();
  readonly midi = new MidiInput(this.tempo);
  prefs: ReactPrefs = loadPrefs();
  signals: Signals = {};
  /** A rehearsal ended because its file could not be read. Kept until the Perform screen has said so. */
  rehearsalFault = false;
  private readonly gains = { bass: new AutoGain(), mids: new AutoGain(), highs: new AutoGain(), level: new AutoGain() };
  private readonly spectrum = new SpectrumGain();
  private tracker = new BeatTracker();
  private hits = new Hits();
  private listeners = new Set<(signals: Signals) => void>();
  private changes = new Set<() => void>();
  private raf = 0;
  private stopping: ReturnType<typeof setTimeout> | undefined;
  private last = 0;

  constructor() {
    this.tempo.setSource(this.prefs.tempo);
    this.tempo.setBpm(this.prefs.bpm);
    this.audio.onStatus = () => this.changed();
    this.audio.onFileLost = () => void this.fileLost();
    this.audio.onFileResumed = () => this.forgetOnsets();
    this.midi.onStatus = () => this.changed();
  }

  /** Called with fresh signals every frame while subscribed. Returns the unsubscribe. */
  subscribe(listener: (signals: Signals) => void): () => void {
    this.listeners.add(listener);
    clearTimeout(this.stopping);
    if (this.listeners.size === 1) {
      navigator.mediaDevices?.addEventListener('devicechange', this.retryAudio);
      void this.retryAudio();
      cancelAnimationFrame(this.raf);
      this.run();
      if (this.audio.status.state === 'off') void this.applyAudio();
    }
    // With nothing listening the device is let go, so the Mac's microphone light goes out: a second later, so a screen
    // that re-subscribes (a panel opening, a new link) keeps the device and its smoothing.
    return () => {
      if (!this.listeners.delete(listener) || this.listeners.size) return;
      cancelAnimationFrame(this.raf);
      navigator.mediaDevices?.removeEventListener('devicechange', this.retryAudio);
      // A rehearsal is playing to the speakers, so it carries on between sections.
      this.stopping = setTimeout(() => { if (!this.listeners.size && !this.audio.rehearsal) this.audio.stop(); }, 1000);
    };
  }
  /** Whether something is subscribed, so the signals are fresh. Readers that must never keep the engine running ask this. */
  get listening(): boolean { return this.listeners.size > 0; }
  /** Told when devices, status or preferences change (for the panel). */
  onChange(listener: () => void): () => void { this.changes.add(listener); return () => this.changes.delete(listener); }
  private changed(): void { for (const c of this.changes) c(); }

  setPrefs(change: Partial<ReactPrefs>): void {
    if (change.tempo === 'midi') change = { ...change, midi: true };
    this.prefs = { ...this.prefs, ...change };
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs)); } catch { /* kept for this session */ }
    // During a show the clock stays with the show; a saved change takes effect when it ends.
    if (change.tempo && !this.show) this.tempo.setSource(change.tempo);
    if (change.bpm !== undefined && !this.show) this.tempo.setBpm(change.bpm);
    if ('audioDevice' in change) void this.applyAudio();
    if ('midi' in change) { if (this.prefs.midi) void this.midi.start(); else this.midi.stop(); }
    this.changed();
  }

  /**
   * Starts what the preferences ask for. The sound input opens only for a listener (subscribe opens it for the first one),
   * so starting the engine for a tap or a typed tempo never opens the microphone on its own.
   */
  async begin(allowMicrophone: () => Promise<'granted' | 'refused'>): Promise<void> {
    this.allow = allowMicrophone;
    if (this.listeners.size) await this.applyAudio();
    if (this.prefs.midi) await this.midi.start();
  }
  /** Retry only a disconnected saved input, while someone needs sound. Never retry a permission refusal. */
  private retryAudio = async (): Promise<void> => {
    const id = this.prefs.audioDevice;
    if (!this.listeners.size || id === null || !['lost', 'missing'].includes(this.audio.status.state)) return;
    // It worked before, so macOS does not ask again: other speakers or a projector were plugged in.
    if (id === COMPUTER) return this.applyAudio();
    try {
      const devices = await navigator.mediaDevices?.enumerateDevices();
      if (this.listeners.size && this.prefs.audioDevice === id && ['lost', 'missing'].includes(this.audio.status.state)
        && devices?.some(d => d.kind === 'audioinput' && (!id || d.deviceId === id))) await this.applyAudio();
    } catch { /* Keep the existing status until the device becomes available. */ }
  };
  private allow: () => Promise<'granted' | 'refused'> = async () => 'refused';
  private async applyAudio(): Promise<void> {
    // A device chosen during a rehearsal is saved as usual and takes over when the rehearsal stops.
    if (this.audio.rehearsal) return;
    this.forgetOnsets();
    if (this.prefs.audioDevice === null) this.audio.stop();
    else await this.audio.start(this.prefs.audioDevice, this.allow);
  }

  /** Plays a recorded mix in place of the input, or with null stops it and goes back to the chosen input. Writes no preferences. */
  async rehearse(file: Blob | null): Promise<void> {
    if (file) { if (await this.audio.startFile(file)) this.forgetOnsets(); return; }
    this.audio.cancelFile();
    await this.leaveRehearsal();
  }
  /** The mix stopped being readable, such as a drive unplugged. A newer mix still loading is left to take over. */
  private async fileLost(): Promise<void> {
    await this.leaveRehearsal();
    this.rehearsalFault = true;
    this.changed();
  }
  private async leaveRehearsal(): Promise<void> {
    if (!this.audio.rehearsal) return;
    this.audio.stop();
    this.forgetOnsets();
    // With nothing listening the device stays closed, and the next listener opens it.
    if (this.listeners.size) await this.applyAudio();
  }

  /** A different sound: the last one's onsets must not suggest its tempo. The beat count carries on. */
  private forgetOnsets(): void {
    const { kick, snare, hat } = this.hits;
    this.hits = new Hits();
    this.hits.kick.count = kick.count; this.hits.snare.count = snare.count; this.hits.hat.count = hat.count;
    this.tracker = new BeatTracker();
    this.tempo.forgetMusic();
  }

  tap(): void {
    if (this.show) { this.showTap(); return; }
    this.tempo.tap(performance.now() / 1000);
    if (this.prefs.tempo !== 'tap') this.setPrefs({ tempo: 'tap' });
  }

  /** ×2 or ÷2, for music read at half or double its tempo. */
  scaleTempo(by: 2 | 0.5): void {
    this.tempo.scaleTempo(by);
    if (!this.show && this.prefs.tempo === 'fixed') this.setPrefs({ bpm: this.tempo.bpm });
  }

  /** The tempo before the show, while one is running. None of the show controls write preferences. */
  private show: { bpm: number } | null = null;
  /**
   * A show follows the music, unless the saved source is MIDI clock: that leads while it runs, and when it is stopped
   * or silent the show follows the music until it runs again (see TempoClock.midiShowTick).
   */
  beginShowClock(): void {
    if (this.show) return;
    this.show = { bpm: this.tempo.bpm };
    this.tempo.clearBarStart();
    if (this.prefs.tempo === 'midi') this.tempo.beginMidiShow();
    else this.tempo.setSource('follow');
  }
  /** Back to the saved source and its tempo. The beat count carries on. */
  endShowClock(): void {
    if (!this.show) return;
    const { bpm } = this.show;
    this.show = null;
    this.tempo.endMidiShow();
    this.tempo.setSource(this.prefs.tempo);
    if (this.prefs.tempo !== 'midi') this.tempo.setBpm(this.prefs.tempo === 'fixed' ? this.prefs.bpm : bpm);
  }
  showTap(): void { this.tempo.manualTap(performance.now() / 1000); }
  followAgain(): void { this.tempo.resumeFollow(performance.now() / 1000); }
  /** The bar starts on this beat. A running show moves only its bar line, so its launches move and what plays never jumps. */
  setBarStart(): void { const t = performance.now() / 1000; if (this.show) this.tempo.setBarStart(t); else this.tempo.resync(t); }
  /** During a MIDI clock show: whether MIDI clock leads, is silent, or Tap or Follow took over. Null otherwise. */
  showMidiClock(): 'leading' | 'silent' | 'operator' | null { return this.tempo.midiShowState(this.last); }

  private run(): void {
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.signals = this.read(now);
      for (const l of this.listeners) l(this.signals);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** One frame's signals. */
  read(nowMs: number): Signals {
    const t = nowMs / 1000, dt = this.last ? Math.min(0.1, t - this.last) : 1 / 60;
    this.last = t;
    const out: Signals = {};
    const sound = this.audio.read();
    if (sound) {
      out['audio.bass'] = this.gains.bass.update(sound.bass, dt);
      out['audio.mids'] = this.gains.mids.update(sound.mids, dt);
      out['audio.highs'] = this.gains.highs.update(sound.highs, dt);
      out['audio.level'] = this.gains.level.update(sound.level, dt);
      this.spectrum.update(sound.spectrum, dt).forEach((v, i) => { out[`audio.band.${i}`] = v; });
      for (const hop of this.audio.takeHops()) {
        this.hits.hear(hop);
        const music = this.tracker.push(hop);
        if (music) this.tempo.track(t, { ...music, at: music.at - this.prefs.lead / 1000 });
      }
      for (const [name, hits] of Object.entries({ ...this.hits })) { out[`${name}.pulse`] = hits.pulse(t); out[`${name}.count`] = hits.count; }
    }
    this.tempo.midiShowTick(t);
    const clock = this.tempo.advance(t);
    // The beat every look bounces to: the kicks heard, or the tempo.
    if (this.prefs.beats === 'tempo') { out['beat.pulse'] = Math.exp(-clock.phase * 60 / clock.bpm / PULSE_DECAY); out['beat.count'] = clock.beat; }
    else if (sound) { out['beat.pulse'] = out['kick.pulse']; out['beat.count'] = out['kick.count']; }
    for (const [name, quarters] of TEMPO_PULSES) out[name] = Math.exp(-beatsInto(clock.beat + clock.phase - this.tempo.barOffset, quarters / 4) * 60 / clock.bpm / PULSE_DECAY);
    out['tempo.phase'] = clock.phase; out['tempo.beat'] = clock.beat; out['tempo.bpm'] = clock.bpm; out['tempo.start'] = this.tempo.barOffset;
    Object.assign(out, this.midi.values);
    return out;
  }
}

let engine: ReactivityEngine | null = null;
let started = false;

function windowEngine(): ReactivityEngine {
  if (engine) return engine;
  engine = new ReactivityEngine();
  // For scripted checks: a test beat in place of a device, and MIDI bytes as if a controller sent them.
  const e = engine;
  window.__studioTest = { ...window.__studioTest, react: { testBeat: (on: boolean) => e.setPrefs({ audioDevice: on ? TEST_TONE : null }), midi: (bytes: number[]) => e.midi.inject(bytes), signals: () => e.signals, audio: () => e.audio.status, listening: () => e.listening, mixElement: () => e.audio.fileElement, audioDevice: (id: string) => e.setPrefs({ audioDevice: id }) } };
  return engine;
}

/** Inspect the controller without opening the audio input. */
export const studioMidi = (): MidiInput => windowEngine().midi;
export const reactivityIfStarted = (): ReactivityEngine | null => started ? engine : null;

/** The one engine for this window, with saved sound and MIDI preferences applied. */
export function reactivity(): ReactivityEngine {
  const current = windowEngine();
  if (!started) {
    started = true;
    void current.begin(() => window.studio?.live?.microphoneAccess?.() ?? Promise.resolve('granted'));
  }
  return current;
}

export type { AudioStatus, MidiStatus };
