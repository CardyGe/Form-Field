/**
 * The strip under the stage, always visible: the scenes and Show, a popover for what acts on the whole show (triggers,
 * and reactions only a scene not on screen uses). Sound, MIDI and tempo are in the top bar, the same on every screen.
 * What a single shape reacts to is in that shape's Sound tab.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { useMap } from './useMap';
import MapScenes from './MapScenes';
import MapReactivity from './MapReactivity';

type Map = ReturnType<typeof useMap>;

/** children: the status footer (alerts and the Output guard), which sits at the strip's right end. */
export default function MapSoundStrip({ map, children }: { map: Map; children?: ReactNode }) {
  const [showOpen, setShowOpen] = useState(false);
  const pop = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  // Map keeps the engine running while it is on screen, so the top bar's tempo follows the beat and its menu's meters move.
  useEffect(() => { map.setReactivityPanel(true); return () => map.setReactivityPanel(false); }, []);
  useEffect(() => {
    if (!showOpen) return;
    const away = (e: PointerEvent) => { if (!pop.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setShowOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setShowOpen(false); } };
    window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
  }, [showOpen]);
  const count = map.show.triggers.length;
  return <div className="map-sound-strip" role="region" aria-label="Scenes">
    <MapScenes map={map} />
    <button ref={button} className={`text-button ${showOpen ? 'live-toggle on' : ''}`} aria-label="Show-wide sound and triggers" aria-expanded={showOpen}
      title="Triggers, and reactions only a scene not on screen uses" onClick={() => setShowOpen(o => !o)}>Show{count ? <small> · {count}</small> : null}</button>
    {showOpen && <div ref={pop} className="map-show-pop" role="dialog" aria-label="Show-wide sound and triggers"><MapReactivity map={map} /></div>}
    {children}
  </div>;
}
