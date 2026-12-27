import { useEffect, useMemo, useRef } from 'react';
import { knobOfCc } from '../map/knob-layout';
import { knobPinsFor } from '../map/knob-pins';
import { publishFollow } from './midi-follow-store';
import { knobSlot, type PlayedKnob } from './useRackKnobs';
import { activeMapMidiFinish, isMorphogenCc, knobsIdleNote, mapMidiBindings, mapMidiLayer, MapMidiPickup, withoutMorphogen, type MapMidiBinding } from '../map/midimix';
import { morphogenModeOn } from './useMorphogenMidimix';
import { isShapeLocked, isShapeShown, type Shape, type ShowDocument } from '../map/show';
import { EditGrouper } from '../map/undo-group';
import { performService } from '../perform/service';
import { studioMidi } from '../react/engine';
import { isMidimix } from '../react/midimix';
import type { Layer } from '../shared/types';
import type { KnobSlot } from '../map/knob-layout';
import { mapActions } from './mapActions';
import { useLearning } from './react-learn';
import type { useMap } from './useMap';

type Map = ReturnType<typeof useMap>;
interface Focus {
  key: string;
  shape: Shape;
  index: number;
  layer: Layer | undefined;
  bindings: MapMidiBinding[];
}

function focusOf(show: ShowDocument, shapeId: string | null, layerId: string | undefined, finish: string | undefined): Focus | null {
  const shape = show.shapes.find(item => item.id === shapeId);
  if (!shape || shape.blocker || isShapeLocked(show, shape) || !isShapeShown(show, shape)) return null;
  const source = show.sources.find(item => item.id === shape.sourceId);
  const index = source ? mapMidiLayer(source.project.layers, layerId) : 0;
  const layer = source?.project.layers[index];
  const bindings = mapMidiBindings(show, shape.id, shape.sourceId, index, layer, finish);
  const key = JSON.stringify([shape.id, layer?.id, layer?.kind, bindings.map(binding => [binding.cc, binding.key])]);
  return { key, shape, index, layer, bindings };
}

function valueOf(focus: Focus, binding: MapMidiBinding): number | undefined {
  return binding.kind === 'shape' ? focus.shape[binding.key] : focus.layer?.params[binding.key];
}

/** The knobs the rack has of its own just now, from the first one on: an effect's take all three rows, a panel's the top one. */
export interface RackPlays { title: string; rows: string[]; knobs: (PlayedKnob | null)[] }

