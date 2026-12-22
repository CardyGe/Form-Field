import { useEffect, useRef } from 'react';
import { isMorphogenCc, MapMidiPickup } from '../map/midimix';
import { knobPinsFor } from '../map/knob-pins';
import { publishFollow } from './midi-follow-store';
import { performKnobSlots, routeKnob } from '../perform/knobs';
import type { liveTarget } from '../perform/live-dials';
import { studioMidi } from '../react/engine';
import { isMidimix } from '../react/midimix';
import { EditGrouper } from '../map/undo-group';
import { morphogenModeOn } from './useMorphogenMidimix';
import { useLearning } from './react-learn';
import type { useMap } from './useMap';

/**
 * Perform's knobs follow the selected clip (the one the live dials show): a turn is a saved edit of the look, sent once a frame,
 * with pickup so a knob never makes the picture jump. It works with the show running and with it stopped (the selected cell).
 */
export function usePerformKnobs(map: ReturnType<typeof useMap>, shown: ReturnType<typeof liveTarget>, busy: boolean): void {
  // A look that is open for editing or still applying is not the knobs' to change; they wait, and the overlay says so.
  const target = busy ? null : shown;
  const learning = useLearning() !== null;
  const slots = performKnobSlots(target, map.show);
  const key = JSON.stringify([target?.sourceId, target?.zone, slots.map(slot => slot && [slot.cc, slot.key, slot.layer])]);
  const latest = useRef({ map, target, slots, key, learning, busy });
  latest.current = { map, target, slots, key, learning, busy };
  const pickupRef = useRef(new MapMidiPickup()), publishRef = useRef(() => {});
  publishRef.current = () => {
    const { map: m, target: t, slots: s, busy: b } = latest.current;
    const layers = t ? m.currentShow().sources.find(source => source.id === t.sourceId)?.project.layers : undefined;
    const live = s.map(slot => slot && routeKnob(true, slot.cc, s, morphogenModeOn()) ? slot : null);
    publishFollow({
      surface: 'perform', title: t?.clip.name ?? '', note: t ? null : b ? 'Look is open for editing' : 'Select a clip', slots: live, kinds: live.map(slot => slot && layers?.[slot.layer]?.kind || null),
      values: live.map(slot => slot ? layers?.[slot.layer]?.params[slot.key] ?? null : null),
      turn: live.map((slot, i) => slot ? pickupRef.current.direction(slot, layers?.[slot.layer]?.params[slot.key] ?? 0) ?? null : null),
      waiting: live.map(slot => !!slot && pickupRef.current.caught(slot.cc) === false), pinned: live.map(slot => !!slot && !!layers?.[slot.layer] && knobPinsFor(m.currentShow(), layers[slot.layer].kind)[slot.knob] === slot.key),
      faders: Array.from({ length: 8 }, (_, i) => ({ label: `Zone ${i + 1}` })),
    }, (kind, knob, key) => { latest.current.map.dispatch({ type: 'setKnobPin', kind, knob, key }); });
  };
  useEffect(() => { publishRef.current(); });
  useEffect(() => () => publishFollow(null), []);

  useEffect(() => {
    const midi = studioMidi(), release = midi.retain();
    const pickup = pickupRef.current, group = new EditGrouper();
    const pending = new Map<number, number>();
    let lastEdit = -Infinity, seen: string | undefined, frame = 0, input: MIDIInput | undefined;

    function reset() { pickup.reset(); group.end(); pending.clear(); cancelAnimationFrame(frame); frame = 0; }
    const valueOf = (slot: { key: string; layer: number }) => {
      const { map: m, target: t } = latest.current;
      return t ? m.currentShow().sources.find(source => source.id === t.sourceId)?.project.layers[slot.layer]?.params[slot.key] : undefined;
    };

    function flush() {
      frame = 0;
      const { map: m, target: t, slots: s, key: k, learning: busy } = latest.current;
      if (!t || busy || k !== seen) { reset(); return; }
      const byLayer = new Map<number, Record<string, number>>();
      for (const slot of s) {
        if (!slot) continue;
        const value = pending.get(slot.cc);
        if (value === undefined || value === valueOf(slot)) continue;
        byLayer.set(slot.layer, { ...byLayer.get(slot.layer), [slot.key]: value });
      }
      pending.clear();
      if (!byLayer.size) return;
      const now = performance.now();
      if (now - lastEdit > 400) group.end();
      lastEdit = now;
      group.begin();
      const merge = group.key('midimix');
      for (const [layer, params] of byLayer) if (!m.dispatch({ type: 'setSourceLayer', sourceId: t.sourceId, layer, params }, merge)) pickup.reset();
    }

    const unwatch = midi.watchPorts(() => {
      const ports = midi.inputs, next = input && ports.includes(input) ? input : ports.find(isMidimix);
      if (input === next) return;
      input = next;
      reset();
    });
    const unlisten = midi.listen((bytes, port) => {
      if (bytes.length !== 3 || bytes[0] !== 0xb0) return;
      const { slots: s, key: k, learning: busy } = latest.current;
      if (k !== seen) { reset(); seen = k; }
      if (morphogenModeOn() && isMorphogenCc(bytes[1]) && port === input) pickup.forget(bytes[1]);
      const slot = routeKnob(port === input, bytes[1], s, morphogenModeOn());
      if (!slot || busy) return;
      const value = pending.get(slot.cc) ?? valueOf(slot);
      if (value === undefined) return;
      const next = pickup.move({ ...slot, kind: 'param' }, bytes[2] / 127, value);
      if (next === undefined) { publishRef.current(); return; }
      pending.set(slot.cc, next);
      publishRef.current();
      if (!frame) frame = requestAnimationFrame(flush);
    });
    return () => { reset(); unlisten(); unwatch(); release(); };
  }, []);
}
