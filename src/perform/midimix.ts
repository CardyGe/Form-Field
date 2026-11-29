import type { MidiInput } from '../react/midi';
import { isMidimix, MIDIMIX_STRIP_CCS as STRIP_CCS } from '../react/midimix';
import type { ControlEvent } from './controls';

const MASTER_CC = 62;
const MUTE_NOTES = STRIP_CCS.map((_, strip) => 1 + strip * 3);
const SOLO_MUTE_NOTES = MUTE_NOTES.map(note => note + 1);
const ARM_NOTES = MUTE_NOTES.map(note => note + 2);
const BANK_LEFT = 25, BANK_RIGHT = 26, SOLO = 27;
const POSITION_COUNT = STRIP_CCS.length * 4 + 1;
const SEND_ALL_QUIET_MS = 100;

export const MIDIMIX_PERFORM_INPUTS = [
  ...STRIP_CCS.flatMap(first => [first, first + 1, first + 2, first + 3]), MASTER_CC,
].map(cc => `midi.cc.1.${cc}`).concat(
  [...MUTE_NOTES, ...SOLO_MUTE_NOTES, ...ARM_NOTES, BANK_LEFT, BANK_RIGHT, SOLO].map(note => `midi.note.1.${note}`),
);

type Position = Extract<ControlEvent, { hardware?: boolean }>;
type Button = Extract<ControlEvent, { down: boolean }>;

function position(cc: number, value: number): Position | undefined {
  if (cc === MASTER_CC) return { kind: 'master', value, hardware: true };
  const strip = STRIP_CCS.findIndex(first => cc >= first && cc <= first + 3);
  if (strip < 0) return;
  const offset = cc - STRIP_CCS[strip];
  if (offset === 3) return { kind: 'fader', strip, value, hardware: true };
  return { kind: 'knob', strip, knob: offset as 0 | 1 | 2, value, hardware: true };
}

function button(note: number, down: boolean): Button | undefined {
  if (note === SOLO) return { kind: 'solo', down };
  if (note === BANK_LEFT) return { kind: 'bankBack', down };
  if (note === BANK_RIGHT) return { kind: 'bankNext', down };
  const amber = MUTE_NOTES.indexOf(note), soloAmber = SOLO_MUTE_NOTES.indexOf(note);
  if (amber >= 0 || soloAmber >= 0) return { kind: 'amber', strip: Math.max(amber, soloAmber), down };
  const red = ARM_NOTES.indexOf(note);
  if (red >= 0) return { kind: 'red', strip: red, down };
}

const LED_NOTES = [...MUTE_NOTES, ...ARM_NOTES];

/** The factory MIDImix sends one burst of 33 distinct CC messages for Send All. */
export class PerformMidimix {
  private input: MIDIInput | undefined;
  private output: MIDIOutput | undefined;
  private readonly positions = new Map<number, Position>();
  private readonly pressed = new Set<string>();
  private readonly lights = new Map<number, boolean>();
  private quiet: ReturnType<typeof setTimeout> | undefined;
  private playing = false;
  private readonly dispose: (() => void)[];

  constructor(
    private readonly midi: Pick<MidiInput, 'inputs' | 'outputs' | 'retain' | 'listen' | 'watchPorts'>,
    private readonly onConnection: (connected: boolean) => void,
    private readonly onControls: (events: readonly ControlEvent[]) => void,
  ) {
    const release = midi.retain();
    this.dispose = [
      midi.listen((bytes, input) => { if (this.playing && input === this.input) this.receive(bytes); }),
      midi.watchPorts(() => this.updatePorts()),
      release,
    ];
  }

  get connected(): boolean { return this.input !== undefined; }

  setPlaying(playing: boolean): void {
    if (playing === this.playing) return;
    this.playing = playing;
    this.clearInput();
    if (!playing) this.setLights([], []);
  }

  close(): void {
    this.setPlaying(false);
    for (const dispose of this.dispose) dispose();
  }

  setLights(amber: readonly boolean[], red: readonly boolean[]): void {
    const output = this.output;
    if (!output) return;
    const desired = [...MUTE_NOTES.map((_, strip) => !!amber[strip]), ...ARM_NOTES.map((_, strip) => !!red[strip])];
    for (const [index, note] of LED_NOTES.entries()) {
      if (this.lights.get(note) === desired[index]) continue;
      try {
        output.send([0x90, note, desired[index] ? 127 : 0]);
        this.lights.set(note, desired[index]);
      } catch {
        // The output can disappear before Web MIDI delivers its state change.
        break;
      }
    }
  }

  private updatePorts(): void {
    const { inputs, outputs } = this.midi;
    const input = this.input && inputs.includes(this.input) ? this.input : inputs.find(isMidimix);
    const output = input && outputs.find(isMidimix);
    if (output !== this.output) {
      this.output = output;
      this.lights.clear();
    }
    if (input === this.input) return;
    const hadInput = this.connected;
    this.input = input;
    this.clearInput();
    if (hadInput) this.onConnection(false);
    if (input) this.onConnection(true);
  }

  private clearInput(): void {
    this.pressed.clear();
    clearTimeout(this.quiet);
    this.positions.clear();
  }

  private receive(data: Uint8Array): void {
    if (data.length !== 3) return;
    const [status, number, value] = data;
    if (status === 0xb0) {
      const event = position(number, value / 127);
      if (!event) return;
      this.onControls([event]);
      this.positions.set(number, event);
      clearTimeout(this.quiet);
      this.quiet = setTimeout(() => {
        if (this.positions.size === POSITION_COUNT) {
          this.onControls([{ kind: 'sendAllStart' }, ...this.positions.values(), { kind: 'sendAllEnd' }]);
        }
        this.positions.clear();
      }, SEND_ALL_QUIET_MS);
      return;
    }
    if (status !== 0x90 && status !== 0x80) return;
    const event = button(number, status === 0x90 && value > 0);
    if (!event) return;
    const key = 'strip' in event ? `${event.kind}:${event.strip}` : event.kind;
    if (event.down === this.pressed.has(key)) return;
    if (event.down) this.pressed.add(key); else this.pressed.delete(key);
    this.onControls([event]);
  }
}
