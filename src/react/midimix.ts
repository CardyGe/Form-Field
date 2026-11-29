export const MIDIMIX_STRIP_CCS = [16, 20, 24, 28, 46, 50, 54, 58] as const;

export function isMidimix(port: Pick<MIDIPort, 'name'>): boolean {
  return /^(?:akai)?midimix$/.test((port.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));
}
