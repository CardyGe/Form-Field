/**
 * The mixer as the whole app sees it, Mix screen or not: what is on each deck, where the hands stand, and the projector window.
 * It lives as long as the window does, so a mix plays on while the operator is in Create. What is on the decks is saved as it
 * changes; where the hands stand never is, so the app always opens on deck 1 with the effects let go.
 */
import { hasLayerLinks } from '../core/layer-links';
import { createLayer, validateProject } from '../core/project';
import { effectsDefinitions, effectsLayer, effectsProject, keepEffects, readEffects, type LiveEffects } from '../live/effects';
import { heardSignals } from '../live/heard';
import { chooseDisplay } from '../live/settings';
import { presetComposition } from '../map/editor';
import { listensToMusic } from '../meridian/panel';
import { performService } from '../perform/service';
import { reactivity, reactivityIfStarted } from '../react/engine';
import { usesTileLightAudio } from '../react/tile-light';
import { usesTunnelAudio } from '../react/tunnel-audio';
import { addFinishEffect, FINISH_EFFECTS, finishAmount, finishEffectOn, finishRackEffects } from '../ui/finish-rack';
import { HEALTHY, outputHealth, type OutputHealth } from '../ui/shell/status-store';
import type { Signals } from '../react/signals';
import type { Layer, MixPlay, MixReport, Project } from '../shared/types';
import { BLENDS, HANDS, LENGTHS, freeSide, glideAt, startGlide, unit, type BlendStyle, type Glide, type Hands, type Side } from './mix';

/** What is kept from one day to the next. */
export interface MixSet {
  decks: readonly [Project | null, Project | null];
  /** The effects over both decks. */
  effects: LiveEffects;
  style: BlendStyle; /** The effects come and go with the fader. */ follow: boolean;
  /** Beats a timed move lasts. */ length: number;
  quality: 1080 | 720; display: number | null;
}
export type Part = Side | 'master';
export interface MixState {
  set: MixSet; loaded: boolean;
  /** Whose devices are in the rack, and which layer of each deck. */
  part: Part; layers: readonly [number, number];
  open: boolean; blackout: boolean; guard: boolean; fps: number; health: OutputHealth;
  displays: { id: number; label: string; primary: boolean }[];
  /** Why a deck could not take its look. */ failed: readonly [string | null, string | null];
  canUndo: boolean; canRedo: boolean;
}
interface Step { decks: MixSet['decks']; effects: LiveEffects; style: BlendStyle; layers: readonly [number, number] }

const FIRST = ['medusa-bloom', 'eye-amber'] as const, STEPS = 60, SAVE_AFTER_MS = 500;
/** The master effects recolour with these. */
const PALETTE = createLayer('graphic').palette;

/** A deck's own copy of a look, so changing it never changes where it came from. */
const own = (project: Project): Project => ({ ...structuredClone(project), id: crypto.randomUUID() });
export const presetDeck = (id: string): Project | null => presetComposition(id, crypto.getRandomValues(new Uint32Array(1))[0] % 1000);
export const masterLayer = (effects: LiveEffects): Layer => effectsLayer(effects, PALETTE);
/** An effect at the amount it is usually worn at. */
function worn(layer: Layer, id: string): Layer {
  const effect = FINISH_EFFECTS.find(e => e.id === id), amount = effect && finishAmount(effect);
  if (!effect) return layer;
  const added = addFinishEffect(layer, effect, effectsDefinitions(layer));
  return amount ? { ...added, params: { ...added.params, [amount.key]: amount.usual } } : added;
}
export function firstSet(): MixSet {
  // Strong enough to run the two together, so the first Take hold shows what it is for.
  const liquid = worn(masterLayer({ params: {}, on: 'all' }), 'liquid');
  return { decks: [presetDeck(FIRST[0]), presetDeck(FIRST[1])], effects: keepEffects({ ...liquid, params: { ...liquid.params, liquidAmount: .5 } }, 'all')!, style: 'blend', follow: false, length: 8, quality: 1080, display: null };
}
/** A saved set. `damaged`: something in it could not be read, so the file is worth keeping. */
export function readSet(raw: unknown): { set: MixSet; damaged: boolean } {
  const first = firstSet(), v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
  if (!v) return { set: first, damaged: raw !== null && raw !== undefined };
  let damaged = !Array.isArray(v.decks);
  const deck = (value: unknown): Project | null => { if (value === null || value === undefined) return null; try { return validateProject(value); } catch { damaged = true; return null; } };
  const saved = Array.isArray(v.decks) ? v.decks : [], decks = [deck(saved[0]), deck(saved[1])] as const;
  return { damaged: damaged || saved.length > 2, set: {
    decks, effects: readEffects(v.effects), follow: v.follow === true,
    style: typeof v.style === 'string' && Object.hasOwn(BLENDS, v.style) ? v.style as BlendStyle : first.style,
    length: LENGTHS.find(n => n === v.length) ?? first.length, quality: v.quality === 720 ? 720 : 1080,
    display: typeof v.display === 'number' ? v.display : null } };
}

