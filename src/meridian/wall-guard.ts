import { MERIDIAN_DEFAULTS } from './parameters';

/** What a show asks of the wall's flash limiter (src/meridian/wall-limiter.ts). Not a certified photosensitivity test. */
export interface WallGuardSettings { safetyFlashGuard: number; safetyMaxFlashes: number; safetyRedLimit: number; safetyFullField: number }
export interface WallGuardPolicy {
  /** A visible Meridian layer is in the show. */
  present: boolean;
  /** At least one of them has Flash Guard on, so the wall is guarded. */
  on: boolean;
  /** At least one of them has Flash Guard off, so the operator is warned. */
  warn: boolean;
  settings: WallGuardSettings;
}
interface GuardLayer { kind: string; visible: boolean; params: Readonly<Record<string, number>> }

const setting = (value: number | undefined, fallback: number): number => (Number.isFinite(value) ? value as number : fallback);

/** What the show asks of the wall guard: the strictest settings among its guarded Meridian layers. */
export function wallGuardPolicy(projects: Iterable<{ layers: readonly GuardLayer[] }>): WallGuardPolicy {
  const settings: WallGuardSettings = { safetyFlashGuard: 0, safetyMaxFlashes: 3, safetyRedLimit: 1, safetyFullField: 1 };
  let present = false, on = false, warn = false;
  for (const project of projects) for (const layer of project.layers) {
    if (!layer.visible || layer.kind !== 'meridian') continue;
    present = true;
    if (setting(layer.params.safetyFlashGuard, MERIDIAN_DEFAULTS.safetyFlashGuard) < 0.5) { warn = true; continue; }
    on = true;
    settings.safetyMaxFlashes = Math.min(settings.safetyMaxFlashes, setting(layer.params.safetyMaxFlashes, 3));
    settings.safetyRedLimit = Math.min(settings.safetyRedLimit, setting(layer.params.safetyRedLimit, 0.5));
    settings.safetyFullField = Math.min(settings.safetyFullField, setting(layer.params.safetyFullField, 0.5));
  }
  settings.safetyFlashGuard = on ? 1 : 0;
  return { present, on, warn, settings };
}

/** The Output guard is the one switch for an output: while it is off, no layer's own guard reaches the wall. */
export function underOutputGuard(policy: WallGuardPolicy, outputGuard: boolean): WallGuardPolicy {
  return outputGuard || !policy.on ? policy : { ...policy, on: false, settings: { ...policy.settings, safetyFlashGuard: 0 } };
}

/**
 * The wall heard that the show is guarded before its compositions arrived: it limits from its first frame, at the
 * settings a new Meridian layer starts with (a red limit of 0.5, not the unguarded 1).
 */
export function guardBeforeCompositions(policy: WallGuardPolicy): WallGuardPolicy {
  if (policy.on) return policy;
  return { ...policy, present: true, on: true, settings: { safetyFlashGuard: 1,
    safetyMaxFlashes: Math.min(policy.settings.safetyMaxFlashes, MERIDIAN_DEFAULTS.safetyMaxFlashes),
    safetyRedLimit: Math.min(policy.settings.safetyRedLimit, MERIDIAN_DEFAULTS.safetyRedLimit),
    safetyFullField: Math.min(policy.settings.safetyFullField, MERIDIAN_DEFAULTS.safetyFullField) } };
}

/** What Map's footer says about flash limiting: the wall's own guard, and the limiter of a Live that plays Meridian, which follows
 * the wall's guard. `policy` is the one under the Output guard (underOutputGuard); the basic wall limiter runs whenever that is on, so a warning never claims the wall is unlimited.
 * A guard that is simply off (the default) is no warning: `on` is what the status line shows. Only a guard that is on and cannot run warns. */
export function mapGuardStatus(policy: WallGuardPolicy, liveMeridian: boolean, wall: { limiting: boolean; failed: boolean },
  live: { limiting: boolean; error: string | null } | null): { warning: string | null; limiting: boolean; on: boolean } {
  const liveFailed = policy.on && liveMeridian && !!live?.error;
  const warning = policy.on && wall.failed ? 'Flash limiter unavailable: only the basic wall limiter is running'
    : liveFailed ? 'Flash limiter unavailable on Live: only the basic wall limiter covers Meridian Live' : null;
  return { warning, limiting: policy.on && (wall.limiting || (liveMeridian && !!live?.limiting)), on: !warning && policy.on };
}
