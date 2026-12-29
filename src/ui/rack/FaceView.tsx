import { useRef, useState, type PointerEvent } from 'react';
import { definitionOf, readSetting, writeSetting, type DeviceId } from '../../rack/dials';
import { fineStep, snapParameter } from '../../core/project';
import { unitsOf } from '../../rack/units';
import { moves } from '../../react/links';
import type { Layer } from '../../shared/types';
import type { Face } from './faces';

/** A device's own display: its settings drawn as a picture, with dots to drag. The same settings are cells and dials too. */
export function FaceView({ face, layer, device, w, h, edit, onStart, onEnd }: { face: Face; layer: Layer; device: DeviceId; w: number; h: number; edit(change: (l: Layer) => Layer): void; onStart(): void; onEnd(): void }) {
  const read = (key: string) => readSetting(layer, device, key), svg = useRef<SVGSVGElement>(null);
  const held = useRef<{ dot: string; x: number; y: number; scale: number; at: [number, number]; v: Record<string, number>; begun: boolean } | null>(null), [over, setOver] = useState<string | null>(null);
  const start = () => Object.fromEntries([...face.keys, ...face.reads ?? []].map(key => [key, read(key)]));
  const dotOf = (e: PointerEvent) => (e.target as Element).closest<SVGElement>('[data-dot]')?.dataset.dot ?? null;
  /** What a dot moves, told by moving it a little. */
  const keysOf = (dot: string) => Object.keys(face.drag(dot, { dx: 1, dy: 1, x: w / 2, y: 4, w, h, v: start() }));
  const drop = () => { if (held.current) { if (held.current.begun) onEnd(); held.current = null; setOver(null); } };
  const move = (e: PointerEvent) => {
    const from = held.current;
    if (!from) { setOver(dotOf(e)); return; }
    const by = from.scale * (e.shiftKey ? .1 : 1), dx = (e.clientX - from.x) * by, dy = (e.clientY - from.y) * by;
    if (!from.begun) { if (!dx && !dy) return; from.begun = true; onStart(); }
    const next = face.drag(from.dot, { dx, dy, x: from.at[0], y: from.at[1], w, h, v: from.v });
    edit(l => Object.entries(next).reduce((to, [key, value]) => {
      const d = definitionOf(l, key);
      return !d || value === undefined || !Number.isFinite(value) || moves(l, key) ? to : writeSetting(to, device, key, snapParameter(d, value, e.shiftKey ? fineStep(d) : d.step));
    }, l));
  };
  const named = !over ? [] : keysOf(over).flatMap(key => { const d = definitionOf(layer, key); return d ? [`${d.label} ${unitsOf(d).show(read(key))}`] : []; });
  return <div className="rk-face" style={{ background: face.glass, width: w }}>
    <svg ref={svg} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" onPointerLeave={() => { if (!held.current) setOver(null); }}
      onPointerDown={e => {
        const dot = dotOf(e), box = svg.current!.getScreenCTM();
        if (!dot || !box || e.button !== 0) return;
        svg.current!.setPointerCapture(e.pointerId);
        held.current = { dot, x: e.clientX, y: e.clientY, scale: 1 / box.a, at: [(e.clientX - box.e) / box.a, (e.clientY - box.f) / box.d], v: start(), begun: false };
      }}
      onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop} dangerouslySetInnerHTML={{ __html: face.draw(read, w, h) }} />
    {named.length > 0 && <span className="rk-reading">{named.join(' · ')}</span>}
  </div>;
}
