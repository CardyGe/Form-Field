/**
 * MIDI input (Web MIDI, never system-exclusive): control changes and notes become signals; clock, start and stop drive
 * the tempo clock. learn() hands the next control or note that moves to a callback. inject() feeds bytes in, for checks.
 */
import type { Signals } from './signals';
import { isMidimix } from './midimix';
import { MIDI_SILENT_S } from './tempo';

export type MidiStatus = { state: 'off' } | { state: 'on'; devices: string[] } | { state: 'unavailable'; reason: string };
export interface MidiClockSink { midiTick(t: number): void; midiStart(t: number): void; midiContinue(t: number): void; midiStop(): void }
type MidiMessage = (data: Uint8Array, input: MIDIInput) => void;

export class MidiInput {
  status: MidiStatus = { state: 'off' };
  onStatus: (status: MidiStatus) => void = () => {};
  /** The last value of every control and note, by signal name. */
  readonly values: Signals = {};
  /** When the last message arrived (performance.now ms), for an activity light. */
  lastMessage = 0;
  private access: MIDIAccess | null = null;
  private learning: ((signal: string) => void) | null = null;
  private readonly wired = new Set<MIDIInput>();
  private readonly messages = new Set<MidiMessage>();
  private readonly portChanges = new Set<() => void>();
  private enabled = false;
  private users = 0;
  /** Users that play looks from the MIDImix, so its messages become signals even with the MIDI preference off. */
  private feeders = 0;
  /** The port whose clock is used, when it last sent one (seconds), and whether it is started. */
  private clockPort: { input: MIDIInput | undefined; at: number; running: boolean } | null = null;
  /** The notes each port holds down. */
  private readonly heldNotes = new Map<MIDIInput | undefined, Set<string>>();

  constructor(private readonly clock: MidiClockSink) {}

  private starting: Promise<void> | null = null;
  start(): Promise<void> {
    this.enabled = true;
    return this.connect();
  }

  /** Keep the ports open for a dedicated controller without changing the saved MIDI preference. */
  retain(): () => void {
    this.users++;
    void this.connect();
    return () => { this.users--; this.closeIfUnused(); };
  }

  /** Like retain(), and the MIDImix's messages also become signals (Morphogen is played from it with no links set up). */
  feed(): () => void {
    this.feeders++;
    const release = this.retain();
    let released = false;
    return () => { if (released) return; released = true; this.feeders--; release(); };
  }

  get inputs(): MIDIInput[] { return [...this.wired]; }
  get outputs(): MIDIOutput[] { return [...(this.access?.outputs.values() ?? [])].filter(p => p.state === 'connected'); }

  listen(listener: MidiMessage): () => void {
    this.messages.add(listener);
    return () => { this.messages.delete(listener); };
  }

  watchPorts(listener: () => void): () => void {
    this.portChanges.add(listener);
    listener();
    return () => { this.portChanges.delete(listener); };
  }

  private connect(): Promise<void> {
    if (this.access) return Promise.resolve();
    // One request at a time: two would hear every message twice (and double the clock).
    this.starting ??= this.open().finally(() => { this.starting = null; });
    return this.starting;
  }

