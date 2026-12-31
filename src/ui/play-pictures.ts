/**
 * The small pictures Play stands its controls on: what each place of a pad would look like, what an effect does to this look. They are
 * drawn by the app's own engine, one a frame, in a graphics context of their own, so they never hold up the mix.
 */
import { createProject, visibleParameterDefinitions } from '../core/project';
import { boardLayer, controlOf, boardList, effectById, partsOf, reachOf, shareIn, usualShare, withShare, type Device } from '../mix/board';
import type { Part, Side } from '../mix/mix';
import { mixSession } from '../mix/session';
import { StudioRenderer } from '../rendering/StudioRenderer';
import type { Layer } from '../shared/types';
import { copyFinishEffects, finishRackEffects, pasteFinishEffects } from './finish-rack';

/** The two controls a pad moves, and how far each goes on this look. */
export function axesOf(layer: Layer, device: Device, n: number, type: Readonly<Record<string, number>>) {
  const [, x, y] = boardList(layer.kind, device)!.pads[n], idX = `${device}.${x}`, idY = `${device}.${y}`, X = controlOf(layer, idX, type), Y = controlOf(layer, idY, type);
  return { idX, idY, X, Y, rx: reachOf(layer, X), ry: reachOf(layer, Y) };
}
export const shareAt = ([lo, hi]: readonly [number, number], n: number): number => Math.min(1, Math.max(0, (n - lo) / (hi - lo)));
export const placeAt = ([lo, hi]: readonly [number, number], share: number): number => lo + Math.min(1, Math.max(0, share)) * (hi - lo);

interface Picture { canvas: HTMLCanvasElement; cols: number; rows: number; rank: number; /** What it was drawn from, and when. */ sign: string; when: number; todo: number[]; make(cell: number): Layer | null; live?: Part; /** What `make` reads: nothing of it has changed, nothing has to be made. */ reads(): readonly unknown[]; read?: readonly unknown[] }
/** Pads whose pictures would all look the same, measured on each instrument and effect alone: they show their deck as it plays. A fixed list, so a pad never changes what it is while it is played. */
const FLAT = new Set('src:morphogen/0 src:morphogen/1 src:creature/0 src:smokecloud/0 src:smokecloud/1 src:iris/1 src:orbital/0 src:orbital/1 mosh/0 balance/0 glow/0 defocus/0 rays/0 fur/0 brush/0 rain/0 vhs/0 jpeg/0 lake/0 aerial/0 neon/0 punch/0 key/0 extrude/0 weave/0 vapour/0'.split(' '));
const WIDTH = 240, HEIGHT = 135, /** A picture is looked at again this often at most. */ AGAIN_MS = 900, /** While a hand moves, the graphics card is the mix's: the pictures follow when it has rested this long. */ REST_MS = 250, /** While the projector is on, it has the graphics card. */ OUTPUT_MS = 50, /** How many are kept for when their device comes back. */ KEPT = 60;
/** Where in the loop they are taken: past the start, where some looks are still empty. */
const PHASE = 1.9;

const effectsOn = (layer: Layer) => finishRackEffects(layer, visibleParameterDefinitions(layer));
const alone = (layer: Layer, id: string | null) => effectsOn(layer).reduce((l, e) => withShare(l, e.id, e.id === id ? Math.max(.75, usualShare(l, e.id)) : 0), layer);

/** What a deck's pictures are made from. */
const deckReads = (part: Part) => () => { const { to, type } = mixSession.board(part); return [mixSession.layerOf(part), to, type, ...(part === 'master' ? [faded()] : [])]; };
/** The look the fader is on: what the master's pictures are made over. */
const faded = (): Layer | null => { const side = mixSession.heading(); return mixSession.layerOf(side) ?? mixSession.layerOf(side ? 0 : 1); };
/** It with one effect of the master on, and none of its own. */
const under = (master: Layer, id: string): Layer | null => { const look = faded(); return look && pasteFinishEffects({ ...alone(look, null), order: undefined }, copyFinishEffects(master, [effectById(id)!]), visibleParameterDefinitions(look)); };

export class PlayPictures {
  private readonly all = new Map<string, Picture>();
  private readonly canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  private readonly studio = new StudioRenderer(this.canvas);
  private readonly base = createProject();
  private stopped = false;
  private moved = 0;
  private set = mixSession.get().set;
  private readonly hears = [mixSession.onHands(() => { this.moved = performance.now(); }), mixSession.subscribe(() => { const { set } = mixSession.get(); if (set !== this.set) { this.set = set; this.moved = performance.now(); } })];
  constructor() { void this.run(); }
  dispose(): void { this.stopped = true; for (const stop of this.hears) stop(); }

