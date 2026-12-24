import { useRef } from 'react';
import { isWall, type WallCorners } from '../live/wall';

const NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const START: WallCorners = [[.1, .1], [.9, .1], [.9, .9], [.1, .9]];
const NUDGE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Reverse: the four corners of the picture on the wall, dragged over the camera's own view. Arrow keys nudge, Shift for more. */
export default function WallCornersOverlay({ corners, onChange }: { corners: WallCorners | null; onChange: (corners: WallCorners) => void }) {
  const area = useRef<HTMLDivElement>(null), held = useRef<number | null>(null), shown = corners ?? START;
  const move = (index: number, x: number, y: number) => {
    const limit = (v: number) => Math.min(1, Math.max(0, v)), next = shown.map((p, i) => i === index ? [limit(x), limit(y)] : p) as WallCorners;
    // A folded or flat shape cannot carry a picture: the corner stops where it was.
    if (isWall(next)) onChange(next);
  };
  return <div className="wall-corners" ref={area}>
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><polygon points={shown.map(p => p.join(',')).join(' ')} /></svg>
    {shown.map(([x, y], i) => <button key={i} type="button" aria-label={`${NAMES[i]} corner`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
      onPointerDown={e => { held.current = i; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => { const box = area.current?.getBoundingClientRect(); if (held.current === i && box) move(i, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height); }}
      onLostPointerCapture={() => { held.current = null; }}
      onKeyDown={e => { const by = NUDGE[e.key]; if (!by) return; e.preventDefault(); const step = e.shiftKey ? .02 : .002; move(i, x + by[0] * step, y + by[1] * step * 16 / 9); }} />)}
  </div>;
}
