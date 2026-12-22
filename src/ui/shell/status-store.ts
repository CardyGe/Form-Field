// What the status line at the foot of every workspace shows: help for what the pointer is over, warnings that stay
// until their own id clears them, the Meridian flash guard, and the projector's frame rate. No timers: a warning goes
// when whatever raised it says so.
import { GOVERNOR_SCALES } from '../../map/playout';

export interface ProjectorInfo { fps: number; dropped: number }
/** How an open output keeps up; all at rest while it does. */
export interface OutputHealth { dropped: number; /** The flash limiter is dimming the picture. */ dimmed: boolean; /** The quality given up, in words. */ quality: string | null }
export const HEALTHY: OutputHealth = { dropped: 0, dimmed: false, quality: null };
/** One or two missed refreshes in a second are nobody's problem, and would flicker in the line. */
const DROPPED_SHOWN_FROM = 3;
/** Map's level first: its last one halves the rate. Meridian keeps its size and gives up its own detail instead. */
export function outputHealth(report: { level?: number; dropped?: number; dimmed?: boolean; meridianReduced?: boolean }): OutputHealth {
  const { level = 0, dropped = 0 } = report;
  return {
    dropped: dropped >= DROPPED_SHOWN_FROM ? dropped : 0, dimmed: report.dimmed === true,
    quality: level > 0 ? `instruments at ${GOVERNOR_SCALES[level] * 100} %${level === 3 ? ', every other frame' : ''}` : report.meridianReduced ? 'Meridian detail reduced' : null,
  };
}

export interface StatusWarning { id: string; text: string }
export interface StatusState {
  help: string | null;
  warnings: StatusWarning[];
  /** The open projector's frame rate, or null with none open. `dropped` is shown only above zero. */
  projector: ProjectorInfo | null;
  /** The quality the projector gave up to keep up ("instruments at 75 %"); null at full quality. */
  projectorDetail: string | null;
  /** The showing workspace's own everyday status (Map's "Ready", Camera's source), read where there is no help. */
  note: string | null;
  /** Meridian's flash guard for what is shown now; null where there is no Meridian, and the line leaves it out. */
  flashGuard: boolean | null;
}

export interface StatusStore {
  get(): StatusState;
  setHelp(text: string | null): void;
  warn(id: string, text: string | null): void;
  setProjector(info: ProjectorInfo | null): void;
  setProjectorDetail(text: string | null): void;
  setFlashGuard(on: boolean | null): void;
  setNote(text: string | null): void;
  subscribe(listener: () => void): () => void;
}

/** A new store. One object per change, so useSyncExternalStore can compare snapshots. */
export function createStatusStore(): StatusStore {
  let state: StatusState = { help: null, warnings: [], projector: null, projectorDetail: null, note: null, flashGuard: null };
  const listeners = new Set<() => void>();
  const change = (next: Partial<StatusState>) => { state = { ...state, ...next }; for (const listener of listeners) listener(); };
  return {
    get: () => state,
    setHelp: text => { if (text !== state.help) change({ help: text }); },
    warn: (id, text) => {
      const at = state.warnings.findIndex(w => w.id === id);
      if (text === null) { if (at >= 0) change({ warnings: state.warnings.filter(w => w.id !== id) }); return; }
      if (at >= 0 && state.warnings[at].text === text) return;
      change({ warnings: at >= 0 ? state.warnings.map(w => (w.id === id ? { id, text } : w)) : [...state.warnings, { id, text }] });
    },
    setProjector: info => {
      const now = state.projector;
      if (info === now || (info && now && info.fps === now.fps && info.dropped === now.dropped)) return;
      change({ projector: info && { fps: info.fps, dropped: info.dropped } });
    },
    setProjectorDetail: text => { if (text !== state.projectorDetail) change({ projectorDetail: text }); },
    setFlashGuard: on => { if (on !== state.flashGuard) change({ flashGuard: on }); },
    setNote: text => { if (text !== state.note) change({ note: text }); },
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

/** The app's one status store. */
export const statusStore = createStatusStore();

/** The little of an element that help is read from; a DOM Element is one. */
export interface HelpSource { tagName: string; parentElement: HelpSource | null; getAttribute(name: string): string | null }

const CONTROL_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A', 'SUMMARY']);
const CONTROL_ROLES = new Set(['button', 'checkbox', 'combobox', 'link', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'slider', 'spinbutton', 'switch', 'tab', 'textbox']);
const isControl = (el: HelpSource) => CONTROL_TAGS.has(el.tagName.toUpperCase()) || CONTROL_ROLES.has(el.getAttribute('role') ?? '');
const clean = (text: string | null) => { const one = text?.split(/\s*\n\s*/).filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim(); return one || null; };

/**
 * Help for the element under the pointer: the nearest `data-help` on it or above it; else the nearest title; else a
 * control's aria-label. A region's or a group's aria-label names a place, not what it does, so it is never help.
 */
export function helpFor(target: HelpSource | null): string | null {
  for (let el = target; el; el = el.parentElement) { const help = clean(el.getAttribute('data-help')); if (help) return help; }
  for (let el = target; el; el = el.parentElement) {
    const title = clean(el.getAttribute('title'));
    if (title) return title;
    const label = isControl(el) ? clean(el.getAttribute('aria-label')) : null;
    if (label) return label;
  }
  return null;
}
