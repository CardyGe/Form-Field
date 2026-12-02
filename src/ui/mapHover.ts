/** Lights what a press at the pointer would grab, on the operator stage. It only draws; `pick` decides. Stage pixels; `k` is stage px per screen px. */
import { ringPx, traceRing } from '../map/draw';
import { pointOnSide } from '../map/outline';
import type { Picked } from '../map/gestures';
import { STAGE_SIZE, type Point, type ShowDocument } from '../map/show';

const px = (p: Point): Point => ({ x: p.x * STAGE_SIZE.width, y: p.y * STAGE_SIZE.height });

export function drawHover(ctx: CanvasRenderingContext2D, picked: Picked | null, show: ShowDocument, k: number, handlePx: number, boxPoint: Point | null): void {
  if (!picked || picked.kind === 'empty') return;
  ctx.save();
  draw(ctx, picked, show, k, handlePx, boxPoint);
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, picked: Exclude<Picked, { kind: 'empty' }>, show: ShowDocument, k: number, handlePx: number, boxPoint: Point | null): void {
  const ring = (at: Point, r: number) => { ctx.beginPath(); ctx.arc(at.x, at.y, r, 0, Math.PI * 2); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * k; ctx.stroke(); };
  if (picked.kind === 'box') { if (boxPoint) ring(boxPoint, handlePx * 0.9); return; }
  const shape = show.shapes.find(s => s.id === picked.shapeId);
  if (!shape) return;
  if (picked.kind === 'shape' || picked.kind === 'side') {
    ctx.beginPath(); for (const r of [shape.points, ...shape.holes]) traceRing(ctx, ringPx(r));
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5 * k; ctx.stroke();
    if (picked.kind === 'side') {
      const g = px(pointOnSide(picked.ring < 0 ? shape.points : shape.holes[picked.ring], picked.index, picked.t));
      ctx.beginPath(); ctx.arc(g.x, g.y, 5 * k, 0, Math.PI * 2); ctx.fillStyle = '#00e0ff'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5 * k; ctx.stroke();
    }
    return;
  }
  if (picked.kind === 'pin') {
    const q = shape.placement.pin?.[picked.index];
    if (q) ring(px(q), handlePx * 0.85);
    return;
  }
  const point = (picked.ring < 0 ? shape.points : shape.holes[picked.ring])?.[picked.index];
  if (!point) return;
  const h = picked.kind === 'handle' ? point[picked.which] : null;
  ring(px(h ? { x: point.x + h.x, y: point.y + h.y } : point), handlePx * 0.85);
}
