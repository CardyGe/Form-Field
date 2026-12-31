import { acceptGlide, startGlide } from '../core/glide';
import { useEffect, useRef, useState } from 'react';
import { keyOf } from '../commands/registry';
import { Stage } from '../live/Stage';
import { validateLiveSettings } from '../live/settings';
import { FrameTally } from '../map/playout';
import { acceptSignals, STALE_SIGNALS_MS } from '../react/signals';
import { applyMaster, clampMaster, isMasterLevel } from '../shared/master';
import { setInstallation } from '../meridian/installation-state';

const PREVIEW = [480, 270] as const;
const PREVIEW_EVERY_MS = 100;

/** The artwork window: nothing but the picture. It is told what to do by the studio window. */
export default function LiveOutput() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const bridge = window.studio?.live;
    if (!canvas.current || !bridge) return;
    let stage: Stage;
    try { stage = new Stage(canvas.current, { limitFlashes: true, projects: true }); } catch (error) { setFailure((error as Error).message); return; }
    let latest = validateLiveSettings(null), heard = 0;
    // The camera and person finding, reported to the operator: on every camera change and once a second.
    let source: import('../live/source').SourceState = { status: 'idle' };
    const tally = new FrameTally();
    const report = (found: Pick<import('../shared/types').LiveReport, 'wall'> = {}) => { const { people, roomCaptured } = stage.peopleReport(), meridian = stage.meridianReadout(); bridge.sendState({ ...source, ...(people ? { people } : {}), ...(meridian ? { meridian } : {}), roomCaptured, dropped: tally.dropped, dimmed: tally.dimmed, ...found }); };
    stage.renderer.onWall = wall => report({ wall });
    stage.onState = state => { source = state; report(); };
    const reporting = setInterval(() => report(), 1000);
    const off = bridge.onMessage(message => {
      if (message.type === 'settings') stage.apply(latest = validateLiveSettings(message.settings));
      else if (message.type === 'blackout') stage.renderer.blackout = message.on === true;
      else if (message.type === 'master') { if (isMasterLevel(message.level)) applyMaster(canvas.current, stage.renderer.master = clampMaster(message.level)); }
      else if (message.type === 'glide') { if (acceptGlide(message.glide)) startGlide(message.glide); }
      else if (message.type === 'flashGuard') stage.renderer.flashGuard = message.on === true;
      else if (message.type === 'clear') stage.renderer.clear();
      else if (message.type === 'retry') stage.retry(latest);
      else if (message.type === 'signals') { if (acceptSignals(message.signals)) { stage.renderer.signals = message.signals; heard = performance.now(); } }
      else if (message.type === 'captureRoom') { stage.renderer.captureRoom(); setTimeout(() => report(), 200); }
      else if (message.type === 'findWall') void stage.renderer.findWall().then(wall => report({ wall }));
      else if (message.type === 'installation') setInstallation(message);
    });
    // A small picture for the operator, taken straight after a frame is drawn, ten times a second.
    const small = new OffscreenCanvas(...PREVIEW), context = small.getContext('2d')!;
    let raf = 0, sent = 0, busy = false, fps = 0, counted = performance.now(), last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (heard && now - heard > STALE_SIGNALS_MS) { heard = 0; stage.renderer.signals = {}; }
      // The stage leaves a refresh out when the graphics card is behind; the canvas can only be read right after it drew.
      const drew = stage.renderer.framesDrawn !== last; last = stage.renderer.framesDrawn;
      tally.push(now, drew, stage.renderer.limiterLight);
      if (now - counted >= 1000) { fps = stage.renderer.stats().fps; counted = now; }
      if (busy || !drew || now - sent < PREVIEW_EVERY_MS) return;
      sent = now; busy = true;
      context.drawImage(canvas.current!, 0, 0, ...PREVIEW);
      void small.convertToBlob({ type: 'image/jpeg', quality: .7 }).then(blob => blob.arrayBuffer()).then(bytes => bridge.sendPreview(bytes, fps)).catch(() => {}).finally(() => { busy = false; });
    };
    raf = requestAnimationFrame(tick);
    // B is Blackout here too: the studio toggles it. Escape does nothing (the studio's Close output closes the artwork window).
    const key = (event: KeyboardEvent) => { if (keyOf(event) === 'B' && !event.repeat) { event.preventDefault(); bridge.toStudio({ type: 'blackout-toggle' }); } };
    window.addEventListener('keydown', key);
    bridge.ready();
    return () => { clearInterval(reporting); cancelAnimationFrame(raf); window.removeEventListener('keydown', key); off(); stage.dispose(); };
  }, []);
  return <div className="live-output">{failure ? <p>{failure}</p> : <canvas ref={canvas} />}</div>;
}
