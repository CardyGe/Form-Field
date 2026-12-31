import type { Workspace } from '../commands/registry';
import { useEffect, useRef, useState } from 'react';
import type { LibraryChip } from '../looks/looks';
import type { CreateChip, PanelChip } from './shell/Library';

const KEY = 'formfield-workspace-v1';
export const LIBRARY_WIDTH = { default: 252, min: 184, max: 360 } as const;
/** Mix keeps a width of its own: one picture across, so its three pictures get the room. */
export const MIX_LIBRARY_WIDTH = { default: 132, min: 124, max: 360 } as const;
const CHIPS: LibraryChip[] = ['all', 'show', 'presets', 'media', 'camera'];
const CREATE_CHIPS: CreateChip[] = ['instruments', 'layer-presets', 'show'];
const isLookChip = (chip: unknown): chip is LibraryChip => CHIPS.includes(chip as LibraryChip);
const isCreateChip = (chip: unknown): chip is CreateChip => CREATE_CHIPS.includes(chip as CreateChip);
/** `libraryChip` is the library's chip on Camera, Map and Perform; `libraryChipCreate` Create's. */
export const LIBRARY_SIZES = ['pictures', 'small', 'list'] as const;
export type LibrarySize = typeof LIBRARY_SIZES[number];
interface Preferences { layersExpanded: boolean; /** Create's settings are shown: the rack, or the side panel. */ inspectorOpen: boolean; /** The settings in a panel at the side, as before the rack. */ sidePanel: boolean; libraryShown: boolean; libraryWidth: number; /** The library's width in Mix. */ libraryWidthMix: number; libraryChip: LibraryChip; libraryChipCreate: CreateChip; /** How big the library's tiles are. */ librarySize: LibrarySize }
const defaults: Preferences = { layersExpanded: false, inspectorOpen: true, sidePanel: false, libraryShown: true, libraryWidth: LIBRARY_WIDTH.default, libraryWidthMix: MIX_LIBRARY_WIDTH.default, libraryChip: 'all', libraryChipCreate: 'instruments', librarySize: 'pictures' };
const clampWidth = (n: number, to: { min: number; max: number } = LIBRARY_WIDTH) => Math.round(Math.min(to.max, Math.max(to.min, n)));

/** The saved layout, with each missing or unreadable value at its default for a window this wide. */
export function preferencesFrom(stored: unknown, windowWidth: number): Preferences {
  const value = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
  const flag = (key: string, fallback: boolean) => typeof value[key] === 'boolean' ? value[key] as boolean : fallback;
  // 232 was the default before the Effects chip, which needs the room; a width dragged by hand stays.
  const width = value.libraryWidth === 232 ? LIBRARY_WIDTH.default : value.libraryWidth;
  return {
    layersExpanded: flag('layersExpanded', defaults.layersExpanded),
    inspectorOpen: flag('inspectorOpen', windowWidth > 900),
    sidePanel: flag('sidePanel', false),
    // Near the minimum window an open library would squeeze the centre, so it starts as its strip there.
    libraryShown: flag('libraryShown', windowWidth > 1100),
    libraryWidth: typeof width === 'number' && Number.isFinite(width) ? clampWidth(width) : defaults.libraryWidth,
    libraryWidthMix: typeof value.libraryWidthMix === 'number' && Number.isFinite(value.libraryWidthMix) ? clampWidth(value.libraryWidthMix, MIX_LIBRARY_WIDTH) : defaults.libraryWidthMix,
    libraryChip: isLookChip(value.libraryChip) ? value.libraryChip : defaults.libraryChip,
    // Before December 2026 Create also had the other workspaces' chips: its Presets is now the one list of them.
    libraryChipCreate: value.libraryChipCreate === 'presets' ? 'layer-presets' : isCreateChip(value.libraryChipCreate) ? value.libraryChipCreate : defaults.libraryChipCreate,
    librarySize: LIBRARY_SIZES.find(size => size === value.librarySize) ?? defaults.librarySize,
  };
}
/** Camera, Map and Perform share one chip; Create has its own. */
export function chooseChip(value: Preferences, chip: PanelChip, inCreate: boolean): Preferences {
  if (inCreate) return isCreateChip(chip) ? { ...value, libraryChipCreate: chip } : value;
  return isLookChip(chip) ? { ...value, libraryChip: chip } : value;
}
function readPreferences(): Preferences {
  try { return preferencesFrom(JSON.parse(localStorage.getItem(KEY) ?? 'null'), window.innerWidth); } catch { return defaults; }
}