const hears = (project: Project | null): boolean => !!project && (hasLayerLinks(project) || project.layers.some(l => l.visible && (l.kind === 'scope' && l.params.scopeMode === 1 || listensToMusic(l) || usesTileLightAudio(l) || usesTunnelAudio(l))));

export class MixSession {
  private state: MixState = { set: firstSet(), loaded: false, part: 0, layers: [0, 0], open: false, blackout: false, guard: false, fps: 0, health: HEALTHY, displays: [], failed: [null, null], canUndo: false, canRedo: false };
  private at: Hands = HANDS;
  private glides: { fader?: Glide; grip?: Glide } = {};
  private frame = 0;
  private readonly listeners = new Set<() => void>();
  private readonly handListeners = new Set<() => void>();
  private past: Step[] = []; private future: Step[] = []; private merged: string | null = null;
  private saving: ReturnType<typeof setTimeout> | null = null;
  private stopHearing: (() => void) | null = null;
  private shown = false;
  /** The sound and the tempo now, as the pictures take them. */
  signals: Signals = {};
  /** Where each deck is in its loop, so a picture carries on when it moves to the projector and back. */
  phases: [number, number] = [0, 0];
  private masterMade: { effects: LiveEffects; project: Project } | null = null;

  // ---- reading ----
  get = (): MixState => this.state;
  hands = (): Hands => this.at;
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  /** Told on every move of a hand or a timed move: many times a second. */
  onHands = (listener: () => void): (() => void) => { this.handListeners.add(listener); return () => { this.handListeners.delete(listener); }; };
  /** Which end the fader is at, or on its way to. */
  heading = (): Side => (this.glides.fader?.to ?? this.at.fader) >= .5 ? 1 : 0;
  /** The effects have hold, or are taking it. */
  holding = (): boolean => (this.glides.grip?.to ?? this.at.grip) > 0;
  gliding = (): boolean => !!this.glides.fader;
  get master(): Project { const { effects } = this.state.set; if (this.masterMade?.effects !== effects) this.masterMade = { effects, project: effectsProject(effects, PALETTE) }; return this.masterMade.project; }
  get play(): MixPlay { return { hands: this.at, style: this.state.set.style, follow: this.state.set.follow }; }
  get external(): boolean { return this.signals['tempo.external'] === 1; }

  private change(next: Partial<MixState>): void {
    const before = this.state;
    this.state = { ...before, ...next, canUndo: this.past.length > 0, canRedo: this.future.length > 0 };
    if (before.set !== this.state.set) {
      const { set } = this.state;
      for (const side of [0, 1] as const) if (set.decks[side] !== before.set.decks[side]) this.send({ type: 'deck', side, project: set.decks[side] });
      if (set.effects !== before.set.effects) this.send({ type: 'effects', project: this.master });
      if (set.style !== before.set.style || set.follow !== before.set.follow) this.send({ type: 'play', ...this.play });
      if (set.quality !== before.set.quality) this.send({ type: 'quality', height: set.quality });
      if (this.state.loaded && before.loaded) { this.saving ??= setTimeout(() => void this.save().catch(() => {}), SAVE_AFTER_MS); }
    }
    this.listen();
    for (const listener of this.listeners) listener();
  }
  private put(set: Partial<MixSet>, more: Partial<MixState> = {}): void { this.change({ set: { ...this.state.set, ...set }, ...more }); }

  // ---- what is on the decks ----
  /** One step of Undo; changes with the same `merge` are the same step. */
  private step(merge?: string): void {
    this.future = [];
    if (merge && merge === this.merged) return;
    this.merged = merge ?? null;
    const { set: { decks, effects, style }, layers } = this.state;
    this.past = [...this.past.slice(1 - STEPS), { decks, effects, style, layers }];
  }
  private back(from: Step[], to: Step[]): void {
    const step = from.pop();
    if (!step) return;
    const { set: { decks, effects, style }, layers } = this.state;
    to.push({ decks, effects, style, layers }); this.merged = null;
    this.put({ decks: step.decks, effects: step.effects, style: step.style }, { layers: step.layers });
  }
  undo = (): void => this.back(this.past, this.future);
  redo = (): void => this.back(this.future, this.past);

