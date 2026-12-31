/**
 * The mixer as the whole app sees it, Mix screen or not: what is on each deck, where the hands stand, and the projector window.
 * It lives as long as the window does, so a mix plays on while the operator is in Create. What is on the decks is saved as it
 * changes; where the hands stand never is, so the app always opens on deck 1 with the effects let go.
 */
import { handTarget } from '../core/hand-links';
import { hasLayerLinks, setLayerLink } from '../core/layer-links';
import type { Link } from '../react/links';
import { withOrder } from '../core/effect-order';
import { createLayer, validateProject, visibleParameterDefinitions } from '../core/project';
import { effectsDefinitions, effectsLayer, effectsProject, keepEffects, readEffects, type LiveEffects } from '../live/effects';
import { heardSignals } from '../live/heard';
import { chooseDisplay } from '../live/settings';
import { presetComposition } from '../map/editor';
import { NO_STEP } from '../map/undo-group';
import { listensToMusic } from '../meridian/panel';
import { performService } from '../perform/service';
import { reactivity, reactivityIfStarted } from '../react/engine';
import { usesTileLightAudio } from '../react/tile-light';
import { usesTunnelAudio } from '../react/tunnel-audio';
import { addFinishEffect, FINISH_EFFECTS, finishAmount, finishEffectOn, copyFinishEffects, finishEffectsFor, finishRackEffects, isMuted, muteFinishEffect, pasteFinishEffects, type FinishEffect } from '../ui/finish-rack';
import { HEALTHY, outputHealth, type OutputHealth } from '../ui/shell/status-store';
import type { Signals } from '../react/signals';
import type { Layer, MixPlay, MixReport, Project } from '../shared/types';
import { atRest, boardLayer, controlOf, effectById, partsOf, settled, touched, typeOf, boardList, isHit, withShare, type Device } from './board';
import { BANK, BLENDS, BOARD, HANDS, LENGTHS, PARTS, boardOf, freeSide, glideAt, startGlide, unit, type BlendStyle, type Board, type Boards, type Glide, type Hands, type Part, type Side } from './mix';

/** What is kept from one day to the next. */
export interface MixSet {
  decks: readonly [Project | null, Project | null];
  /** The effects over both decks. */
  effects: LiveEffects;
  style: BlendStyle; /** The effects come and go with the fader. */ follow: boolean;
  /** Beats a timed move lasts. */ length: number;
  quality: 1080 | 720; display: number | null;
  /** Play: a few controls for each device, under the hands. Edit: every device in the rack. */ view: View;
}
export type View = 'play' | 'edit';
export interface MixState {
  set: MixSet; loaded: boolean;
  /** Whose devices are in the rack, and which layer of each deck. */
  part: Part; layers: readonly [number, number];
  open: boolean; blackout: boolean; guard: boolean; fps: number; health: OutputHealth;
  displays: { id: number; label: string; primary: boolean }[];
  /** Why a deck could not take its look. */ failed: readonly [string | null, string | null];
  canUndo: boolean; canRedo: boolean;
}
interface Step { decks: MixSet['decks']; effects: LiveEffects; style: BlendStyle; layers: readonly [number, number]; board: Hands['board'] }

const FIRST = ['medusa-bloom', 'eye-amber'] as const, STEPS = 60, SAVE_AFTER_MS = 500;
/** The master effects recolour with these. */
const PALETTE = createLayer('graphic').palette;

