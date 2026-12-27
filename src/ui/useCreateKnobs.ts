import { useEffect, useMemo } from 'react';
import { rackEffects, rackKnobs } from '../rack/knobs';
import { effectOf, type DeviceId } from '../rack/dials';
import { visibleParameterDefinitions } from '../core/project';
import type { Layer } from '../shared/types';
import { getFollow, publishFollow } from './midi-follow-store';
import { rackState, useRack } from './rack/rack-store';
import { knobSlot, layerKnob, usableKnob, useRackKnobs, type PlayedKnob } from './useRackKnobs';
import { useLearning } from './react-learn';

/**
 * The MIDImix plays Create's rack: the selected device's dials, its next settings and the effect amounts.
 */
export function useCreateKnobs({ active, layer, taken, read, edit, onStart, onEnd }: {
  /** Create is on screen, with nothing over it that would be edited unseen. */ active: boolean;
  /** The controls a link or a trigger listens to: those are theirs. */ taken: ReadonlySet<number>;
  layer: Layer | undefined; /** The selected layer as it is this moment, ahead of the next render. */ read: () => Layer | undefined;
  edit: (change: (l: Layer) => Layer) => void; onStart: () => void; onEnd: () => void;
}): void {
  const { device, sets } = useRack(), learning = useLearning() !== null, on = active && !learning;
  const knobsOf = (layer: Layer, device: DeviceId, sets: ReturnType<typeof rackState>['sets']) => {
    const effects = rackEffects(layer, visibleParameterDefinitions(layer), sets), ids: DeviceId[] = ['src', ...effects.map(e => e.id), 'layer'], at = ids.includes(device) ? device : 'src';
    return { ids, at, knobs: rackKnobs(layer, at, effects, sets).map((k): PlayedKnob | null => k && layerKnob(layer, k, edit, k.knob >= 16 ? effectOf(k.device)!.label : undefined)) };
  };
  const shown = useMemo(() => layer ? knobsOf(layer, device, sets) : null, [layer, device, sets]);

  useEffect(() => {
    if (!active) return;
    if (!layer || !shown) return publishFollow({ surface: 'create', title: '', note: 'Add a layer first', slots: Array(24).fill(null), kinds: Array(24).fill(null), values: [], turn: [], waiting: [], pinned: [], faders: [] });
    const knobs = shown.knobs.map(k => usableKnob(k, taken)), title = shown.at === 'src' ? layer.name : effectOf(shown.at)?.label ?? 'Layer';
    publishFollow({ surface: 'create', title, note: learning ? 'Knobs wait while a setting learns' : null, rows: [title, 'More', 'Effect amounts'], slots: knobs.map(knobSlot),
      kinds: Array(24).fill(null), values: knobs.map(k => k && k.value), texts: knobs.map(k => k && k.read), turn: Array(24).fill(null), waiting: Array(24).fill(false), pinned: Array(24).fill(false), faders: [] });
  }, [active, layer, shown, learning, taken]);
  // Only what Create put there is cleared: Map and Perform publish their own.
  useEffect(() => active ? () => { if (getFollow()?.surface === 'create') publishFollow(null); } : undefined, [active]);
  useRackKnobs({ active: on, taken, ids: shown?.ids ?? [], at: shown?.at ?? 'src', onStart, onEnd, read: () => { const now = read(), { device, sets } = rackState(); return now ? knobsOf(now, device, sets).knobs : []; } });
}