  /** Puts a look on a deck, the one nobody sees unless told otherwise, and brings up its devices. Null empties it. */
  load(project: Project | null, side: Side = this.free()): Side {
    this.step();
    this.setDeck(side, project && own(project), { part: side, layers: side ? [this.state.layers[0], 0] : [0, this.state.layers[1]] });
    return side;
  }
  free = (): Side => freeSide(this.at, this.state.set.style, this.state.part === 1 ? 1 : 0);
  private setDeck(side: Side, project: Project | null, more: Partial<MixState> = {}): void {
    const { decks } = this.state.set, { failed } = this.state;
    this.put({ decks: side ? [decks[0], project] : [project, decks[1]] }, { failed: side ? [failed[0], null] : [null, failed[1]], ...more });
  }
  layerOf(side: Side): Layer | null { const deck = this.state.set.decks[side]; return deck?.layers[Math.min(this.state.layers[side], deck.layers.length - 1)] ?? null; }
  editDeck(side: Side, change: (layer: Layer) => Layer, merge?: string): void {
    const deck = this.state.set.decks[side], layer = this.layerOf(side);
    if (!deck || !layer) return;
    const next = change(layer);
    if (next === layer) return;
    this.step(merge); this.setDeck(side, { ...deck, layers: deck.layers.map(l => l === layer ? next : l) });
  }
  /** False when there is no room for more effects. */
  editMaster(change: (layer: Layer) => Layer, merge?: string): boolean {
    const layer = masterLayer(this.state.set.effects), definitions = effectsDefinitions(layer), next = change(layer);
    if (next === layer) return true;
    const ready = finishRackEffects(layer, definitions).some(e => finishEffectOn(layer, e, definitions)), fresh = Object.keys(next.rack ?? {}).filter(id => !layer.rack?.[id]);
    // Let go: a new effect stands ready at its usual amount, to be heard of when they take hold. With nothing there yet, the rack works as in Create.
    const effects = keepEffects(!this.holding() && ready ? fresh.reduce((l, id) => { const e = FINISH_EFFECTS.find(x => x.id === id); return e && !finishEffectOn(l, e, definitions) ? worn(l, id) : l; }, next) : next, 'all');
    if (!effects) return false;
    this.step(merge); this.put({ effects });
    if (!ready && !this.holding()) this.setHands({ grip: 1 });
    return true;
  }
  setStyle(style: BlendStyle): void { if (style !== this.state.set.style) { this.step(); this.put({ style }); } }
  setFollow(follow: boolean): void {
    this.put({ follow });
    // At either end they are at rest with the fader, so they can be made ready unseen.
    if (follow && !this.at.grip && (this.at.fader === 0 || this.at.fader === 1)) this.setHands({ grip: 1 });
  }
  setLength = (length: number): void => this.put({ length });
  setQuality = (quality: 1080 | 720): void => this.put({ quality });
  setDisplay = (display: number): void => this.put({ display });
  edit = (part: Part): void => { if (part !== this.state.part) this.change({ part }); };
  selectLayer = (side: Side, layer: number): void => this.change({ layers: side ? [this.state.layers[0], layer] : [layer, this.state.layers[1]] });

  // ---- the hands ----
  private move(next: Partial<Hands>): void {
    this.at = { ...this.at, ...next };
    this.send({ type: 'play', ...this.play });
    for (const listener of this.handListeners) listener();
  }
  /** A hand on a control: it is the hand's from now, whatever was moving it. */
  setHands(next: Partial<Hands>): void {
    if (next.fader !== undefined) delete this.glides.fader;
    if (next.grip !== undefined) delete this.glides.grip;
    this.move({ ...next, ...(next.fader === undefined ? {} : { fader: unit(next.fader) }), ...(next.grip === undefined ? {} : { grip: unit(next.grip) }) });
  }
  private glide(which: 'fader' | 'grip', to: number): void {
    const engine = reactivityIfStarted(), clock = engine?.tempo.snapshot(performance.now() / 1000);
    this.glides[which] = startGlide(this.at[which], to, this.state.set.length, performance.now(), clock ? { bpm: clock.bpm, beat: clock.beats - clock.barOffset } : {});
    this.tick(performance.now());
  }
  /** The fader goes to the other deck over the chosen beats; pressed again on its way, it turns back. */
  mixOver = (): void => this.glide('fader', this.heading() ? 0 : 1);
  /** The effects take hold, or let go, over the same beats. */
  toggleHold = (): void => this.glide('grip', this.holding() ? 0 : 1);
  private readonly tick = (now: number): void => {
    cancelAnimationFrame(this.frame); this.frame = 0;
    const next: { fader?: number; grip?: number } = {};
    for (const which of ['fader', 'grip'] as const) {
      const glide = this.glides[which];
      if (!glide) continue;
      const { value, done } = glideAt(glide, now);
      next[which] = value;
      if (done) delete this.glides[which];
    }
    this.move(next);
    if (this.glides.fader || this.glides.grip) this.frame = requestAnimationFrame(this.tick);
  };

