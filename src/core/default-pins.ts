import type { LayerKind } from '../shared/types';

/**
 * The dials every look starts with until its maker pins or unpins something: per kind, the controls that change the
 * picture most, in the order a performer reaches for them. Each is a non-momentary, continuous (live-adjustable)
 * control visible on a new layer of its kind; tests/default-pins.test.ts checks it. Chosen by judgment for now, and
 * kept as plain data so a measured list can replace it.
 */
export const DEFAULT_PINS: Record<LayerKind, string[]> = {
  surface: ['warp', 'scale', 'density', 'turbulence', 'contrast', 'hue', 'offset', 'relief'],
  sculpture: ['twist', 'opening', 'fold', 'breath', 'zoom', 'iridescence', 'hue', 'exposure'],
  fractal: ['morph', 'zoom', 'twist', 'fold', 'glow', 'hue', 'offset', 'contrast'],
  oil: ['drag', 'travel', 'refraction', 'dispersion', 'caustics', 'iridescence', 'hue', 'exposure'],
  liquid: ['warp', 'drift', 'crowding', 'merge', 'refraction', 'breathing', 'hue', 'exposure'],
  scope: ['morph', 'radius', 'wiggle', 'sway', 'bloom', 'intensity', 'afterglow', 'hueDrift'],
  super8: ['travel', 'feedback', 'feedbackZoom', 'erosion', 'bleed', 'flicker', 'hue', 'exposure'],
  graphic: ['motion', 'size', 'colorDrift', 'colorOffset', 'softness', 'colorBalance', 'hue', 'exposure'],
  orbital: ['orbitAmount', 'orbitTwist', 'orbitRadius', 'orbitSize', 'orbitRoll', 'orbitColourOffset', 'hue', 'exposure'],
  image: ['hue', 'saturation', 'exposure', 'toneContrast', 'glowMix', 'vibrance'],
  smokecloud: ['cloudTurbulence', 'cloudShear', 'cloudSize', 'cloudPlumes', 'cloudSmoke', 'cloudLighting', 'hue', 'exposure'],
  meridian: ['macroDensity', 'macroTension', 'macroOrder', 'macroSpeed', 'macroWeight', 'macroGlitch', 'macroHeat', 'macroScale'],
  morphogen: ['growth', 'chaos', 'density', 'liquid', 'heat', 'prism', 'warp', 'impact'],
  kaleidoscope: ['twist', 'lens', 'melt', 'sourceDrift', 'warpIn', 'warpOut', 'sourceScale', 'hue'],
  livingink: ['motion', 'scale', 'flow', 'warp', 'twist', 'pigment', 'hue', 'exposure'],
  relief: ['motion', 'opening', 'depth', 'scale', 'shadow', 'phaseSpread', 'hue', 'exposure'],
  resonance: ['motion', 'modalBlend', 'scale', 'warp', 'bandWidth', 'relief', 'hue', 'exposure'],
  texturecuts: ['motion', 'scale', 'rotation', 'hue', 'saturation', 'exposure', 'toneContrast'],
  glitchtunnel: ['tunnelZoom', 'glitch', 'split', 'wobble', 'melt', 'colourDrift', 'punch', 'hueShift'],
};