/** all: every shape sharing the instrument moves with it, as with the dials on screen. */
export function useMapMidi(map: Map, shapeId: string | null, layer: Layer | undefined, setNote: (text: string | null) => void, all: boolean, rack: RackPlays | null) {
  const learning = useLearning() !== null;
  const layerId = layer?.id;
  // Keep the finish assigned for this selection, including when the knob turns its amount down to zero.
  const finish = useMemo(() => activeMapMidiFinish(layer), [shapeId, layerId, layer?.kind]);
  const focus = focusOf(map.show, shapeId, layerId, finish);
  const latest = useRef({ map, focus, layerId, finish, learning, setNote, all, rack });
  latest.current = { map, focus, layerId, finish, learning, setNote, all, rack };
  const theirs = (cc: number) => (knobOfCc(cc) ?? 24) < (latest.current.rack?.knobs.length ?? 0);
  const pickupRef = useRef(new MapMidiPickup()), publishRef = useRef(() => {});
  publishRef.current = () => {
    const { focus: f, map: m, learning: busy } = latest.current;
    const idle = knobsIdleNote({ running: performService().running, screenOpen: performService().screenOpen, preview: m.dragging(), learning: busy });
    const bindings = f && !idle ? withoutMorphogen(f.bindings, morphogenModeOn()).filter(b => !theirs(b.cc)) : [], played = idle ? null : latest.current.rack, knobs = played?.knobs ?? [];
    const slots = Array.from({ length: 24 }, (_, knob): KnobSlot | null => {
      if (knob < knobs.length) return knobSlot(knobs[knob]);
      const b = bindings.find(item => item.kind === 'param' && knobOfCc(item.cc) === knob);
      return b && f ? { knob, cc: b.cc, control: b.control, layer: f.index, key: b.key, label: b.label, min: b.min, max: b.max, step: b.step } : null;
    });
    publishFollow({
      surface: 'map', title: f?.shape.name ?? '', ...(played ? { rows: played.rows, texts: slots.map((_, i) => knobs[i]?.read ?? null) } : {}), note: idle ?? (f ? null : 'Select a shape'), slots, kinds: slots.map((slot, i) => slot && i >= knobs.length && f?.layer?.kind || null),
      values: slots.map((slot, i) => i < knobs.length ? knobs[i]?.value ?? null : slot && f?.layer ? f.layer.params[slot.key] ?? null : null),
      turn: slots.map((slot, i) => slot && i >= knobs.length && f?.layer ? pickupRef.current.direction(slot, f.layer.params[slot.key]) ?? null : null),
      waiting: slots.map((slot, i) => !!slot && i >= knobs.length && pickupRef.current.caught(slot.cc) === false), pinned: slots.map((slot, i) => !!slot && i >= knobs.length && !!f?.layer && knobPinsFor(latest.current.map.currentShow(), f.layer.kind)[slot.knob] === slot.key),
      faders: bindings.filter(item => item.kind === 'shape').map(item => ({ label: `${item.control} · ${item.label}` })),
    }, (kind, knob, key) => { latest.current.map.dispatch({ type: 'setKnobPin', kind, knob, key }); });
  };
  useEffect(() => { publishRef.current(); });
  useEffect(() => () => publishFollow(null), []);

  useEffect(() => {
    const midi = studioMidi(), release = midi.retain();
    const pickup = pickupRef.current, group = new EditGrouper();
    const pending = new Map<number, number>();
    let lastEdit = -Infinity, key: string | undefined, frame = 0, input: MIDIInput | undefined;

    function reset() {
      pickup.reset();
      group.end();
      pending.clear();
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function current() {
      const state = latest.current;
      if (!state.focus || state.learning || !state.map.loaded || state.map.dragging() || performService().running || performService().screenOpen) return null;
      const show = state.map.currentShow();
      if (show === state.map.show) return state.focus;
      const target = focusOf(show, state.focus.shape.id, state.layerId, state.finish);
      if (target?.key !== state.focus.key || target?.shape.sourceId !== state.focus.shape.sourceId) return null;
      return target;
    }

    function flush() {
      frame = 0;
      const target = current();
      if (!target || target.key !== key) { reset(); return; }
      const { map, setNote } = latest.current;
      const params: Record<string, number> = {};
      let brightness: number | undefined, softEdge: number | undefined;
      for (const binding of target.bindings) {
        const value = pending.get(binding.cc);
        if (value === undefined || value === valueOf(target, binding)) continue;
        if (binding.kind === 'param') params[binding.key] = value;
        else if (binding.key === 'brightness') brightness = value;
        else softEdge = value;
      }
      pending.clear();
      if (!Object.keys(params).length && brightness === undefined && softEdge === undefined) return;

      const now = performance.now();
      if (now - lastEdit > 400) group.end();
      lastEdit = now;
      group.begin();
      const merge = group.key('midimix');
      const shapeId = target.shape.id;
      let sourceId = target.shape.sourceId;
      if (sourceId && Object.keys(params).length) {
        const show = map.currentShow();
        if (!latest.current.all && show.shapes.some(shape => shape.id !== shapeId && shape.sourceId === sourceId)) {
          const copy = mapActions(map).separate(shapeId, merge);
          sourceId = copy?.id ?? null;
          if (!copy) pickup.reset();
          if (copy?.left) setNote(`${copy.left} of the effect's reactions stayed with the other shapes because the show reached its reaction limit.`);
        }
        if (sourceId && !map.dispatch({ type: 'setSourceLayer', sourceId, layer: target.index, params }, merge)) pickup.reset();
      }
      if (brightness !== undefined) map.dispatch({ type: 'setLook', shapeId, brightness }, merge);
      if (softEdge !== undefined) map.dispatch({ type: 'setSoftEdge', shapeId, px: softEdge }, merge);
    }

    const unwatch = midi.watchPorts(() => {
      const ports = midi.inputs;
      const next = input && ports.includes(input) ? input : ports.find(isMidimix);
      if (input === next) return;
      input = next;
      reset();
    });
    const unlisten = midi.listen((bytes, port) => {
      if (port !== input || bytes.length !== 3 || bytes[0] !== 0xb0) return;
      if (theirs(bytes[1])) { pickup.forget(bytes[1]); return; }
      if (morphogenModeOn() && isMorphogenCc(bytes[1])) pickup.forget(bytes[1]);
      const target = current();
      if (target?.key !== key) { reset(); key = target?.key; }
      if (!target) return;
      const binding = withoutMorphogen(target.bindings, morphogenModeOn()).find(item => item.cc === bytes[1]);
      if (!binding) return;
      const value = pending.get(binding.cc) ?? valueOf(target, binding);
      if (value === undefined) return;
      const next = pickup.move(binding, bytes[2] / 127, value);
      publishRef.current();
      if (next === undefined) return;
      pending.set(binding.cc, next);
      if (!frame) frame = requestAnimationFrame(flush);
    });
    return () => { reset(); unlisten(); unwatch(); release(); };
  }, []);

  return { shown: !!focus };
}
