/**
 * Perform's live dials: the pinned settings of the clip in the focused zone, one group per layer. A turn is an ordinary
 * saved edit of the look (setSourceLayer), sent once a frame, that the wall applies to the playing clip without
 * restarting it. A look shared by several zones moves in all of them.
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import { accentOf } from './rack/device-look';
import type { EditAction } from '../map/editor';
import { EditGrouper } from '../map/undo-group';
import { snapParameter } from '../core/project';
import { liveDefinitions, liveTarget } from '../perform/live-dials';
import { Dial } from './MacroBar';
import { knobPinMenu, type KnobPinApi } from './KnobPinMenu';
import { knobPinsFor, type KnobPins } from '../map/knob-pins';
import type { LayerKind } from '../shared/types';

type Target = ReturnType<typeof liveTarget>;

export default function LiveDials({ target, running, shared, busy, dispatch, knobPins }: {
  /** The show's hand pins, so a right-click can show and clear them. */ knobPins?: KnobPins;
  target: Target; running: boolean; /** Zones playing this look (1 when it is not shared). */ shared: number[];
  /** Open for editing (Create or Perform's side panel), or still starting from an Apply: read-only here. */ busy: boolean;
  dispatch: (action: EditAction, merge: string) => boolean;
}) {
  const grouper = useRef(new EditGrouper());
  // The latest value of each setting turned since the last frame, per look and layer: one edit a frame, however fast the drag.
  const pending = useRef(new Map<string, { sourceId: string; layer: number; params: Record<string, number> }>()), frame = useRef<number | null>(null);
  const send = useRef(dispatch);
  send.current = dispatch;
  const flush = useRef(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    for (const { sourceId, layer, params } of pending.current.values()) send.current({ type: 'setSourceLayer', sourceId, layer, params }, grouper.current.key(`param-${sourceId}-${layer}-${Object.keys(params).join(',')}`));
    pending.current.clear();
  }).current;
  // Leaving Perform sends what is still waiting.
  useEffect(() => flush, []);

  if (!target) return <div className="pf-live-dials" role="group" aria-label="Live dials"><span className="pf-live-empty">{running ? 'Nothing to dial in this zone' : 'Select a clip to dial its look'}</span></div>;
  const pinApi = (kind: LayerKind): KnobPinApi => ({ kind, pins: knobPinsFor({ knobPins }, kind), set: (knob, key) => { dispatch({ type: 'setKnobPin', kind, knob, key }, `knob-pin-${performance.now()}`); } });
  const groups = target.layers.map((layer, index) => ({ layer, index, defs: liveDefinitions(layer) })).filter(g => g.defs.length);
  const start = () => grouper.current.begin();
  const end = () => { flush(); grouper.current.end(); };
  return <div className="pf-live-dials" role="group" aria-label="Live dials" data-zone={target.zone} style={groups[0] && { '--dev': accentOf(groups[0].layer, 'src') } as CSSProperties}>
    <div className="pf-live-head" title={shared.length > 1 ? `Zones ${shared.map(z => z + 1).join(', ')} play this look: a dial moves them all` : undefined}>
      <b>{target.zone + 1}</b><div><span>{target.clip.name}</span>
        {shared.length > 1 && <em>{shared.length} zones</em>}
        {busy && <em>Being edited</em>}</div>
    </div>
    {groups.length ? groups.map(({ layer, index, defs }) => <div className="pf-live-group" key={layer.id} style={{ '--dev': accentOf(layer, 'src') } as CSSProperties}>
      {groups.length > 1 && <span className="pf-live-layer">{layer.name}</span>}
      {defs.map(d => <Dial key={d.key} d={d} onContextMenu={knobPinMenu(pinApi(layer.kind), d)} value={layer.params[d.key] ?? d.default} disabled={busy} onStart={start} onEnd={end}
        onSet={(value, step) => {
          const at = `${target.sourceId}|${index}`, edit = pending.current.get(at) ?? { sourceId: target.sourceId, layer: index, params: {} };
          const next = snapParameter(d, value, step);
          // Pushed past an end, or back to where it is: nothing to save.
          if (!(d.key in edit.params) && next === (layer.params[d.key] ?? d.default)) return;
          edit.params[d.key] = next;
          pending.current.set(at, edit);
          frame.current ??= requestAnimationFrame(flush);
        }} />)}
    </div>) : <span className="pf-live-empty">No live dials: pin controls in Create</span>}
  </div>;
}
