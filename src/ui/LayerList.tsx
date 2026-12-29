import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { layerLink } from '../core/layer-links';
import { carry } from '../rack/moving';
import type { Layer, ParameterDefinition } from '../shared/types';
import { Icon, Slider } from './LayerControls';
import MapMenu, { type MenuEntry } from './MapMenu';
import { accentOf } from './rack/device-look';

export const BLENDS: readonly [Layer['blend'], string][] = [['normal', 'Normal'], ['screen', 'Screen'], ['multiply', 'Multiply'], ['add', 'Light add'], ['source', 'Colour from below']];
const OPACITY: ParameterDefinition = { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: .01, default: 1, section: 'Material' };

/** Create's layers, the front one first: chips along the timeline, or rows with everything a layer has of its own. */
export function LayerList({ layers, selected, full, /** Why the only layer has to stay, where it does. */ keep, onSelect, onEye, edit, onVary, onMove, onCopy, onDelete, onStart, onEnd }: {
  layers: readonly Layer[]; selected?: string; /** No room for another. */ full: boolean; keep?: string; onSelect: (id: string) => void; onEye: (id: string, alone: boolean) => void; edit: (change: (l: Layer) => Layer, id: string) => void;
  onVary: (id: string) => void; onMove: (index: number, by: number) => void; onCopy: (id: string) => void; onDelete: (id: string) => void; onStart: () => void; onEnd: () => void;
}) {
  const list = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null), stays = layers.length <= 1 ? keep : undefined;
  const remove = (id: string) => { if (stays) return; onDelete(id); requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('.selected .layer-select')?.focus()); };
  const keys = (e: KeyboardEvent, id: string) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); if (!e.repeat) remove(id);
  };
  const entries = (layer: Layer): MenuEntry[] => { const at = layers.indexOf(layer); return [
    { kind: 'item', label: layer.visible ? 'Hide' : 'Show', onSelect: () => onEye(layer.id, false) }, { kind: 'item', label: 'Show alone', shortcut: '⌥-click the eye', disabled: layers.length < 2, onSelect: () => onEye(layer.id, true) }, { kind: 'item', label: 'Vary', onSelect: () => onVary(layer.id) }, { kind: 'separator' },
    { kind: 'item', label: 'Bring forward', disabled: at === layers.length - 1, onSelect: () => onMove(at, 1) }, { kind: 'item', label: 'Send backward', disabled: at === 0, onSelect: () => onMove(at, -1) },
    { kind: 'item', label: 'Duplicate', disabled: full, title: full ? 'A composition has four layers at most' : undefined, onSelect: () => onCopy(layer.id) }, { kind: 'separator' }, { kind: 'item', label: 'Delete', shortcut: '⌫', danger: true, disabled: !!stays, title: stays, onSelect: () => remove(layer.id) }]; };
  const shown = menu && layers.find(l => l.id === menu.id);
  return <><div ref={list} className="layer-list">{[...layers].reverse().map((layer, i) => {
    const index = layers.length - i - 1, on = selected === layer.id, held = !!layer.modulations.opacity?.range || layerLink(layer, 'opacity')?.on && layerLink(layer, 'opacity')?.mode === 'control', change = (n: number) => edit(l => carry(l, 'layer', 'opacity', n), layer.id);
    return <div key={layer.id} style={{ '--dev': accentOf(layer, 'src') } as CSSProperties} className={`layer-row ${on ? 'selected' : ''} ${layer.visible ? '' : 'layer-is-hidden'}`} onContextMenu={e => { e.preventDefault(); onSelect(layer.id); setMenu({ x: e.clientX, y: e.clientY, id: layer.id }); }}>
      <button type="button" className="layer-visibility" title={`${layer.visible ? 'Hide layer' : 'Show layer'} · ⌥-click to solo`} aria-label={layer.visible ? 'Hide layer' : 'Show layer'} onClick={e => onEye(layer.id, e.altKey)}><Icon name={layer.visible ? 'eye' : 'eyeOff'} size={15} /></button>
      <button type="button" className="layer-select" title={layer.visible ? layer.name : `${layer.name} · Hidden`} aria-description={layer.visible ? 'Visible layer' : 'Hidden layer'} aria-label={`Select ${layer.name}`} aria-pressed={on} onClick={() => onSelect(layer.id)} onKeyDown={e => keys(e, layer.id)}><span className={`layer-glyph ${layer.kind}`}><Icon name={layer.kind} size={18} /></span><span className="layer-name"><strong>{layer.name}</strong></span></button>
      <label className="layer-blend" title="How it lies on the layers below"><span>{BLENDS.find(([id]) => id === layer.blend)?.[1]}</span><select aria-label={`${layer.name}: blending`} value={layer.blend} onChange={e => edit(l => ({ ...l, blend: e.target.value as Layer['blend'] }), layer.id)}>{BLENDS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <div className="layer-opacity"><Slider definition={OPACITY} value={layer.opacity} label={`${layer.name}: opacity`} read={`${Math.round(layer.opacity * 100)}%`} title={held ? 'Moving by itself now' : 'Opacity · double-click for 100%'} disabled={held} onChange={change} onDoubleClick={() => { onStart(); change(1); onEnd(); }} onStart={onStart} onEnd={onEnd} /><output>{Math.round(layer.opacity * 100)}%</output></div>
      <button type="button" className="icon-button layer-randomize" title={`Vary ${layer.name}`} aria-label={`Randomize ${layer.name}`} onClick={() => onVary(layer.id)}><Icon name="shuffle" size={14} /></button>
      <div className="layer-order"><button type="button" title="Move layer forward" disabled={index === layers.length - 1} onClick={() => onMove(index, 1)}><Icon name="up" size={12} /></button><button type="button" title="Move layer backward" disabled={index === 0} onClick={() => onMove(index, -1)}><Icon name="down" size={12} /></button></div>
      <button type="button" className="icon-button layer-delete" title={stays ?? `Delete ${layer.name} · ⌫`} aria-label={`Delete ${layer.name}`} disabled={!!stays} onClick={() => remove(layer.id)}><Icon name="close" size={12} /></button>
    </div>; })}</div>
    {menu && shown && <MapMenu className="lib-menu" x={menu.x} y={menu.y} label={shown.name} entries={entries(shown)} onClose={() => setMenu(null)} />}</>;
}