  /** Every place of one pad. */
  pad(part: Part, device: Device, n: number): Picture {
    const kind = mixSession.layerOf(part)!.kind, cols = n ? 3 : 5, rows = 3;
    return this.kept(`${part}/${kind}/${device}/${n}`, { cols, rows, rank: 0, reads: deckReads(part), ...(FLAT.has(`${device === 'src' ? `src:${kind}` : device}/${n}`) ? { live: part } : {}), make: cell => {
      const look = mixSession.layerOf(part), board = mixSession.board(part);
      if (look?.kind !== kind) return null;
      const layer = device !== 'src' && shareIn(look, device) < usualShare(look, device) * .6 ? withShare(look, device, usualShare(look, device)) : look, a = axesOf(layer, device, n, board.type);
      // Cell -1 is the look with this pad at rest: only what changes that makes them out of date.
      const at = (cell: number) => ({ [a.idX]: cell < 0 ? 0 : placeAt(a.rx, (cell % cols + .5) / cols), [a.idY]: cell < 0 ? 0 : placeAt(a.ry, 1 - (Math.floor(cell / cols) + .5) / rows) });
      const seen = boardLayer(layer, { to: { ...board.to, ...at(cell) }, type: board.type });
      return part === 'master' ? under(seen, device) : seen;
    } });
  }
  /** What one effect does to this look by itself. */
  effect(side: Side, id: string): Picture {
    return this.kept(`${side}/${id}/face`, { cols: 1, rows: 1, rank: 1, reads: deckReads(side), make: () => {
      const look = mixSession.layerOf(side), board = mixSession.board(side);
      return look && boardLayer(alone(look, id), { to: Object.fromEntries(Object.entries(board.to).filter(([key]) => ['src', id].includes(partsOf(key)[0]))), type: board.type });
    } });
  }
  /** What a master effect does to the look the fader is on. */
  master(id: string): Picture {
    return this.kept(`master/${id}`, { cols: 1, rows: 1, rank: 1, reads: deckReads('master'), make: () => under(mixSession.shown('master')!, id) });
  }
  private kept(key: string, of: Omit<Picture, 'canvas' | 'sign' | 'when' | 'todo'>): Picture {
    let picture = this.all.get(key);
    if (!picture) {
      for (const [old, { canvas }] of this.all) { if (this.all.size < KEPT) break; if (!canvas.isConnected) this.all.delete(old); }
      this.all.set(key, picture = { ...of, canvas: Object.assign(document.createElement('canvas'), { width: 0, height: 0 }), sign: '', when: 0, todo: [] });
    }
    return picture;
  }

  /** As large as the place it stands in. The old picture stands there, stretched, until the new one is drawn. */
  fit(picture: Picture, width: number, height: number): void {
    const { canvas } = picture, w = Math.round(width * 1.5), h = Math.round(height * 1.5);
    if (!w || !h || Math.abs(canvas.width - w) < 7 && Math.abs(canvas.height - h) < 7) return;
    const old = canvas.width && picture.sign ? Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }) : null;
    old?.getContext('2d')!.drawImage(canvas, 0, 0);
    canvas.width = w; canvas.height = h; picture.sign = ''; picture.read = undefined;
    if (old) canvas.getContext('2d')!.drawImage(old, 0, 0, w, h);
  }
  /** A deck or the mix has a new frame: the pads that show it take it. */
  live(part: Part, from: HTMLCanvasElement): void {
    for (const { canvas, live } of this.all.values()) if (live === part && canvas.isConnected && canvas.width) {
      const { width: w, height: h } = canvas, f = Math.max(w / from.width, h / from.height);
      canvas.getContext('2d')!.drawImage(from, (from.width - w / f) / 2, (from.height - h / f) / 2, w / f, h / f, 0, 0, w, h);
    }
  }

  /** Finds one picture that is out of date and lists what of it to draw. One at a time: working out a look takes a moment. */
  private look(now: number): void {
    for (const picture of this.all.values()) {
      const { canvas, todo, when, live, cols, rows } = picture;
      if (live !== undefined || todo.length || now - when < AGAIN_MS || !canvas.isConnected || !canvas.width) continue;
      const reads = picture.reads();
      if (picture.read?.every((was, i) => was === reads[i])) continue;
      picture.read = reads;
      const rest = picture.make(cols * rows > 1 ? -1 : 0), sign = rest && JSON.stringify([rest.kind, rest.params, rest.palette, rest.order]);
      if (!sign || sign === picture.sign) return;
      picture.sign = sign; picture.when = now;
      const n = cols * rows, middle = (n - 1) / 2;
      // The last is drawn first: the middle, where the look itself is.
      picture.todo = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - middle) - Math.abs(a - middle));
      return;
    }
  }
  private async run(): Promise<void> {
    const wait = (ms: number) => new Promise(done => setTimeout(done, ms));
    while (!this.stopped) {
      const now = performance.now();
      if (now - this.moved < REST_MS) { await wait(80); continue; }
      this.look(now);
      const next = [...this.all.values()].filter(p => p.todo.length && p.canvas.isConnected).sort((a, b) => a.rank - b.rank)[0];
      if (!next || document.hidden) { await wait(80); continue; }
      await this.draw(next, next.todo.pop()!).catch(error => console.warn('A small picture could not be drawn.', error));
      await (mixSession.get().open ? wait(OUTPUT_MS) : new Promise(requestAnimationFrame));
    }
    this.studio.dispose();
  }
  private async draw({ canvas, cols, rows, make }: Picture, cell: number): Promise<void> {
    const layer = make(cell);
    if (!layer) return;
    const project = { ...this.base, layers: [layer] };
    await this.studio.prepare(project);
    if (this.stopped) return;
    this.studio.render(project, PHASE, WIDTH, HEIGHT, undefined, false);
    const at = canvas.getContext('2d')!, w = canvas.width / cols, h = canvas.height / rows, f = Math.max(w / WIDTH, h / HEIGHT), x = cell % cols * w, y = Math.floor(cell / cols) * h;
    at.save(); at.beginPath(); at.rect(x, y, w, h); at.clip();
    at.drawImage(this.canvas, x + (w - WIDTH * f) / 2, y + (h - HEIGHT * f) / 2, WIDTH * f, HEIGHT * f); at.restore();
  }
}
