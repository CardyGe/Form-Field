/** The mouse cursor over the operator stage, from what a press would grab. Pure, so the rules are tested. */
import type { Picked } from './gestures';

export function hoverCursor(picked: Picked | null, opts: { tool: string; alt: boolean; cornersMode: boolean }): string {
  if (opts.tool !== 'select' || opts.cornersMode) return 'crosshair';
  switch (picked?.kind) {
    case 'box': return picked.handle === 'turn' ? 'grab' : picked.handle === 'nw' || picked.handle === 'se' ? 'nwse-resize' : 'nesw-resize';
    case 'point': case 'handle': case 'pin': return 'pointer';
    case 'shape': case 'side': return opts.alt ? 'copy' : 'move';
    default: return 'default';
  }
}