  // ---- sound ----
  /** Whether the Mix screen is up: with it or the projector on, what the decks follow is listened to. */
  show(on: boolean): void { this.shown = on; this.listen(); }
  private listen(): void {
    const { set, open } = this.state, wants = (this.shown || open) && (set.decks.some(hears) || hears(this.master));
    if (wants === !!this.stopHearing) return;
    if (!wants) { this.stopHearing!(); this.stopHearing = null; this.signals = {}; this.send({ type: 'signals', signals: {} }); return; }
    const engine = reactivity();
    this.stopHearing = engine.subscribe(now => {
      this.signals = heardSignals(now, engine.prefs.tempo);
      if (this.state.open) this.send({ type: 'signals', signals: this.signals });
    });
  }

  // ---- the projector ----
  private get bridge() { return window.studio?.mix; }
  private send(message: Parameters<NonNullable<typeof this.bridge>['send']>[0]): void { if (this.state.open) this.bridge?.send(message); }
  private started: Promise<void> | null = null;
  /** Reads the saved set and follows the projector window, once. */
  start(): Promise<void> {
    return this.started ??= (async () => {
      const bridge = this.bridge;
      if (!bridge) { this.change({ loaded: true }); return; }
      bridge.onOutputChanged((open, held) => {
        if (held) { this.change({ blackout: held.blackout, guard: held.flashGuard }); if (held.play) this.at = held.play.hands; }
        this.change({ open, ...(open ? {} : { fps: 0, health: HEALTHY }) });
        if (open && !held) this.tell();
        for (const listener of this.handListeners) listener();
      });
      bridge.onState(report => this.heard(report));
      bridge.onPreview((_jpeg, fps) => { const now = Math.round(fps); if (now !== this.state.fps) this.change({ fps: now }); });
      bridge.onDisplaysChanged(() => void this.findDisplays());
      // The set first: a window that played on while this page reloaded is told nothing until it is here.
      const saved = await bridge.load().catch(() => ({ damaged: true as const })), broken = !!saved && typeof saved === 'object' && 'damaged' in saved, { set, damaged } = broken ? { set: firstSet(), damaged: true } : readSet(saved);
      if (damaged) await bridge.keepDamaged().catch(() => {});
      this.change({ set, loaded: true });
      window.studio?.onBeforeClose(() => this.save());
      await this.findDisplays();
    })();
  }
  /** Everything a window that has just opened, or reloaded itself, needs. */
  private tell(): void {
    const { set, blackout, guard } = this.state;
    // Dark first, so nothing shows before it should.
    this.send({ type: 'blackout', on: blackout }); this.send({ type: 'flashGuard', on: guard }); this.send({ type: 'quality', height: set.quality });
    this.send({ type: 'play', ...this.play }); this.send({ type: 'effects', project: this.master }); this.send({ type: 'phases', phases: this.phases });
    for (const side of [0, 1] as const) this.send({ type: 'deck', side, project: set.decks[side] });
  }
  private heard(report: MixReport): void {
    this.phases = report.phases;
    const health = outputHealth(report), { health: before, failed } = this.state;
    if (JSON.stringify(health) !== JSON.stringify(before) || report.failed.some((f, i) => f !== failed[i])) this.change({ health, failed: report.failed });
  }
  setFailed(failed: readonly [string | null, string | null]): void { if (failed.some((f, i) => f !== this.state.failed[i])) this.change({ failed }); }
  private async findDisplays(): Promise<void> {
    const displays = await this.bridge?.displays().catch(() => []) ?? [], display = chooseDisplay(displays, this.state.set.display);
    this.change({ displays, set: display === this.state.set.display ? this.state.set : { ...this.state.set, display } });
  }
  /** Why it could not open, or null. */
  async openOutput(): Promise<string | null> {
    const { display } = this.state.set;
    if (display === null) return 'No display to open it on.';
    if (performService().running) return 'A Perform show is using the projector. End the show first.';
    try { await this.bridge?.openOutput(display); return null; }
    catch (error) { void this.findDisplays(); return (error as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
  }
  closeOutput = (): void => { void this.bridge?.closeOutput().catch(() => {}); };
  setGuard = (guard: boolean): void => { this.change({ guard }); this.send({ type: 'flashGuard', on: guard }); };
  /** False, with nothing changed, when the window is closed, unless `arm`: then it opens dark. */
  toggleBlackout = (arm = false): boolean => {
    if (!this.state.open && !arm) return false;
    this.change({ blackout: !this.state.blackout }); this.send({ type: 'blackout', on: this.state.blackout });
    return true;
  };
  async save(): Promise<void> {
    if (this.saving) clearTimeout(this.saving);
    this.saving = null;
    if (this.state.loaded) await this.bridge?.save(JSON.stringify({ version: 1, ...this.state.set }));
  }
}
export const mixSession = new MixSession();