  private async open(): Promise<void> {
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      if (!this.enabled && !this.users) return;
      this.access = access;
      const wire = () => {
        const connected = new Set([...access.inputs.values()].filter(input => input.state === 'connected'));
        for (const input of this.wired) {
          if (connected.has(input)) continue;
          this.wired.delete(input);
          this.releaseNotes(input);
          if (this.clockPort?.input === input) this.clockPort = null;
          input.onmidimessage = null;
        }
        for (const input of connected) {
          if (this.wired.has(input)) continue;
          this.wired.add(input);
          input.onmidimessage = e => {
            if (!e.data) return;
            // Fed alone, only the MIDImix plays: another controller (or its clock) stays out until MIDI is switched on.
            // Timed as it reached the Mac: a busy moment here hands over late what came on time.
            if (this.enabled || (this.feeders && isMidimix(input))) this.receive(e.data, Math.min(performance.now(), e.timeStamp || Infinity) / 1000, input);
            for (const listen of this.messages) listen(e.data, input);
          };
        }
        this.report({ state: 'on', devices: [...connected].map(i => i.name ?? 'MIDI input') });
      };
      access.onstatechange = wire;
      wire();
    } catch (error) {
      if (this.enabled || this.users) this.report({ state: 'unavailable', reason: String((error as Error)?.message ?? error) });
    }
  }

  stop(): void {
    this.enabled = false;
    this.clockPort = null;
    for (const input of [...this.heldNotes.keys()]) this.releaseNotes(input);
    this.closeIfUnused();
  }

  /** A note still down as its port goes will never send its note off. */
  private releaseNotes(input: MIDIInput | undefined): void {
    for (const name of this.heldNotes.get(input) ?? []) this.values[name] = 0;
    this.heldNotes.delete(input);
  }

  private closeIfUnused(): void {
    if (this.enabled || this.users) return;
    for (const input of [...this.heldNotes.keys()]) this.releaseNotes(input);
    if (this.access) this.access.onstatechange = null;
    for (const input of this.wired) input.onmidimessage = null;
    this.wired.clear();
    this.access = null;
    this.report({ state: 'off' });
  }

  private report(status: MidiStatus): void {
    this.status = status;
    this.onStatus(this.status);
    for (const listener of this.portChanges) listener();
  }

  /** The next control or note that moves goes to `callback` instead of only to the signals. Null stops learning. */
  learn(callback: ((signal: string) => void) | null): void { this.learning = callback; }

  /** For checks: as if these bytes had arrived. */
  inject(bytes: number[]): void { this.receive(Uint8Array.from(bytes), performance.now() / 1000); }

  /**
   * One port's clock at a time: gear that sends it on two ports would double the tempo. The first to send keeps it until it
   * is silent, or until another port is started while this one is stopped.
   */
  private leadsClock(status: number, t: number, input: MIDIInput | undefined): boolean {
    const port = this.clockPort, start = status === 0xfa || status === 0xfb;
    if (port && port.input !== input && t - port.at < MIDI_SILENT_S && (port.running || !start)) return false;
    this.clockPort = { input, at: t, running: start || (status !== 0xfc && port !== null && port.input === input && port.running) };
    return true;
  }

  private receive(data: Uint8Array, t: number, input?: MIDIInput): void {
    const [status, a = 0, b = 0] = data;
    this.lastMessage = performance.now();
    if ([0xf8, 0xfa, 0xfb, 0xfc].includes(status) && !this.leadsClock(status, t, input)) return;
    if (status === 0xf8) { this.clock.midiTick(t); return; }
    if (status === 0xfa) { this.clock.midiStart(t); return; }
    if (status === 0xfb) { this.clock.midiContinue(t); return; }
    if (status === 0xfc) { this.clock.midiStop(); return; }
    const kind = status & 0xf0, channel = (status & 0x0f) + 1;
    let name: string | null = null, value = 0;
    if (kind === 0xb0) { name = `midi.cc.${channel}.${a}`; value = b / 127; }
    else if (kind === 0x90) { name = `midi.note.${channel}.${a}`; value = b / 127; }
    else if (kind === 0x80) { name = `midi.note.${channel}.${a}`; value = 0; }
    if (!name) return;
    this.values[name] = value;
    if (kind !== 0xb0) {
      const held = this.heldNotes.get(input) ?? new Set<string>();
      if (value > 0) held.add(name); else held.delete(name);
      this.heldNotes.set(input, held);
    }
    // Learning takes a control as soon as it moves, a note only when it goes on.
    if (this.learning && (kind === 0xb0 || (kind === 0x90 && b > 0))) { const take = this.learning; this.learning = null; take(name); }
  }
}
