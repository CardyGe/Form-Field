import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Signal } from '../src/live/Signal';
import { defaultLiveSettings } from '../src/live/settings';
import type { Passes } from '../src/live/passes';
import type { TrackingFeed } from '../src/live/look';

test('Signal cutout modulation updates the mask without clearing feedback or gestures', () => {
  const target = () => new THREE.WebGLRenderTarget(16, 16);
  const passes = {
    target, draw() {},
    material(fragment: string, uniforms: Record<string, THREE.IUniform>) { return new THREE.ShaderMaterial({ fragmentShader: fragment, uniforms }); },
    pair() {
      let read = target(), write = target();
      return { get read() { return read; }, get write() { return write; }, swap() { [read, write] = [write, read]; }, setSize() {}, dispose() { read.dispose(); write.dispose(); } };
    },
  } as unknown as Passes;
  const signal = new Signal(passes, 16, 16), settings = defaultLiveSettings();
  settings.signal.poseEcho = 0;
  const texture = new THREE.Texture();
  const feed = { camera: texture, people: texture, flow: texture, fresh: true, peopleReady: false } as TrackingFeed;
  let cleared = 0;
  const clear = signal.clear.bind(signal);
  signal.clear = () => { cleared++; clear(); };
  try {
    signal.step(1 / 60, 0, feed, settings);
    const initial = cleared;
    for (let frame = 1; frame <= 120; frame++) {
      settings.signal.maskThreshold = .3 + frame / 1000;
      settings.signal.maskSoftness = .04 + frame / 10000;
      signal.step(1 / 60, frame / 60, feed, settings);
    }
    assert.equal(cleared, initial);
    const isolate = (signal as unknown as { isolate: THREE.ShaderMaterial }).isolate;
    assert.equal(isolate.uniforms.uThreshold.value, settings.signal.maskThreshold);
    assert.equal(isolate.uniforms.uSoftness.value, settings.signal.maskSoftness);
    settings.signal.removeBackground = !settings.signal.removeBackground;
    signal.step(1 / 60, 3, feed, settings);
    assert.equal(cleared, initial + 1, 'a discrete background-mode change still clears history');
  } finally { signal.dispose(); texture.dispose(); }
});
