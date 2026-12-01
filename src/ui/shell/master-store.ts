import { clampMaster, isMasterLevel } from '../../shared/master';

/** Either projector bridge, as Master uses it: send a message, and hear when the window opens or closes. */
export interface MasterPipe {
  send(message: { type: 'master'; level: number }): void;
  onOutputChanged(callback: (open: boolean) => void): () => void;
}

/**
 * The Master level the operator has set: 0 to 1, 1 at every start and never remembered, so the room cannot open dark by
 * surprise. Nothing but the fader sets it: no look, scene, link, macro or MIDI reaches this.
 */
export function createMasterStore() {
  let level = 1;
  let pipes: MasterPipe[] = [];
  const listeners = new Set<() => void>();
  const tell = (pipe: MasterPipe) => pipe.send({ type: 'master', level });
  return {
    get: () => level,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    /** A level that is not a number is ignored; the rest is held to 0..1. */
    set(next: number): void {
      if (!isMasterLevel(next)) return;
      const clamped = clampMaster(next);
      if (clamped === level) return;
      level = clamped;
      for (const pipe of pipes) tell(pipe);
      for (const listener of listeners) listener();
    },
    /**
     * Joins the projector windows. The level goes out now (a studio page that reloaded while a window stayed open must not
     * leave it dimmed behind a fader that says 100) and again whenever a window opens, so a wall opened later never shows 100
     * while the fader says 40. Returns the way out.
     */
    connect(next: MasterPipe[]): () => void {
      pipes = next;
      const offs = next.map(pipe => { tell(pipe); return pipe.onOutputChanged(open => { if (open) tell(pipe); }); });
      return () => { for (const off of offs) off(); if (pipes === next) pipes = []; };
    },
  };
}

export const master = createMasterStore();
