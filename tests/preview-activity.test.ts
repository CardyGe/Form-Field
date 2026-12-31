import { Pace, REMEMBERED_MS } from '../src/mix/pace';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { createProject } from '../src/core/project';

// Execute the actual component and its effects with a CPU-only canvas/renderer.
// This covers lifecycle transitions without opening a browser or GPU context.
test('hidden Preview neither prepares nor draws, and resumes with the newest project', async () => {
  const slots: any[] = [], effects: (() => void)[] = [];
  let cursor = 0, frame: ((now: number) => void) | undefined, prepared = 0, drawn = 0, refresh = true;
  const listeners = new Map<string, () => void>();
  const canvas = { style: {}, addEventListener: (k: string, f: () => void) => listeners.set(k, f), removeEventListener() {} };
  const react = {
    useRef(value: unknown) { const i = cursor++; return slots[i] ??= { current: value }; },
    useId() { return 'preview-help'; }, useState: (value: unknown) => [value, () => {}],
    useEffect(run: () => (() => void) | void, deps: unknown[]) {
      const i = cursor++, old = slots[i];
      if (!old || deps.some((v, n) => v !== old.deps[n])) {
        effects.push(() => { old?.cleanup?.(); slots[i] = { deps, cleanup: run() }; });
      }
    },
  };
  const jsx = (_type: unknown, props: any) => {
    if (props.ref && props.ref.current === null) props.ref.current = canvas;
    return props;
  };
  class Renderer {
    prepare() { prepared++; return Promise.resolve(); }
    render() { drawn++; }
    needsRefresh() { return refresh; } warmFinishes() {}
    isContextLost() { return false; }
    ownBuilt = true; frameGate() { return { due: () => true, sent() {} }; }
    dispose() {}
  }
  const modules: Record<string, unknown> = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    '../core/timeline': { frameCount: () => 300 },
    '../core/orbital': { hasOrbital: () => false, needsClock: () => false },
    '../core/glide': { glided: (p: unknown) => p, gliding: () => false },
    '../core/playback': { playbackPhase: (p: number, d: number) => p + d },
    '../rendering/StudioRenderer': { StudioRenderer: Renderer },
    './useCanvasInteraction': { useCanvasInteraction: () => ({ feedback: {}, axes: [] }) },
    './finish-rack': { FINISH_EFFECTS: [], finishAmount: () => null },
    '../mix/pace': { Pace, REMEMBERED_MS },
    '../rendering/preview-size': { previewSize: () => ({ width: 960, height: 540, cssWidth: 960, cssHeight: 540 }) },
  };
  const source = readFileSync(new URL('../src/ui/Preview.tsx', import.meta.url), 'utf8');
  const js = transformSync(source, { loader: 'tsx', format: 'cjs', jsx: 'automatic' }).code;
  const module: any = { exports: {} };
  new Function('require', 'module', 'window', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame', js)(
    (name: string) => { assert.ok(name in modules, name); return modules[name]; }, module,
    { devicePixelRatio: 1, clearTimeout() {}, setTimeout() { return 1; } },
    class { observe() {} disconnect() {} }, (f: typeof frame) => { frame = f; return 1; }, () => {},
  );
  const props: any = { active: false, tiled: false, project: createProject(), playing: true, phase: { current: 0 }, rendererRef: { current: null }, onError: (s: string) => assert.fail(s), onNotice() {}, checker: false };
  const update = async () => { cursor = 0; module.exports.Preview(props); for (const effect of effects.splice(0)) effect(); await Promise.resolve(); };
  const tick = () => frame!(performance.now());
  await update(); props.phase.current = 1; tick();
  assert.equal(prepared, 0); assert.equal(drawn, 0); assert.equal(props.phase.current, 1);
  props.active = true; await update(); tick();
  assert.equal(prepared, 1); assert.equal(drawn, 1);
  props.active = false; await update();
  props.project = { ...props.project, duration: 20 }; await update();
  props.phase.current = 3; tick();
  listeners.get('webglcontextlost')!(); listeners.get('webglcontextrestored')!();
  assert.equal(prepared, 1); assert.equal(drawn, 1); assert.equal(props.phase.current, 3);
  props.active = true; await update(); tick();
  assert.equal(prepared, 2); assert.equal(drawn, 2);
  refresh = false;
  props.playing = false; await update(); tick();
  assert.equal(drawn, 3, 'pausing requests a draw even when phase and refresh do not change');
  tick(); assert.equal(drawn, 3, 'an idle pause does not draw continuously');
});
