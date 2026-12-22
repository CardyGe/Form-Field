// Moiré model: the second grating's motion and the governor that holds its fringes under a safe rate. Pure maths; the renderer only reads the frame.
const TAU = Math.PI * 2;

export interface MoireTier { name: 'Gentle' | 'Show' | 'Open'; fringeHz: number }
// index = moireSafety
export const MOIRE_TIERS: readonly MoireTier[] = [{ name: 'Gentle', fringeHz: 1 }, { name: 'Show', fringeHz: 2.5 }, { name: 'Open', fringeHz: Infinity }];
export const MOIRE_CHOICES: Record<string, string[]> = { moireForm: ['Lines', 'Rings', 'Spokes', 'Dots'], moireSafety: MOIRE_TIERS.map(t => t.name) };

type Params = Record<string, number>;
const num = (p: Params, key: string, fallback: number) => Number.isFinite(p[key]) ? p[key] : fallback;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const positive = (v: number, fallback: number) => v > 0 && Number.isFinite(v) ? v : fallback;

export const SHIFT = .35; // Offset and Orbit at 1, in frame heights at Pattern scale 1
export const SWING = .5; // Sweep at 1, in radians
/** Spokes turn infinitely fast at their centre; the cap holds from this radius outward (frame heights). */
export const SPOKE_CORE = .2;

export type MoireLimit = 'slide' | 'colour' | 'orbit and sweep';
export interface MoireFrame { angle: number; shift: [number, number]; slide: number; colour: number; bands: number; spokes: number; spokesB: number; fringeHz: number; colourHz: number; limits: MoireLimit[] }

/** Everything the shader needs for one instant. `phase` is the loop phase in radians; every motion closes over it. */
export function moireFrame(p: Params, phase: number, loopSeconds: number, aspectIn: number, viewScale = 1): MoireFrame {
  const loop = positive(loopSeconds, 10), aspect = positive(aspectIn, 16 / 9), cycles = Math.max(1, Math.round(num(p, 'cycles', 1)));
  const cap = MOIRE_TIERS[Math.round(clamp(num(p, 'moireSafety', 1), 0, 2))].fringeHz;
  const form = Math.round(clamp(num(p, 'moireForm', 1), 0, 3)), lines = num(p, 'moireLines', 48), detune = num(p, 'moireDetune', .015), motion = clamp(num(p, 'motion', 1), 0, 1);
  const spokes = Math.max(3, Math.round(lines / 2)), spokesB = spokes + Math.max(1, Math.round(detune * spokes));
  // A fringe count that is not whole would show the spokes' own seam, so Spokes take whole colour runs.
  const asked = num(p, 'moireBands', .5), bands = form === 2 ? Math.max(1, Math.round(asked)) : asked;
  const orbit = clamp(num(p, 'moireOrbit', 0), 0, 1) * motion, sweep = clamp(num(p, 'moireSweep', 0), 0, 1) * motion;

  // Fastest fringe rate anywhere in the frame at full Orbit and Sweep. Dots beat on two axes at once.
  const reach = Math.hypot(aspect / 2 / Math.min(1, num(p, 'stretch', 1)), .5) * num(p, 'scale', 1) * positive(viewScale, 1);
  const stretch = 1 + num(p, 'moireSwell', 0) * reach * reach, pitch = form === 2 ? spokesB / (TAU * SPOKE_CORE) : lines * (1 + detune) * stretch;
  const turning = form === 1 ? 0 : form === 2 ? spokesB / TAU : pitch * reach; // rings look the same turned
  const axes = form === 3 ? 2 : 1, perSecond = cycles / loop;
  const moving = (pitch * SHIFT * orbit + turning * SWING * sweep) * TAU * perSecond * Math.sqrt(axes);

  // Slide and Colour cycles must stay whole to close the loop, so they step down; Orbit and Sweep shrink into what is left.
  const live = motion > 0 && Number.isFinite(phase), limits: MoireLimit[] = [];
  const whole = (v: number, most: number) => Math.sign(v) * Math.min(Math.abs(v), Math.floor(most + 1e-9)) || 0;
  const askSlide = live ? Math.round(num(p, 'moireSlide', 1)) : 0, askColour = live ? Math.round(num(p, 'moireCycle', 1)) : 0;
  const slide = whole(askSlide, cap / (axes * perSecond)), colour = whole(askColour, cap / perSecond);
  const slideHz = Math.abs(slide) * axes * perSecond, cycleHz = Math.abs(colour) * perSecond;
  const gain = moving > 0 && cap < Infinity ? Math.min(1, (cap - slideHz) / moving, (cap - cycleHz) / (moving * bands)) : 1;
  if (slide !== askSlide) limits.push('slide');
  if (colour !== askColour) limits.push('colour');
  if (gain < 1) limits.push('orbit and sweep');

  const local = live ? phase * cycles + num(p, 'phaseOffset', 0) * TAU : 0, swing = live ? gain : 0;
  return {
    angle: num(p, 'moireAngle', 0) + SWING * sweep * swing * Math.sin(local),
    shift: [SHIFT * (num(p, 'moireOffset', 0) + orbit * swing * Math.cos(local)), SHIFT * orbit * swing * Math.sin(local)],
    slide: slide * local / TAU, colour: colour * local / TAU, bands, spokes, spokesB,
    fringeHz: live ? slideHz + moving * gain : 0, colourHz: live ? cycleHz + moving * gain * bands : 0, limits,
  };
}

/** The one-line note under the Safety choice, or '' when nothing is held back. */
export function moireLimitNote(p: Params, loopSeconds: number, aspect: number, viewScale = 1): string {
  const { limits } = moireFrame(p, 0, loopSeconds, aspect, viewScale);
  return limits.length ? 'Limited here: ' + limits.join(', ') : '';
}
