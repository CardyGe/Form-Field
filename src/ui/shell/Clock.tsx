import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { reactivity, reactivityIfStarted, type ReactivityEngine } from '../../react/engine';
import { BPM_RANGE, type SavedTempoSource } from '../../react/tempo';
import { performService } from '../../perform/service';
import { BEATS_PER_BAR } from '../../perform/types';

/** How often the readout, the beat lights and the state word are redrawn. */
export const SHELL_REDRAW_MS = 1000 / 15;
/** Outside a show the word names where the tempo comes from; during one it is the show clock's own word, as Perform shows it. */
const SOURCE_WORDS: Record<SavedTempoSource, string> = { beat: 'BEAT', tap: 'TAP', midi: 'MIDI', fixed: 'FIXED' };

/**
 * Calls `draw` a few times a second with the engine, once something has started it. Only reads: it never subscribes,
 * so the top bar is never the reason the engine runs or the microphone is open. Nothing here sets React state per frame.
 */
export function useEngineTicks(draw: (engine: ReactivityEngine | null) => void, onEngine?: (engine: ReactivityEngine) => () => void) {
  const drawRef = useRef(draw), engineRef = useRef(onEngine);
  drawRef.current = draw; engineRef.current = onEngine;
  useEffect(() => {
    let engine: ReactivityEngine | null = null, offs: (() => void)[] = [];
    const tick = () => {
      const started = reactivityIfStarted();
      if (started && started !== engine) {
        engine = started;
        offs = engineRef.current ? [engineRef.current(started)] : [];
      }
      drawRef.current(engine);
    };
    tick();
    const timer = setInterval(tick, SHELL_REDRAW_MS);
    return () => { clearInterval(timer); for (const off of offs) off(); };
  }, []);
}

const onShowChange = (listen: () => void) => performService().subscribe(listen);
const showRunning = () => performService().running;

/** The one clock for every workspace: BPM (click to type one), the beat, Tap, Resync and the clock's state. */
export function Clock() {
  const bpm = useRef<HTMLSpanElement>(null), beats = useRef<HTMLSpanElement>(null), word = useRef<HTMLSpanElement>(null);
  const half = useRef<HTMLButtonElement>(null), double = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  // Only a change of running re-renders: the service publishes its view many times a second during a show.
  const running = useSyncExternalStore(onShowChange, showRunning);
  const shown = useRef({ bpm: '', beat: -2, word: '' });

  useEngineTicks(engine => {
    const now = shown.current;
    let text = 'Set', beat = -1, state = '', tone = '';
    if (engine) {
      const snap = engine.tempo.snapshot(performance.now() / 1000);
      text = snap.bpm.toFixed(1);
      beat = ((Math.floor(snap.beats + 1e-9) - snap.barOffset) % BEATS_PER_BAR + BEATS_PER_BAR) % BEATS_PER_BAR;
      const service = performService();
      // A MIDI clock that leads the show reads as MANUAL to the follow clock: say MIDI, and Follow has nothing to offer.
      if (service.running) { const leads = service.view().midiClock === 'leading'; state = leads ? 'MIDI' : snap.state.toUpperCase(); tone = leads ? 'locked' : snap.state; }
      else { const heard = engine.listening && engine.audio.status.state === 'on' ? engine.tempo.hearing : null; state = heard === 'locked' ? 'LOCKED' : heard ? 'LISTENING' : SOURCE_WORDS[engine.prefs.tempo]; tone = heard ?? 'source'; }
    }
    // MIDI clock keeps its own tempo.
    for (const { current } of [half, double]) if (current) current.disabled = engine?.tempo.source === 'midi';
    if (bpm.current && text !== now.bpm) { bpm.current.textContent = text; now.bpm = text; }
    if (beats.current && beat !== now.beat) { [...beats.current.children].forEach((light, i) => light.classList.toggle('on', i === beat)); now.beat = beat; }
    if (word.current && state !== now.word) { word.current.textContent = state; word.current.dataset.tone = tone; now.word = state; }
  });

  const tap = () => { const service = performService(); if (service.running) service.action({ type: 'tap' }); else reactivity().tap(); };
  const resync = () => { const service = performService(); if (service.running) service.action({ type: 'downbeat' }); else reactivity().setBarStart(); };
  const cancelled = useRef(false);
  // As the sound strips' BPM field: only the tempo changes, never the saved tempo source.
  const commit = (value: string) => {
    setEditing(false);
    if (cancelled.current) { cancelled.current = false; return; }
    const typed = Number(value);
    if (value.trim() && Number.isFinite(typed)) reactivity().setPrefs({ bpm: Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, typed)) });
  };

  return <div className="tb-clock" role="group" aria-label="Clock">
    {editing && <input className="tb-bpm-input" aria-label="Type a tempo" type="number" min={BPM_RANGE.min} max={BPM_RANGE.max} step="0.1" autoFocus
      defaultValue={reactivityIfStarted()?.tempo.bpm.toFixed(1) ?? ''}
      onBlur={e => commit(e.currentTarget.value)}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.stopPropagation(); cancelled.current = true; e.currentTarget.blur(); } }} />}
    {/* Kept mounted while typing, so the readout drawn into it is never lost. */}
    <button type="button" className="tb-bpm" aria-label="BPM" hidden={editing} disabled={running}
      title={running ? 'During a show the tempo follows the music: use Tap or Resync' : 'Type a tempo'}
      onClick={() => setEditing(true)}><span ref={bpm}>Set</span><small>BPM</small></button>
    <button type="button" className="tb-chip tb-scale" aria-label="Half the tempo" title="Half the tempo" ref={half} onClick={() => reactivity().scaleTempo(0.5)}>÷2</button>
    <button type="button" className="tb-chip tb-scale" aria-label="Double the tempo" title="Double the tempo" ref={double} onClick={() => reactivity().scaleTempo(2)}>×2</button>
    <span className="tb-beats" ref={beats} aria-hidden="true"><i /><i /><i /><i /></span>
    <button type="button" className="tb-chip" title="Tap on the beat" onClick={tap}>Tap</button>
    <button type="button" className="tb-chip" title={running ? 'Press exactly on the real downbeat · Solo + Bank ◀' : 'The bar starts on this beat'} onClick={resync}>Resync</button>
    <span className="tb-word" ref={word} title={running ? 'How the show clock is keeping time: locked to the music, holding, or set by hand' : 'Where the tempo comes from: locked to the music, listening for its beat, or the source set under Sound'} />
  </div>;
}
