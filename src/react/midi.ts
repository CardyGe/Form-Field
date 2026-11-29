/**
 * MIDI input (Web MIDI, never system-exclusive): control changes and notes become signals; clock, start and stop drive
 * the tempo clock. learn() hands the next control or note that moves to a callback. inject() feeds bytes in, for checks.
 */
import type { Signals } from './signals';
import { isMidimix } from './midimix';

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
          input.onmidimessage = null;
        }
        for (const input of connected) {
          if (this.wired.has(input)) continue;
          this.wired.add(input);
          input.onmidimessage = e => {
            if (!e.data) return;
            // Fed alone, only the MIDImix plays: another controller (or its clock) stays out until MIDI is switched on.
            if (this.enabled || (this.feeders && isMidimix(input))) this.receive(e.data, performance.now() / 1000);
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
    this.closeIfUnused();
  }

  private closeIfUnused(): void {
    if (this.enabled || this.users) return;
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

  private receive(data: Uint8Array, t: number): void {
    const [status, a = 0, b = 0] = data;
    this.lastMessage = performance.now();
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
    // Learning takes a control as soon as it moves, a note only when it goes on.
    if (this.learning && (kind === 0xb0 || (kind === 0x90 && b > 0))) { const take = this.learning; this.learning = null; take(name); }
  }
}
