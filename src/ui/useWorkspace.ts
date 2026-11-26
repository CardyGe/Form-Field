import { useRef, useState } from 'react';
import type { LibraryChip } from '../looks/looks';

const KEY = 'formfield-workspace-v1';
export const LIBRARY_WIDTH = { default: 232, min: 184, max: 360 } as const;
const CHIPS: LibraryChip[] = ['all', 'show', 'presets', 'media', 'camera'];
interface Preferences { layersExpanded: boolean; inspectorOpen: boolean; libraryShown: boolean; libraryWidth: number; libraryChip: LibraryChip }
const defaults: Preferences = { layersExpanded: false, inspectorOpen: true, libraryShown: true, libraryWidth: LIBRARY_WIDTH.default, libraryChip: 'all' };
const clampWidth = (n: number) => Math.round(Math.min(LIBRARY_WIDTH.max, Math.max(LIBRARY_WIDTH.min, n)));

/** The saved layout, with each missing or unreadable value at its default for a window this wide. */
export function preferencesFrom(stored: unknown, windowWidth: number): Preferences {
  const value = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const flag = (key: string, fallback: boolean) => typeof value[key] === 'boolean' ? value[key] as boolean : fallback;
  return {
    layersExpanded: flag('layersExpanded', defaults.layersExpanded),
    inspectorOpen: flag('inspectorOpen', windowWidth > 900),
    // Near the minimum window an open library would squeeze the centre, so it starts as its strip there.
    libraryShown: flag('libraryShown', windowWidth > 1100),
    libraryWidth: typeof value.libraryWidth === 'number' && Number.isFinite(value.libraryWidth) ? clampWidth(value.libraryWidth) : defaults.libraryWidth,
    libraryChip: CHIPS.includes(value.libraryChip as LibraryChip) ? value.libraryChip as LibraryChip : defaults.libraryChip,
  };
}
function readPreferences(): Preferences {
  try { return preferencesFrom(JSON.parse(localStorage.getItem(KEY) ?? 'null'), window.innerWidth); } catch { return defaults; }
}

export function useWorkspace() {
  const [preferences, setPreferences] = useState(readPreferences);
  const currentPreferences = useRef(preferences);
  currentPreferences.current = preferences;
  const [focusMode, setFocusMode] = useState(false), [libraryOpen, setLibraryOpen] = useState(false), [variationOpen, setVariationOpen] = useState(false);
  const library = useRef<HTMLElement>(null), variation = useRef<HTMLDivElement>(null);
  const libraryButton = useRef<HTMLButtonElement>(null), layersButton = useRef<HTMLButtonElement>(null);
  const inspectorButton = useRef<HTMLButtonElement>(null), focusButton = useRef<HTMLButtonElement>(null);
  const variationButton = useRef<HTMLButtonElement>(null);
  const updatePreferences = (change: (value: Preferences) => Preferences) => {
    const next = change(currentPreferences.current);
    currentPreferences.current = next;
    // Persist within the action, so an immediate reload cannot lose the layout.
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Layout still works without storage. */ }
    setPreferences(next);
  };
  const closePopovers = () => { library.current?.hidePopover(); variation.current?.hidePopover(); };
  const toggleFocus = () => {
    closePopovers(); setFocusMode(value => !value);
    requestAnimationFrame(() => focusButton.current?.focus({ preventScroll: true }));
  };
  /** The library panel docked on every workspace: shown or collapsed to its strip, its width and its chip. */
  const toggleLibrary = () => updatePreferences(value => ({ ...value, libraryShown: !value.libraryShown }));
  const setLibraryWidth = (width: number) => updatePreferences(value => ({ ...value, libraryWidth: clampWidth(width) }));
  const setLibraryChip = (chip: LibraryChip) => updatePreferences(value => ({ ...value, libraryChip: chip }));
  const toggleLayers = () => {
    updatePreferences(value => ({ ...value, layersExpanded: !value.layersExpanded }));
    requestAnimationFrame(() => layersButton.current?.focus({ preventScroll: true }));
  };
  const toggleInspector = () => {
    updatePreferences(value => ({ ...value, inspectorOpen: !value.inspectorOpen }));
    requestAnimationFrame(() => inspectorButton.current?.focus({ preventScroll: true }));
  };
  return { ...preferences, focusMode, setFocusMode, libraryOpen, setLibraryOpen, variationOpen, setVariationOpen,
    library, variation, libraryButton, layersButton, inspectorButton, focusButton, variationButton,
    toggleFocus, toggleLibrary, setLibraryWidth, setLibraryChip, toggleLayers, toggleInspector, closePopovers };
}
