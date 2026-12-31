import { acceptGlide, startGlide } from '../core/glide';
import { useEffect, useRef, useState } from 'react';
import { keyOf } from '../commands/registry';
import { FrameTally } from '../map/playout';
import { MixRenderer, type MixFrame } from '../mix/MixRenderer';
import { HANDS, boardOf } from '../mix/mix';
import { acceptSignals, STALE_SIGNALS_MS } from '../react/signals';
import { applyMaster, clampMaster, isMasterLevel } from '../shared/master';

/** Each of the three pictures sent back: the mix and both decks. */
const PREVIEW = [720, 405] as const, PREVIEW_EVERY_MS = 40, REPORT_EVERY_MS = 1000;

/** The mix window: nothing but the picture. The studio window tells it what is on the decks and where the hands are. */
export default function MixOutput() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const bridge = window.studio?.mix, el = canvas.current;
    if (!el || !bridge) return;
    const tally = new FrameTally();
    let mix: MixRenderer;
    const report = () => bridge.sendState({ failed: [mix.failure(0), mix.failure(1)], phases: mix.phases, dropped: tally.dropped, dimmed: tally.dimmed });
    try { mix = new MixRenderer(el, report); } catch (error) { setFailure((error as Error).message); return; }
    window.__studioTest = { ...window.__studioTest, mixShares: () => mix.shares };
    const frame: MixFrame = { hands: HANDS, style: 'blend', follow: false, signals: {}, externalTempo: false };
    let height = 1080, heard = 0;
    const off = bridge.onMessage(message => {
      if (message.type === 'deck') { frame.hands = message.hands; mix.setDeck(message.side, message.project, boardOf(message.hands, message.side)); }
      else if (message.type === 'effects') { frame.hands = message.hands; mix.setMaster(message.project, boardOf(message.hands, 'master')); }
      else if (message.type === 'play') { frame.hands = message.hands; frame.style = message.style; frame.follow = message.follow; }
      else if (message.type === 'signals') { if (acceptSignals(message.signals)) { frame.signals = message.signals; frame.externalTempo = message.signals['tempo.external'] === 1; heard = performance.now(); } }
      else if (message.type === 'phases') mix.phases = message.phases;
      else if (message.type === 'quality') height = message.height;
      else if (message.type === 'blackout') mix.blackout = message.on === true;
      else if (message.type === 'glide') { if (acceptGlide(message.glide)) startGlide(message.glide); }
      else if (message.type === 'flashGuard') mix.flashGuard = message.on === true;
      else if (message.type === 'master' && isMasterLevel(message.level)) applyMaster(el, clampMaster(message.level));
    });
    const small = new OffscreenCanvas(PREVIEW[0] * 3, PREVIEW[1]), context = small.getContext('2d')!;
    let raf = 0, sent = 0, reported = 0, busy = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      // The studio window has stopped: nothing it last heard keeps driving the picture.
      if (heard && now - heard > STALE_SIGNALS_MS) { heard = 0; frame.signals = {}; frame.externalTempo = false; }
      if (!mix.due(now)) return;
      const width = Math.round(height * 16 / 9);
      mix.draw(frame, now, width, height); mix.toCanvas(width, height);
      tally.push(now, true, mix.light);
      if (now - reported >= REPORT_EVERY_MS) { reported = now; report(); }
      if (busy || now - sent < PREVIEW_EVERY_MS) return;
      sent = now; busy = true;
      void mix.sheetPixels(...PREVIEW).then(async pixels => {
        if (!pixels) return;
        context.putImageData(new ImageData(pixels, small.width, small.height), 0, 0);
        bridge.sendPreview(await (await small.convertToBlob({ type: 'image/jpeg', quality: .75 })).arrayBuffer(), tally.fps);
      }).catch(() => {}).finally(() => { busy = false; });
    };
    raf = requestAnimationFrame(tick);
    const key = (event: KeyboardEvent) => { if (keyOf(event) === 'B' && !event.repeat) { event.preventDefault(); bridge.toStudio({ type: 'blackout-toggle' }); } };
    window.addEventListener('keydown', key);
    bridge.ready();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); off(); mix.dispose(); };
  }, []);
  return <div className="live-output">{failure ? <p>{failure}</p> : <canvas ref={canvas} />}</div>;
}
