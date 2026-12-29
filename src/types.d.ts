import type { StudioBridge } from './shared/types';
declare global {
  /** Stamped by Vite from scripts/build-info.mjs. */
  const __FORM_FIELD_BUILD__: { version: string; build: number; commit: string; modified: boolean; date: string };
  interface Window {
    /** Draws every look once and returns what could not be drawn: see electron/warm.cjs. */
    __warmLooks?: () => Promise<string[]>;
    studio?: StudioBridge;
    __studioTest?: Record<string, unknown>;
  }
}
export {};
