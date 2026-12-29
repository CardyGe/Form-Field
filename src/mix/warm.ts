/**
 * Draws every look once, so macOS keeps its finished shaders. The first draw a Mac ever makes with a shader holds up every
 * picture the app shows, for seconds with the largest; after this it does not. Runs in a process of its own (electron/warm.cjs).
 */
import { PRESETS, applyPreset, createLayer, createProject } from '../core/project';
import { HANDS } from './mix';
import { MixRenderer, type MixFrame } from './MixRenderer';
import { MixSession } from './session';

const WIDTH = 320, HEIGHT = 180;
/** A look that never gets ready is left for when it is played. */
const LIMIT_MS = 30000, EFFECTS_LIMIT_MS = 300000;
const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

/** Returns what could not be drawn. */
export async function warmLooks(looks = PRESETS): Promise<string[]> {
  const mix = new MixRenderer(document.createElement('canvas')), missed: string[] = [];
  const frame: MixFrame = { hands: { ...HANDS, fader: .5 }, style: 'blend', follow: false, signals: {}, externalTempo: false };
  const draw = () => { mix.draw(frame, performance.now(), WIDTH, HEIGHT); mix.toCanvas(WIDTH, HEIGHT); };
  const until = async (done: () => boolean, limit = LIMIT_MS) => { const end = performance.now() + limit; do { draw(); await pause(4); } while (!done() && performance.now() < end); return done(); };
  try {
    mix.setMaster(new MixSession().master);
    for (const { id, kind } of looks) {
      mix.setDeck(0, { ...createProject(), layers: [applyPreset(createLayer(kind), id)] });
      if (!await until(() => !mix.waiting(0)) || mix.failure(0)) missed.push(id);
      draw();
    }
    // And the effects that can be raised on a look or in the bank.
    if (!await until(() => mix.built, EFFECTS_LIMIT_MS)) missed.push('effects');
  } finally { mix.dispose(); }
  return missed;
}
