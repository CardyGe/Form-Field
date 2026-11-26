import { useRef, useState } from 'react';
import type { LibraryChip } from '../looks/looks';
import type { PanelChip } from './shell/Library';

const KEY = 'formfield-workspace-v1';
export const LIBRARY_WIDTH = { default: 232, min: 184, max: 360 } as const;
const CHIPS: LibraryChip[] = ['all', 'show', 'presets', 'media', 'camera'];
const PANEL_CHIPS: PanelChip[] = ['instruments', 'layer-presets', ...CHIPS];
const isLookChip = (chip: unknown): chip is LibraryChip => CHIPS.includes(chip as LibraryChip);
/** `libraryChip` is the library's chip on Camera, Map and Perform; `libraryChipCreate` Create's, which may be one of its own two. */
interface Preferences { layersExpanded: boolean; inspectorOpen: boolean; libraryShown: boolean; libraryWidth: number; libraryChip: LibraryChip; libraryChipCreate: PanelChip }
const defaults: Preferences = { layersExpanded: false, inspectorOpen: true, libraryShown: true, libraryWidth: LIBRARY_WIDTH.default, libraryChip: 'all', libraryChipCreate: 'instruments' };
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
    libraryChip: isLookChip(value.libraryChip) ? value.libraryChip : defaults.libraryChip,
    libraryChipCreate: PANEL_CHIPS.includes(value.libraryChipCreate as PanelChip) ? value.libraryChipCreate as PanelChip : defaults.libraryChipCreate,
  };
}
/**
 * One chip is remembered, as before: a chip of the looks chosen anywhere is the chip on every workspace, Create included.
 * Create's own two chips are remembered for Create, and the other workspaces show All meanwhile.
 */
export function chooseChip(value: Preferences, chip: PanelChip, inCreate: boolean): Preferences {
  if (isLookChip(chip)) return { ...value, libraryChip: chip, libraryChipCreate: chip };
  return inCreate ? { ...value, libraryChip: 'all', libraryChipCreate: chip } : value;
}
function readPreferences(): Preferences {
  try { return preferencesFrom(JSON.parse(localStorage.getItem(KEY) ?? 'null'), window.innerWidth); } catch { return defaults; }
}

export function useWorkspace() {
  const [preferences, setPreferences] = useState(readPreferences);
  const currentPreferences = useRef(preferences);
  currentPreferences.current = preferences;
  const [focusMode, setFocusMode] = useState(false), [variationOpen, setVariationOpen] = useState(false);
  const variation = useRef<HTMLDivElement>(null), layersButton = useRef<HTMLButtonElement>(null);
  const inspectorButton = useRef<HTMLButtonElement>(null), focusButton = useRef<HTMLButtonElement>(null);
  const variationButton = useRef<HTMLButtonElement>(null);
  const updatePreferences = (change: (value: Preferences) => Preferences) => {
    const next = change(currentPreferences.current);
    currentPreferences.current = next;
    // Persist within the action, so an immediate reload cannot lose the layout.
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Layout still works without storage. */ }
    setPreferences(next);
  };
  const closePopovers = () => { variation.current?.hidePopover(); };
  const toggleFocus = () => {
    closePopovers(); setFocusMode(value => !value);
    requestAnimationFrame(() => focusButton.current?.focus({ preventScroll: true }));
  };
  /** The library panel docked on every workspace: shown or collapsed to its strip, its width and its chip. */
  const toggleLibrary = () => updatePreferences(value => ({ ...value, libraryShown: !value.libraryShown }));
  const setLibraryWidth = (width: number) => updatePreferences(value => ({ ...value, libraryWidth: clampWidth(width) }));
  const setLibraryChip = (chip: PanelChip, inCreate: boolean) => updatePreferences(value => chooseChip(value, chip, inCreate));
  const toggleLayers = () => {
    updatePreferences(value => ({ ...value, layersExpanded: !value.layersExpanded }));
    requestAnimationFrame(() => layersButton.current?.focus({ preventScroll: true }));
  };
  const toggleInspector = () => {
    updatePreferences(value => ({ ...value, inspectorOpen: !value.inspectorOpen }));
    requestAnimationFrame(() => inspectorButton.current?.focus({ preventScroll: true }));
  };
  return { ...preferences, focusMode, setFocusMode, variationOpen, setVariationOpen,
    variation, layersButton, inspectorButton, focusButton, variationButton,
    toggleFocus, toggleLibrary, setLibraryWidth, setLibraryChip, toggleLayers, toggleInspector, closePopovers };
}