export function useWorkspace(mode: Workspace) {
  const [preferences, setPreferences] = useState(readPreferences);
  const currentPreferences = useRef(preferences);
  currentPreferences.current = preferences;
  const [focusMode, setFocusMode] = useState(false);
  const layersButton = useRef<HTMLButtonElement>(null);
  const inspectorButton = useRef<HTMLButtonElement>(null), focusButton = useRef<HTMLButtonElement>(null);
  const updatePreferences = (change: (value: Preferences) => Preferences) => {
    const next = change(currentPreferences.current);
    currentPreferences.current = next;
    // Persist within the action, so an immediate reload cannot lose the layout.
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Layout still works without storage. */ }
    setPreferences(next);
  };
  const toggleFocus = () => {
    setFocusMode(value => !value);
    requestAnimationFrame(() => focusButton.current?.focus({ preventScroll: true }));
  };
  /** The library panel docked on every workspace: shown or collapsed to its strip, its width and its chip. */
  // Leave space for all eight Perform strips and both Play decks. Opening the library
  // temporarily on a small screen must not overwrite the desktop layout.
  const [width, setWidth] = useState(() => window.innerWidth);
  const [temporary, setTemporary] = useState<Workspace | null>(null);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const compactAt = (panel: number) => (mode === 'perform' || mode === 'mix') && width - panel < 924;
  const own = mode === 'mix' ? 'libraryWidthMix' : 'libraryWidth', limits = mode === 'mix' ? MIX_LIBRARY_WIDTH : LIBRARY_WIDTH, libraryMin = limits.min;
  const compact = compactAt(preferences[own]);
  useEffect(() => { setTemporary(null); }, [mode, width]);
  const libraryShown = compact ? temporary === mode : preferences.libraryShown;
  const libraryMax = mode === 'mix' ? Math.min(LIBRARY_WIDTH.max, Math.max(limits.min, width - 708)) : LIBRARY_WIDTH.max;
  const libraryWidth = Math.min(preferences[own], libraryMax);
  const toggleLibrary = () => compact ? setTemporary(libraryShown ? null : mode)
    : updatePreferences(value => ({ ...value, libraryShown: !value.libraryShown }));
  const setLibraryWidth = (requested: number) => {
    const next = Math.min(libraryMax, clampWidth(requested, limits));
    if (compactAt(next)) setTemporary(mode);
    updatePreferences(value => ({ ...value, [own]: next }));
  };
  const setLibraryChip = (chip: PanelChip, inCreate: boolean) => updatePreferences(value => chooseChip(value, chip, inCreate));
  const setLibrarySize = (librarySize: LibrarySize) => updatePreferences(value => ({ ...value, librarySize }));
  const toggleLayers = () => {
    updatePreferences(value => ({ ...value, layersExpanded: !value.layersExpanded }));
    requestAnimationFrame(() => layersButton.current?.focus({ preventScroll: true }));
  };
  /** The keyboard stays where the press put it. */
  const closeLayers = () => updatePreferences(value => ({ ...value, layersExpanded: false }));
  const toggleInspector = () => {
    updatePreferences(value => ({ ...value, inspectorOpen: !value.inspectorOpen }));
    requestAnimationFrame(() => inspectorButton.current?.focus({ preventScroll: true }));
  };
  const toggleSidePanel = () => updatePreferences(value => ({ ...value, sidePanel: !value.sidePanel, inspectorOpen: true }));
  return { ...preferences, libraryShown, libraryWidth, libraryMin, libraryMax, toggleSidePanel, focusMode, setFocusMode,
    layersButton, inspectorButton, focusButton,
    toggleFocus, toggleLibrary, setLibraryWidth, setLibrarySize, setLibraryChip, toggleLayers, closeLayers, toggleInspector };
}