/** A deck's own copy of a look, so changing it never changes where it came from. */
const own = (project: Project): Project => ({ ...structuredClone(project), id: crypto.randomUUID() });
export const presetDeck = (id: string): Project | null => presetComposition(id, crypto.getRandomValues(new Uint32Array(1))[0] % 1000);
export const masterLayer = (effects: LiveEffects): Layer => effectsLayer(effects, PALETTE);
/** The effects a new bank has: each builds in smoothly from nothing and changes both pictures so much that they look like one. */
const FIRST_BANK = ['liquid', 'mirror', 'sort', 'shatter', 'neon', 'chrome', 'mosh', 'feedback'];
/** Set for a whole mix: Liquid strong enough to run two pictures together, and Feedback without its window, which would cut to black as it came in. */
const FOR_A_MIX: Readonly<Record<string, Record<string, number>>> = { liquid: { liquidAmount: .5 }, feedback: { echo: .9, echoBlend: 2, echoWindow: 0, echoRound: 0, echoSquare: 0 } };
/** A preset of an effect over both decks: what a mix needs of the effect stays, all but its amount. */
export function fitMix(layer: Layer, effect: FinishEffect): Layer {
  const { [finishAmount(effect)?.key ?? '']: _amount, ...needs } = FOR_A_MIX[effect.id] ?? {};
  return { ...layer, params: { ...layer.params, ...needs } };
}
/** An effect at the amount it works at when it is all the way in. */
function worn(layer: Layer, id: string): Layer {
  const effect = FINISH_EFFECTS.find(e => e.id === id), amount = effect && finishAmount(effect);
  if (!effect) return layer;
  const added = addFinishEffect(layer, effect, effectsDefinitions(layer));
  return { ...added, params: { ...added.params, ...(amount ? { [amount.key]: amount.usual } : {}), ...FOR_A_MIX[id] } };
}
export function firstSet(): MixSet {
  return { decks: [presetDeck(FIRST[0]), presetDeck(FIRST[1])], effects: keepEffects(FIRST_BANK.reduce(worn, masterLayer({ params: {}, on: 'all' })), 'all')!, style: 'blend', follow: false, length: 8, quality: 1080, display: null, view: 'play' };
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
    display: typeof v.display === 'number' ? v.display : null, view: v.view === 'edit' ? 'edit' : 'play' } };
}

/** What stands ready under a deck's picture in Play: seven effects that make something together, in the order that works. */
const READY = [['laser', 'feedback', 'chrome', 'shatter', 'neon', 'mirror', 'sink'], ['laser', 'blocks', 'polar', 'vault', 'mirror', 'hyper', 'lake']] as const;
/** How many effects a deck shows in Play. */
export const PLACES = 8;
/** Effects added at nothing, up to this many in all, after those that are there. */
function ready(layer: Layer, ids: readonly string[], upTo: number): Layer {
  const definitions = visibleParameterDefinitions(layer), can = finishEffectsFor(layer, definitions), had = finishRackEffects(layer, definitions).map(e => e.id);
  const fresh = ids.filter(id => !had.includes(id) && can.some(e => e.id === id)).slice(0, Math.max(0, upTo - had.length));
  return fresh.length ? withOrder(fresh.reduce((l, id) => addFinishEffect(l, effectById(id)!, definitions), layer), [...had, ...fresh]) : layer;
}
/** A new look under the effects that were playing: they stay as they are. A look with effects of its own keeps those, and the others wait at nothing. */
function underEffects(look: Layer, from: Layer): Layer {
  const definitions = visibleParameterDefinitions(look), own = finishRackEffects(look, definitions).map(e => e.id);
  const theirs = finishRackEffects(from, visibleParameterDefinitions(from)).filter(e => !own.includes(e.id)).slice(0, Math.max(0, PLACES - own.length));
  const next = pasteFinishEffects(look, copyFinishEffects(from, theirs), definitions);
  return own.length ? withOrder(theirs.reduce((l, e) => withShare(l, e.id, 0), next), [...own, ...theirs.map(e => e.id)]) : next;
}

const hears = (project: Project | null): boolean => !!project && (hasLayerLinks(project) || project.layers.some(l => l.visible && (l.kind === 'scope' && l.params.scopeMode === 1 || listensToMusic(l) || usesTileLightAudio(l) || usesTunnelAudio(l))));

