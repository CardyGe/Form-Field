/**
 * How a real knob takes over a setting it does not match, without a jump and without a dead stretch: the first touch only
 * says where the knob is, and from then on the setting moves in proportion to the travel left on that side. Both arrive
 * at either end together, and from there they are one. Everything here is a share of the range, 0 to 1.
 */
interface Held { position: number; id: string; at: number }

/** The most a setting moves for each part of the knob's own travel. */
const MOST = 6;

export class ScaledPickup {
  private readonly held = new Map<number, Held>();

  /** Forgets where a knob is: another mode has been turning it. */
  forget(cc: number): void { this.held.delete(cc); }
  reset(): void { this.held.clear(); }
  /** Where the knob itself stands; undefined until it has moved. */
  position(cc: number): number | undefined { return this.held.get(cc)?.position; }

  /**
   * The knob moved. `id` names what it plays now, `current` where that stands and `step` its smallest step. Returns the new
   * place, or undefined when nothing should move. The place is not rounded, so a setting with coarse steps still gets there.
   */
  move(cc: number, id: string, position: number, current: number, step = 0): number | undefined {
    const last = this.held.get(cc);
    if (!last || last.position === position) { if (!last) this.held.set(cc, { position, id, at: current }); return undefined; }
    // Changed by the mouse, undo or a snapshot since, or another setting altogether: carry on from where that is.
    const from = last.id === id && Math.abs(last.at - current) <= step * .51 + 1e-6 ? last.at : current;
    const room = position > last.position ? 1 - last.position : last.position;
    const left = position > last.position ? 1 - from : -from;
    // Close to its end stop a knob far from its setting has almost no travel left: it closes part of the gap, and the next
    // sweep does the rest, rather than jump there in one tick.
    const share = Math.min(Math.abs(left) * Math.abs(position - last.position) / room, MOST * Math.abs(position - last.position));
    const at = from + Math.sign(left) * share;
    this.held.set(cc, { position, id, at });
    return at;
  }
}
