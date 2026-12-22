/**
 * Sound Tunnel: what each disc is hearing, as numbers the renderer can draw.
 * The built-in rhythm is a set of waves running down the tunnel. Every wave repeats a whole number of times a loop, so
 * the loop closes exactly at any setting; live sound is read from a short history instead (src/react/tunnel-audio.ts).
 */
import type { Layer } from '../shared/types';

export const TUNNEL_BANDS = 16, TUNNEL_MAX_DISCS = 48;
export const TUNNEL_CHOICES: Record<string, string[]> = { soundStart: ['One end', 'Middle'] };
const TAU = Math.PI * 2;
/** One soft hit each turn of x. */
const hit = (x: number, sharp: number) => Math.exp(-sharp * (1 - Math.cos(x)));

/** The built-in rhythm, 0..1: low bands sit at the hole and high bands at the rim. `away` is discs from where the sound starts. */
export function builtInSound(phase: number, beats: number, away: number, band: number): number {
  const b = band / (TUNNEL_BANDS - 1), run = beats * phase - away * TAU / 9;
  const kick = hit(run, 3.2) * Math.exp(-b * 4.5);
  const centre = .46 + .26 * Math.sin(2 * phase - away * .29) + .1 * Math.sin(3 * phase - away * .53 + 1);
  const tune = Math.exp(-(((b - centre) / .17) ** 2)) * (.35 + .65 * hit(run - 2.1, 1.4));
  const hats = hit(2 * run + 1.3, 4) * Math.max(0, (b - .6) / .4) * (.45 + .35 * Math.sin(phase - away * .41));
  return Math.min(1, kick + .78 * tune + .6 * hats);
}

export interface TunnelFrame { discs: number; phase: number; slide: number; shift: number; wrap: number; yaw: number; tilt: number; distance: number; spin: number }
const HALF_TURN = Math.PI / 2;

/** Where the discs and the camera are at this moment of the loop. Motion 0 holds the opening picture. */
export function tunnelFrame(p: Layer['params'], localPhase: number): TunnelFrame {
  const phase = p.motion > 0 ? localPhase : 0, flow = Math.round(p.soundFlow), moved = flow * phase / TAU, shift = Math.floor(moved);
  // Out at both ends of the loop, inside the tunnel and looking straight down it halfway.
  const inside = p.soundJourney * p.motion * (.5 - .5 * Math.cos(phase)), aside = 1 - inside;
  return {
    discs: Math.max(2, Math.min(TUNNEL_MAX_DISCS, Math.round(p.soundLength))), phase, slide: moved - shift, shift,
    // A disc keeps its own grain as it moves up a slot, and the discs repeat after a loop's worth.
    wrap: Math.abs(flow),
    yaw: p.soundView * aside * HALF_TURN + p.soundSwing * p.motion * .9 * Math.sin(phase),
    tilt: p.soundTilt * aside * 1.1 + p.soundSwing * p.motion * .16 * Math.sin(phase + 1.1),
    distance: 2.9 * (1 - p.soundFly) * aside, spin: p.soundSpin * phase,
  };
}

/** Discs between a slot and the place the sound starts. */
export const discsAway = (slot: number, discs: number, start: number) => start > .5 ? Math.abs(slot - (discs - 1) / 2) : Math.max(0, discs - 1 - slot);