export class MixSession {
  private state: MixState = { set: firstSet(), loaded: false, part: 0, layers: [0, 0], open: false, blackout: false, guard: false, fps: 0, health: HEALTHY, displays: [], failed: [null, null], canUndo: false, canRedo: false };
  private at: Hands = HANDS;
  /** What moves by itself: the fader, the hold, and effects of the bank by their id. */
  private glides: Record<string, Glide | undefined> = {};
  /** The effect Take hold brings in when none was. */
  private recent = FIRST_BANK[0];
  private frame = 0;
  private readonly listeners = new Set<() => void>();
  private readonly handListeners = new Set<() => void>();
  private past: Step[] = []; private future: Step[] = []; private merged: string | null = null;
  private saving: ReturnType<typeof setTimeout> | null = null;
  private stopHearing: (() => void) | null = null;
  private onScreen = false;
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
  heading = (): Side => this.at.fader >= .5 ? 1 : 0;
  private holdTo = (): number => this.glides.grip?.to ?? this.at.grip;
  private padTo = (id: string): number => this.glides[id]?.to ?? this.at.pads[id] ?? 0;
  /** The effects of the bank, in the order they work and stand on the screen. */
  bank = (): string[] => { const layer = masterLayer(this.state.set.effects); return finishRackEffects(layer, effectsDefinitions(layer)).map(e => e.id); };
  /** This effect is in, or on its way in. */
  padIn = (id: string): boolean => this.holdTo() > 0 && this.padTo(id) > 0;
  /** Any effect has hold, or is taking it. */
  holding = (): boolean => this.bank().some(this.padIn);
  get master(): Project { const { effects } = this.state.set; if (this.masterMade?.effects !== effects) this.masterMade = { effects, project: effectsProject(effects, PALETTE) }; return this.masterMade.project; }
  get play(): MixPlay { return { hands: this.at, style: this.state.set.style, follow: this.state.set.follow }; }
  get external(): boolean { return this.signals['tempo.external'] === 1; }

  // ---- Play ----
  board = (part: Part): Board => boardOf(this.at, part);
  private readonly seen: Partial<Record<Part, { look: Layer; board: Board; layer: Layer }>> = {};
  /** The layer in hand as the hands have it: what its controls show, and what the room sees. */
  shown(part: Part): Layer | null {
    const look = this.layerOf(part), board = this.board(part), was = this.seen[part];
    if (!look) return null;
    if (was?.look === look && was.board.to === board.to && was.board.type === board.type) return was.layer;
    const layer = boardLayer(look, board); this.seen[part] = { look, board, layer };
    return layer;
  }
  /** A deck as it is seen, for anything that takes a copy of it. */
  shownDeck(side: Side): Project | null {
    const deck = this.state.set.decks[side], look = this.layerOf(side), layer = this.shown(side);
    return deck && layer !== look ? { ...deck, layers: deck.layers.map(l => l === look ? layer! : l) } : deck;
  }
  private withBoard(part: Part, next: Partial<Board>): Boards {
    return PARTS.map(p => p === part ? { ...this.board(p), layer: this.layerOf(p)?.id ?? null, ...next } : this.board(p)) as unknown as Boards;
  }
  /** Tells the screen when Undo or Redo has come or gone; the hands themselves are told by `move`. */
  private stepped(): void { if (this.state.canUndo !== this.past.length > 0 || this.state.canRedo !== this.future.length > 0) this.change({}); }
  /** Moves controls of one deck or of the master. The look stays as it is. */
  turn(part: Part, to: Readonly<Record<string, number>>, merge?: string): void {
    if (!this.layerOf(part)) return;
    const now = this.board(part), next = Object.fromEntries(Object.entries({ ...now.to, ...to }).filter(([, n]) => n));
    if (Object.keys(to).every(id => (now.to[id] ?? 0) === (next[id] ?? 0))) return;
    this.step(merge); this.move({ board: this.withBoard(part, { to: next }) }); this.stepped();
  }
  /** Holds a device on another type. A control that does something else there goes home. */
  setType(part: Part, device: Device, to: number): void {
    const layer = this.layerOf(part), now = this.board(part), list = layer && boardList(layer.kind, device);
    if (!layer || !list?.type || to === typeOf(layer, device, now.type)) return;
    const { [device]: _was, ...rest } = now.type, type = to === typeOf(layer, device) ? rest : { ...rest, [device]: to };
    this.step(); this.move({ board: this.withBoard(part, { type, to: Object.fromEntries(Object.entries(now.to).filter(([id]) => partsOf(id)[0] !== device || controlOf(layer, id, now.type) === controlOf(layer, id, type))) }) }); this.stepped();
  }
  setSpeed(side: Side, speed: number, merge?: string): void {
    if (speed === this.board(side).speed) return;
    this.step(merge); this.move({ board: this.withBoard(side, { speed: Math.min(1, Math.max(-1, speed)) }) }); this.stepped();
  }
  /** A hold button goes down or comes up. Only what is held is ever on, so nothing of it is saved or undone. */
  press(part: Part, id: string, on: boolean): void {
    if (on && part === 'master') this.wake(partsOf(id)[0]);
    const { down } = this.board(part);
    if (down.includes(id) !== on) this.move({ board: this.withBoard(part, { down: on ? [...down, id] : down.filter(x => x !== id) }) });
  }
  /** Puts the sound on one of Play's controls, or takes it off. */
  hear(part: Part, id: string, link: Link | null, merge?: string): void {
    if (link && part === 'master' && isHit(id)) this.wake(partsOf(id)[0]);
    const change = (l: Layer) => setLayerLink(l, handTarget(id), link && { ...link, target: handTarget(id) });
    if (part === 'master') this.editMaster(change, merge); else this.editDeck(part, change, merge);
  }
  /** Everything that is held down comes up: the finger may have left where nothing hears it. */
  letGo = (): void => {
    if (this.at.board?.some(b => b.down.length)) this.move({ board: this.at.board.map(b => ({ ...b, down: [] })) as unknown as Boards });
  };
  /** The controls glide back to the look as it was made: one device's, or all of a deck's and its pace. */
  home(part: Part, device?: Device): void {
    const now = this.board(part), left = <T,>(all: Readonly<Record<string, T>>) => device ? Object.fromEntries(Object.entries(all).filter(([id]) => partsOf(id)[0] !== device)) as Record<string, T> : {};
    if (atRest(now)) return;
    this.step(); this.move({ board: this.withBoard(part, { to: left(now.to), type: left(now.type), ...(device ? {} : { speed: 0 }) }) }); this.stepped();
  }
  /** What is seen becomes the look, and the controls are at rest. The picture does not change. */
  keep(part: Part): void {
    const now = this.board(part), layer = this.layerOf(part);
    if (!layer || !Object.keys(now.to).length && !Object.keys(now.type).length) return;
    this.step(); this.settle(part, layer, settled(layer, now));
  }
  private settle(part: Part, from: Layer, { layer, board }: { layer: Layer; board: Board }): void {
    const effects = part === 'master' ? keepEffects(layer, 'all') : null;
    if (part === 'master' && !effects) return;
    // Before the look goes over: both arrive in one message, and are drawn in one frame.
    this.at = { ...this.at, board: this.withBoard(part, board) };
    if (part === 'master') this.put({ effects: effects! });
    else { const deck = this.state.set.decks[part]!; this.setDeck(part, { ...deck, layers: deck.layers.map(l => l === from ? layer : l) }); }
    this.move({});
  }
  setView(view: View): void {
    if (view === this.state.set.view) return;
    this.letGo();
    // Edit shows the looks themselves: what the hands hold goes into them first.
    if (view === 'edit') for (const part of PARTS) this.keep(part);
    this.put({ view });
  }

  private change(next: Partial<MixState>): void {
    const before = this.state;
    this.state = { ...before, ...next, canUndo: this.past.length > 0, canRedo: this.future.length > 0 };
    if (before.set !== this.state.set) {
      const { set } = this.state;
      for (const side of [0, 1] as const) if (set.decks[side] !== before.set.decks[side]) this.send({ type: 'deck', side, project: set.decks[side], hands: this.at });
      if (set.effects !== before.set.effects) this.send({ type: 'effects', project: this.master, hands: this.at });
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
    if (merge === NO_STEP) return;
    this.future = [];
    if (merge && merge === this.merged) return;
    this.merged = merge ?? null;
    const { set: { decks, effects, style }, layers } = this.state;
    this.past = [...this.past.slice(1 - STEPS), { decks, effects, style, layers, board: this.at.board }];
  }
  private back(from: Step[], to: Step[]): void {
    const step = from.pop();
    if (!step) return;
    const { set: { decks, effects, style }, layers } = this.state;
    to.push({ decks, effects, style, layers, board: this.at.board }); this.merged = null;
    // Nothing held then is held again, and the controls are where they were at once, as the looks are.
    if (step.board !== this.at.board) this.at = { ...this.at, board: PARTS.map((part, i) => ({ ...(step.board?.[i] ?? { ...BOARD, layer: this.board(part).layer }), down: [], cut: this.board(part).cut + 1 })) as unknown as Boards };
    this.put({ decks: step.decks, effects: step.effects, style: step.style }, { layers: step.layers }); this.move({});
  }
  undo = (): void => this.back(this.past, this.future);
  redo = (): void => this.back(this.future, this.past);

  /** Puts a look on a deck, the one nobody sees unless told otherwise, and brings up its devices. Null empties it. In Play the deck's effects stay for it, unless it comes `whole`. */
  load(project: Project | null, side: Side = this.free(), whole = false): Side {
    this.step();
    const old = this.layerOf(side), now = this.board(side), under = !whole && this.state.set.view === 'play'; let look = project && own(project);
    if (look && under) { const [first, ...rest] = look.layers, layer = old ? underEffects(first, old) : ready(first, READY[side], 7); look = { ...look, layers: [layer, ...rest] }; }
    // What is held on the effects that stay goes with them; the instrument starts as it was made, and nothing stays pressed.
    if (this.at.board) {
      const on = look && under && old ? finishRackEffects(old, visibleParameterDefinitions(old)).map(e => e.id).filter(id => !finishRackEffects(project!.layers[0], visibleParameterDefinitions(project!.layers[0])).some(e => e.id === id)) : [];
      const stays = <T,>(all: Readonly<Record<string, T>>) => Object.fromEntries(Object.entries(all).filter(([id]) => on.includes(partsOf(id)[0]))) as Record<string, T>;
      this.at = { ...this.at, board: this.withBoard(side, { layer: look?.layers[0].id ?? null, to: stays(now.to), type: stays(now.type), down: [] }) };
    }
    this.setDeck(side, look, { part: side, layers: side ? [this.state.layers[0], 0] : [0, this.state.layers[1]] }); this.move({});
    return side;
  }
  free = (): Side => freeSide(this.at, this.state.set.style, this.state.part === 1 ? 1 : 0);
  private setDeck(side: Side, project: Project | null, more: Partial<MixState> = {}): void {
    const { decks } = this.state.set, { failed } = this.state;
    this.put({ decks: side ? [decks[0], project] : [project, decks[1]] }, { failed: side ? [failed[0], null] : [null, failed[1]], ...more });
  }
  layerOf(part: Part): Layer | null { if (part === 'master') return this.master.layers[0]; const side = part, deck = this.state.set.decks[side]; return deck?.layers[Math.min(this.state.layers[side], deck.layers.length - 1)] ?? null; }
  /** What a hand's change makes of a look, and of the controls Play holds on it; no `board`: those stay as they are. Null when nothing changes. */
  private changed(part: Part, layer: Layer, change: (layer: Layer) => Layer): { layer: Layer; board?: Board } | null {
    // The hand changes what it sees. Where Play holds a setting it changes, what that control did becomes the look's own first, so nothing jumps and nothing is masked.
    const shown = this.shown(part)!, seen = change(shown);
    if (seen === shown) return null;
    const now = this.board(part), rack = new Set(finishRackEffects(seen, visibleParameterDefinitions(seen)).map(e => e.id)), gone = (id: string) => { const [device] = partsOf(id); return device !== 'src' && !rack.has(device); };
    const keys = new Set([...Object.keys(shown.params), ...Object.keys(seen.params)].filter(key => shown.params[key] !== seen.params[key])), held = (id: string) => gone(id) || touched(layer, now, id).some(key => keys.has(key));
    const ids = [...Object.keys(now.to), ...Object.keys(now.type)].filter(held), down = now.down.filter(id => !gone(id));
    if (shown === layer && down.length === now.down.length) return { layer: seen };
    const base = settled(layer, now, id => ids.includes(id));
    return { layer: change(base.layer), board: { ...(ids.length ? base.board : now), down } };
  }
  editDeck(side: Side, change: (layer: Layer) => Layer, merge?: string): void {
    const deck = this.state.set.decks[side], layer = this.layerOf(side), next = deck && layer && this.changed(side, layer, change);
    if (!next) return;
    this.step(merge);
    if (next.board) this.settle(side, layer, { layer: next.layer, board: next.board });
    else this.setDeck(side, { ...deck, layers: deck.layers.map(l => l === layer ? next.layer : l) });
  }
  /** The same for any layer of a deck, in hand or not. */
  editLayer(side: Side, id: string, change: (layer: Layer) => Layer, merge?: string): void {
    const deck = this.state.set.decks[side], layer = deck?.layers.find(l => l.id === id);
    if (!deck || !layer) return;
    if (layer === this.layerOf(side)) { this.editDeck(side, change, merge); return; }
    const next = change(layer);
    if (next === layer) return;
    this.step(merge); this.setDeck(side, { ...deck, layers: deck.layers.map(l => l === layer ? next : l) });
  }
  /** False when there is no room for more effects. A new one stands ready, out, at its own amount or the one it works at. */
  editMaster(change: (layer: Layer) => Layer, merge?: string): boolean {
    const layer = this.layerOf('master')!, definitions = effectsDefinitions(layer), made = this.changed('master', layer, change), next = made?.layer;
    if (!next) return true;
    const fresh = Object.keys(next.rack ?? {}).filter(id => !layer.rack?.[id]), effects = keepEffects(fresh.reduce((l, id) => FINISH_EFFECTS.some(e => e.id === id && finishEffectOn(l, e, definitions)) ? l : worn(l, id), next), 'all');
    if (!effects || fresh.length && finishRackEffects(next, definitions).length > BANK) return false;
    this.step(merge); if (made.board) this.at = { ...this.at, board: this.withBoard('master', made.board) };
    this.put({ effects }); if (made.board) this.move({});
    if (fresh.some(id => this.at.pads[id] || this.glides[id])) { for (const id of fresh) delete this.glides[id]; this.move({ pads: { ...this.at.pads, ...Object.fromEntries(fresh.map(id => [id, 0])) } }); }
    return true;
  }
  setStyle(style: BlendStyle): void { if (style !== this.state.set.style) { this.step(); this.put({ style }); } }
  setFollow(follow: boolean): void {
    this.put({ follow });
    // At either end they are at rest with the fader, so one can be made ready unseen.
    if (follow && !this.holding() && (this.at.fader === 0 || this.at.fader === 1)) { const id = this.next(); if (id) { this.wake(id); this.setHands({ grip: 1, pads: { [id]: 1 } }); } }
  }
  setLength = (length: number): void => this.put({ length });
  setQuality = (quality: 1080 | 720): void => this.put({ quality });
  setDisplay = (display: number): void => this.put({ display });
  edit = (part: Part): void => { if (part !== this.state.part) this.change({ part }); };
  selectLayer = (side: Side, layer: number): void => { this.letGo(); this.keep(side); this.change({ layers: side ? [this.state.layers[0], layer] : [layer, this.state.layers[1]] }); };

  // ---- the hands ----
  private move(next: Partial<Hands>): void {
    this.at = { ...this.at, ...next };
    this.send({ type: 'play', ...this.play });
    for (const listener of this.handListeners) listener();
  }
  /** A hand on a control: it is the hand's from now, whatever was moving it. */
  setHands(next: Partial<Hands>): void {
    // Hold brought up from nothing with no effect in: one comes with it, or the hand would move nothing.
    if (next.grip && !this.at.grip && !next.pads && !this.bank().some(this.padTo)) { const id = this.next(); if (id) { this.wake(id); next = { ...next, pads: { [id]: 1 } }; } }
    for (const id of Object.keys(next.pads ?? {})) delete this.glides[id];
    if (next.grip !== undefined) delete this.glides.grip;
    this.move({ ...next, ...(next.fader === undefined ? {} : { fader: unit(next.fader) }), ...(next.grip === undefined ? {} : { grip: unit(next.grip) }) });
  }
  private aim(which: string, to: number): void {
    const engine = reactivityIfStarted(), clock = engine?.tempo.snapshot(performance.now() / 1000), from = which === 'grip' ? this.at.grip : this.at.pads[which] ?? 0;
    this.glides[which] = startGlide(from, to, this.state.set.length, performance.now(), clock ? { bpm: clock.bpm, beat: clock.beats - clock.barOffset } : {});
  }
  /** One effect of the bank builds in over the chosen beats, on both decks, or leaves again. */
  pad = (id: string): void => {
    const into = !this.padIn(id);
    if (into) this.wake(id);
    this.holdAnew(); this.recent = id; this.aim(id, Number(into)); this.tick(performance.now());
  };
  /** A hand on one effect of the bank: this far in, now. */
  raise(id: string, at: number): void {
    if (at) this.wake(id);
    this.holdAnew(); this.recent = id; this.setHands({ pads: { ...this.at.pads, [id]: unit(at) } });
    this.tick(performance.now());
  }
  private holdAnew(): void {
    if (!this.holdTo()) {
      // The bank was let go: this one comes in alone, and what is left of the others goes on leaving from where it is.
      const pads = Object.fromEntries(Object.entries(this.at.pads).map(([key, at]) => [key, at * this.at.grip]));
      for (const key of Object.keys(pads)) delete this.glides[key];
      delete this.glides.grip; this.at = { ...this.at, grip: 1, pads };
      for (const key of Object.keys(pads)) if (pads[key]) this.aim(key, 0);
    }
  }
  /** An effect that is switched off, or stands at nothing, would come in unseen. */
  private wake(id: string): void {
    const layer = masterLayer(this.state.set.effects), definitions = effectsDefinitions(layer), effect = FINISH_EFFECTS.find(e => e.id === id);
    if (effect && !finishEffectOn(layer, effect, definitions)) this.editMaster(l => isMuted(l, effect) ? muteFinishEffect(l, effect, definitions) : worn(l, id));
  }
  private next(): string | undefined { const bank = this.bank(); return bank.includes(this.recent) ? this.recent : bank[0]; }
  /** Every effect that is in lets go over the same beats; pressed again, the same ones take hold. */
  toggleHold = (): void => {
    const out = this.holding(), id = this.next();
    if (!out && !this.bank().some(this.padTo)) { if (id) this.pad(id); return; }
    this.aim('grip', Number(!out)); this.tick(performance.now());
  };
  private readonly tick = (now: number): void => {
    cancelAnimationFrame(this.frame); this.frame = 0;
    const next: { grip?: number } = {}, pads = { ...this.at.pads };
    for (const [which, glide] of Object.entries(this.glides)) {
      if (!glide) continue;
      const { value, done } = glideAt(glide, now);
      if (which === 'grip') next.grip = value; else pads[which] = value;
      if (done) delete this.glides[which];
    }
    // The last effect has left: Hold rests too, so bringing it up by hand starts from nothing.
    if (!Object.values(pads).some(Boolean) && !Object.keys(pads).some(id => this.glides[id])) { next.grip = 0; delete this.glides.grip; }
    this.move({ ...next, pads });
    if (Object.keys(this.glides).length) this.frame = requestAnimationFrame(this.tick);
  };

  // ---- sound ----
  /** Whether the Mix screen is up: with it or the projector on, what the decks follow is listened to. */
  show(on: boolean): void { this.onScreen = on; if (!on) this.letGo(); this.listen(); }
  private listen(): void {
    const { set, open } = this.state, wants = (this.onScreen || open) && (set.decks.some(hears) || hears(this.master));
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
      if (!bridge) { this.change({ loaded: true }); this.ready(); return; }
      bridge.onOutputChanged((open, held) => {
        if (held) { this.change({ blackout: held.blackout, guard: held.flashGuard }); if (held.play) { this.at = held.play.hands; this.letGo(); } }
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
      // Undo takes the effects away again from a set that was there before Play was.
      if (!saved || broken || !Object.hasOwn(saved as object, 'view')) { if (saved && !broken) this.step(); this.ready(); }
      window.studio?.onBeforeClose(() => this.save());
      await this.findDisplays();
    })();
  }
  /** The first time Play is there: a few effects stand ready on each deck, at nothing. */
  private ready(): void {
    const [one, two] = this.state.set.decks.map((deck, side) => deck && { ...deck, layers: deck.layers.map((l, i) => i ? l : ready(l, READY[side], 7)) });
    this.put({ decks: [one, two] });
  }
  /** Everything a window that has just opened, or reloaded itself, needs. */
  private tell(): void {
    const { set, blackout, guard } = this.state;
    // Dark first, so nothing shows before it should.
    this.send({ type: 'blackout', on: blackout }); this.send({ type: 'flashGuard', on: guard }); this.send({ type: 'quality', height: set.quality });
    this.send({ type: 'play', ...this.play }); this.send({ type: 'effects', project: this.master, hands: this.at }); this.send({ type: 'phases', phases: this.phases });
    for (const side of [0, 1] as const) this.send({ type: 'deck', side, project: set.decks[side], hands: this.at });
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
