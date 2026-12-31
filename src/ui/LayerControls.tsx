/**
 * Studio's own controls for one layer's settings, shared by Studio's inspector and Map's Look tab, so the two always
 * show the same settings, with the same ranges, steps, grouping and visibility.
 */
import { AFTER_FORMS, DANCES } from '../core/afterimage';
import { STROKES, isLoopKind } from '../core/loop-looks';
import { CREATURE_BODIES, CREATURE_CROSSINGS } from '../core/creature';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Layer, LayerKind, ParameterDefinition } from '../shared/types';
import { KALEIDOSCOPE_INPUT, applyPreset, fineStep, snapParameter, EMBER_PALETTES, FRACTAL_FAMILIES, FRACTAL_VARIANTS, readParameterDefinitions, SCOPE_MODES, SUPER8_MODES, FOLD_DIRECTIONS, FOLD_PATHS, FOLD_SHAPES, SURFACE_FAMILIES, SURFACE_FOLD, SURFACE_VARIANTS } from '../core/project';
import { FINISH_KEYS } from '../core/finishing';
import { FOLD_PALETTES, PALETTE_LIBRARY } from '../core/palettes';
import { FOLDED_FOIL_FORM, FOIL_MATERIALS, FOIL_MOTIONS, FOIL_PALETTES, FOIL_SWATCHES } from '../core/foil';
import { kaleidoscopeInput } from '../rendering/feedback';
import { KALEIDOSCOPE_MORPHS, KALEIDOSCOPE_MOTIFS, KALEIDOSCOPE_OWN_KEYS, KALEIDOSCOPE_SOURCES, KALEIDOSCOPE_SYMMETRIES, kaleidoscopeDrawsMotif, kaleidoscopeHidden } from './kaleidoscope-controls';
import { INSTRUMENTS, isInstrument, paletteIdle } from '../core/instruments';
import { MORPH_CHOICES } from '../morphogen/studio';
import { RING_TIERS } from '../core/rings';
import { steadyDefinitions } from '../core/steady';
import { asleep } from '../rack/dials';
import { unitsOf } from '../rack/units';
import type { VaryCells } from './rack/vary-store';
import { PlacedPalette, RailBar, RailChoice, SwitchParameter, useRail, type RailApi } from './rack/RailRow';
import { PalettePicker } from './PalettePicker';
import { FLUTE_CHOICES, fluteLimitNote } from '../core/flutes';
import { TUNNEL_CHOICES } from '../core/sound-tunnel';
import { StrataSection } from './StrataSection';
import { ownsStrata } from '../rendering/strata';
import { MOIRE_CHOICES, moireLimitNote } from '../core/moire';
import { ORBIT_CHOICES, ORBIT_LOOKS, ORBIT_PALETTES, ORBIT_SWATCHES, recallOrbitalLook, type OrbitalLookLocks } from '../core/orbital';
import { GRAPHIC_FAMILIES, GRAPHIC_VARIANTS, GRAPHIC_LOOKS, CELL_WAVE_PALETTES, CELL_AUDIO_SOURCES, CELL_LIGHT_LAYOUTS, CELL_LIGHT_CYCLES, PATTERN_LAYOUTS, PATTERN_MADE, isCellWave } from '../core/graphics';
import { SoundButton, SoundMark, SoundRows } from './SoundLink';
import { ParamLinks, ParamLinkButton } from './ParamLink';
import { canKnob } from '../map/knob-layout';
import { askSetting, KnobPinContext } from './KnobPinMenu';
import { EMBER_SMOKE_ORIGINS, EMBER_SMOKE_STYLES } from '../rendering/ember-fluid-model';

const foldSwatches = ['Main shadow', 'Main band', 'Main highlight', 'Return shadow', 'Return band', 'Return highlight'];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const patterns: Partial<Record<LayerKind, string[]>> = {
  surface: SURFACE_FAMILIES,
  fractal: FRACTAL_FAMILIES,
};
export const sculptureForms = ['Shell', 'Bloom', 'Ribbon', 'Knot', 'Folded Foil'];
export const coloringModes = ['Palette', 'Duotone', 'Contours'];
export const mirrorModes = ['Original', 'Flip horizontal', 'Flip vertical', 'Flip both'];
export const gradingKeys = ['saturation', 'hue', 'exposure',...FINISH_KEYS];
export const graphicChoiceKeys = ['profile', 'fill', 'sweep', 'corners', 'cellAudioSource', 'cellLightLayout', 'cellLightCycles'];
const RING_CHOICES: Record<string, string[]> = { ringSafety: RING_TIERS.map(t => t.name), ringColour: ['Prism', 'Palette', 'Mono'], ringSpacing: ['Even', 'Tunnel'], ringPlayback: ['Loop', 'Endless'] };
/** Named choices for the instruments whose whole panel is plain sliders otherwise. */
const SWARM_FORMS = ['Flock', 'Sphere', 'Ring', 'Knot', 'Galaxy', 'Wave', 'Helix', 'Cube', 'Flower'];
const INSTRUMENT_CHOICES: Record<string, string[]> = { patMade: PATTERN_MADE, patLayout: PATTERN_LAYOUTS, laceMade: ['Neon', 'Plaster', 'Gold', 'Stained glass', 'Cut paper'], laceForm: ['Mixed', 'Lace', 'Scrolls', 'Stars', 'Leaves', 'Arches', 'Lotus'], laceGrid: ['Squares', 'Honeycomb', 'Damask', 'Dome', 'Two domes', 'Whirl'], laceWall: ['Stars', 'Girih', 'Scales', 'Lanterns', 'Zellige'], doodlePattern: ['Everything', 'Garden', 'Eyes', 'Swirls', 'Sea', 'Sky', 'Paisley', 'Totem', 'Love', 'Fiesta', 'Charms', 'Creatures'], doodleView: ['Patchwork', 'Rows', 'Mandala', 'Tunnel', 'Two tunnels', 'Whirl'], creaseForm: ['Sheet', 'Diamond', 'Wheel', 'Tunnel'], creaseFill: ['Mixed', 'Stripes', 'Checks', 'Squares', 'Chevrons', 'Arches', 'Triangles', 'Dots', 'Waves', 'Stars', 'Eyes', 'Cubes', 'Basket', 'Spirals'], roseForm: ['Round', 'Stars', 'Squares', 'Hearts', 'Swirls', 'Mixed'], roseView: ['Field', 'Dome', 'Two domes', 'Whirl'], doodleMirror: ['None', 'Sideways', 'Both ways'], creaseMirror: ['None', 'Sideways', 'Both ways'], hallForm: ['Dancer', 'Crowd', 'Ring', 'Star', 'Arch', 'Heart'], voxForm: ['None', 'Dancer', 'Ball', 'Ring', 'Knot', 'Box', 'Towers'], voxTile: ['Squares', 'Dots', 'Dashes'], infForm: ['Crystal', 'Globe', 'Tower'], ferroForm: ['Ball', 'Pool', 'Tower'], boltForm: ['Storm', 'Globe', 'Arc', 'Burst'], swarmFrom: SWARM_FORMS, swarmTo: SWARM_FORMS, afterForm: [...AFTER_FORMS], critBody: CREATURE_BODIES, critCross: CREATURE_CROSSINGS, critSwap: ['Cut', 'Beat', 'Bar'], faceSwap: ['Cut', 'Beat', 'Bar'], claySwap: ['Cut', 'Beat', 'Bar'], stageSwap: ['Cut', 'Beat', 'Bar'], strokeSwap: ['Cut', 'Beat', 'Bar'], danceSwap: ['Cut', 'Beat', 'Bar'], faceView: ['Fly in', 'Three', 'Eight', 'Eighteen'], faceCrown: ['Any', 'Sun', 'Horns', 'Feathers', 'Ears', 'Mane'], faceEyes: ['Any', 'Rings', 'Slits', 'Spirals', 'Half shut', 'Stars'], faceGround: ['Any', 'Rays', 'Rings', 'Checks', 'Swirl'], clayPiles: ['One', 'Three', 'Crowd'], stageForm: ['Street', 'Mirror', 'Wheel'], stageCut: ['Any', 'Hills', 'Houses', 'Trees', 'Flowers', 'Grass', 'Waves', 'Hands', 'Eyes', 'Arches'], strokeFold: ['Loose', 'Two', 'Three', 'Four', 'Six'], strokeKind: STROKES, danceCrew: ['One', 'Pair', 'Three', 'Ring', 'Crowd'], danceDress: ['Any', 'Hair', 'Skirt', 'Four arms', 'Plain'], danceCloth: ['Any', 'Stripes', 'Dots', 'Slant', 'Halves', 'Plain'], danceFloor: ['Any', 'Stripes', 'Quarters', 'Rings', 'Rays'], danceLeaves: ['Off', 'On'], critLife: ['Stays alive', 'Whole life'], afterDance: DANCES.map(d => d.name), rayForm: ['Sheets', 'Cones', 'Beams'], rayPlace: ['Facing', 'Above', 'Below', 'Sides', 'Corners'], naveForm: ['Arch', 'Gothic', 'Portal', 'Ring', 'Gable'], shardCut: ['Strike', 'Crazed', 'Splinters', 'Blocks'], shardMove: ['Breathe', 'Burst', 'Fall', 'Orbit'], glassScene: ['Marble', 'Lamps', 'Beams'], layout: ['Slide', 'Pour', 'Lacing', 'Slick', 'Backlit'], panelMove: ['Hinge', 'Flip', 'Rise'], panelWave: ['Sweep', 'Rings', 'Diamond', 'Drift', 'Spiral'], totemFigure: ['Cycle', 'Orbs', 'Crystal', 'Drop', 'Halos'], lampShape: ['Disc', 'Capsule', 'Diamond', 'Ring'], agateView: ['Flat', 'Tunnel'], agateStyle: ['Film', 'Neon', 'Thermal', 'Paper'], dotRelief: ['Pyramid', 'Cone', 'Ridge', 'Dunes', 'Twin'], barShape: ['Wall', 'Rings', 'Diamond', 'Chevron', 'Tunnel', 'Morph', 'Hall', 'Corner'], barFlow: ['Both ways', 'One way', 'In step'], formKind: ['Dunes', 'Bodies', 'Figure', 'Face to face', 'Knot'] };
export const choiceKeys = [...Object.keys(MOIRE_CHOICES),...Object.keys(INSTRUMENT_CHOICES),...Object.keys(ORBIT_CHOICES),...Object.keys(MORPH_CHOICES),...Object.keys(RING_CHOICES),...Object.keys(FLUTE_CHOICES),...Object.keys(TUNNEL_CHOICES),'foldMorphBeat','foldDirection','foldShape','foldPath','scopeMode','emberSmokeStyle','emberSmokeOrigin','simulationQuality','flowMode','inkMode','reliefMode','phrase','style', 'variant', 'form', 'foilBody', 'foilMotion', 'foilGrey', 'quality', 'radial', 'colorMode', 'mirror', 'substrate', 'mode', 'gateMode', 'autoTravel', 'seed'];
export const super8ControlGroups: [string, string[]][] = [
  ['Paint geometry', ['scale', 'steps', 'coverage', 'fullFrame', 'erosion', 'rotation']],
  ['Paint texture', ['lampLight', 'texture', 'textureScale', 'roughness', 'bleed', 'emulsion']],
  ['Film motion & feedback', ['travel', 'cycles', 'filmFps', 'feedback', 'feedbackSpacing', 'feedbackZoom', 'feedbackRotation']],
  ['Rolling shutter', ['rollAmount', 'rollBands', 'rollOrigin', 'rollSmear']],
  ['Projector transport', ['pullDown', 'shutter', 'shutterBlades', 'reelLoops', 'weave', 'flicker', 'frameLines']],
  ['Film gate', ['gateInset', 'gateRoundness', 'sprockets']],
  ['Film wear', ['scratches', 'grain', 'dust', 'hair']],
  ['Projector lens', ['lensSoftness', 'halation', 'vignette', 'lightLeak', 'colorFade']],
];
export const super8PaletteLabels = ['Paint 1', 'Paint 2', 'Paint 3', 'Paint 4', 'Ink', 'Paper'];
export const loopPaletteLabels = ['Colour one', 'Colour two', 'Colour three', 'Dark', 'Second ground', 'Ground'];
export const creaturePaletteLabels = ['Skin', 'Light side', 'Inside', 'Line', 'Scribbles', 'Paper'];
export const scopePaletteLabels = ['Line', 'Halo', 'Bloom', 'Hot core', 'Second line', 'Unused'];
export const liquidPaletteLabels = ['Rim', 'Body', 'Mid', 'Hot', 'Wash', 'Ground'];
export const oilPaletteLabels = ['Paint', 'Secondary paint', 'Ink', 'Substrate', 'Shadow tint', 'Rim tint'];
export const oilFineControls = ['lensAspect', 'deformation', 'lensDepth', 'cellComplexity', 'dispersion', 'lift', 'filaments', 'softness', 'lightAngle', 'shadow', 'grain'];
export const secondaryShapeControls: Partial<Record<LayerKind, string[]>> = {
  surface: ['rotation', 'density', 'stretch', 'turbulence', 'centerX', 'centerY'],
  graphic: ['stretch', 'orientation', 'centerX', 'centerY'],
  sculpture: ['lobes', 'thickness', 'stretch', 'curl', 'foldFrequency', 'asymmetry', 'ridgeScale'],
};

/** The settings that do nothing until a slider beside them is up, by key and, for menus, by label: they keep their place, dimmed. */
export const Asleep = createContext<ReadonlySet<string>>(new Set());
export function SleepingRows({ layer, keys, children }: { layer: Layer; keys: ReadonlySet<string>; children: ReactNode }) {
  const names = [...keys].join(' '), value = useMemo(() => new Set(readParameterDefinitions(layer.kind).filter(d => keys.has(d.key)).flatMap(d => [d.key, d.label])), [layer.kind, names]);
  return <Asleep.Provider value={value}>{children}</Asleep.Provider>;
}

type ChoiceProps = { /** Its setting, where the label does not say. */ k?: string; label: string; name: string; options: string[]; value: number; onChange: (n: number) => void; disabled?: boolean; /** Choices that cannot be picked right now; they stay in the list so the numbers do not shift. */ disabledOptions?: number[]; /** Double-clicking the label returns to this value. */ resetTo?: number };
export function ChoiceParameter(props: ChoiceProps) { return useRail() ? <RailChoice {...props} /> : <PlainChoice {...props} />; }
function PlainChoice({ label, name, options, value, onChange, disabled, resetTo, disabledOptions }: ChoiceProps) {
  const said = useContext(RackCells)?.name?.(label) ?? label, sleeping = useContext(Asleep).has(label);
  // The label's click would focus the dropdown, which would then take the keyboard away from the performance keys.
  const caption = resetTo === undefined ? <span title={label}>{said}</span> : <span title="Double-click to reset" onClick={e => e.preventDefault()} onDoubleClick={() => { if (!disabled && Math.round(value) !== resetTo) onChange(resetTo); }}>{said}</span>;
  return <label className={`stacked-label${sleeping ? ' asleep' : ''}`} data-label={label}>{caption}<select aria-label={name} disabled={disabled} value={Math.round(value)} onChange={e => onChange(Number(e.target.value))}>{options.map((option, index) => <option key={index} value={index} disabled={disabledOptions?.includes(index)}>{option}</option>)}</select></label>;
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    play: <path d="m8 5 11 7-11 7Z" />, pause: <><path d="M8 5v14M16 5v14" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6.500v5.500l3.500 2" /></>,
    toMix: <><path d="M6 4v16M18 4v16M3 15h6M15 9h6" /></>,
    toShow: <><path d="M20 13v7H4V4h7" /><path d="M17 3v8M13 7h8" /></>,
    plus: <path d="M12 5v14M5 12h14" />, expand: <path d="m6 6 6 6-6 6M13 6l6 6-6 6" />, close: <path d="m6 6 12 12M18 6 6 18" />,
    save: <><path d="M5 3h12l4 4v14H3V3h2ZM7 3v6h9V3M7 21v-8h10v8" /></>,
    folder: <path d="M3 7V4h6l2 3h10v13H3V7Zm0 3h18" />,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" /></>,
    undo: <path d="m8 4-5 5 5 5M3 9h10c8 0 8 11 0 11h-3" />, redo: <path d="m16 4 5 5-5 5m5-5H11c-8 0-8 11 0 11h3" />,
    eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    eyeOff: <><path d="m3 3 18 18M9 5.4A10 10 0 0 1 12 5c6 0 10 7 10 7a20 20 0 0 1-3 3.8M6 7c-2.5 2-4 5-4 5s4 7 10 7a12 12 0 0 0 5-1.2" /></>,
    layers: <><path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5" /></>,
    surface: <><path d="M3 5c6-6 12 6 18 0M3 12c6-6 12 6 18 0M3 19c6-6 12 6 18 0" /></>,
    orbital: <><circle cx="12" cy="12" r="8" strokeDasharray="2 2" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" /></>,
    sculpture: <><path d="M12 2c8 0 10 7 6 11s1 8-6 9S2 16 6 11 4 2 12 2Z" /><path d="M12 3c-4 6 6 9 0 18" /></>,
    fractal: <><path d="m12 2 9 5v10l-9 5-9-5V7Z" /><path d="m12 6 5 3v6l-5 3-5-3V9Zm0 4 2 2-2 2-2-2Z" /></>,
    kaleidoscope: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" /><circle cx="12" cy="12" r="3.5" /></>,
    super8: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 8h18M3 16h18M7 4v4m5-4v4m5-4v4M7 16v4m5-4v4m5-4v4M7 14h3v-2h3v-2h4" /></>,
    oil: <><path d="M12 2C9 7 4 10 4 15a8 8 0 0 0 16 0c0-5-5-8-8-13Z" /><path d="M8 15a4 4 0 0 0 4 4" /><circle cx="14" cy="12" r="2" /></>,
    liquid: <><circle cx="9" cy="9" r="6" /><circle cx="17.5" cy="16.5" r="3.5" /><circle cx="7" cy="19" r="2" /><circle cx="18" cy="6" r="1.5" /></>,
    scope: <><circle cx="12" cy="12" r="9" /><path d="M3 12c3-8 6-8 9 0s6 8 9 0" /></>,
    smokecloud: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7" /><path d="M4 5c2 1 2 3 1 4M20 19c-2-1-2-3-1-4M19 4c-1 2-3 2-4 1M5 20c1-2 3-2 4-1" /></>,
    morphogen: <><path d="M4 4c5 3 5 13 0 16M9 3c5 4 5 14 0 18M14 3c5 4 5 14 0 18M19 4c3 4 3 12 0 16" /></>,
    meridian: <><circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" /></>,
    graphic: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><path d="M12 3v4m9 5h-4m-5 9v-4M3 12h4" /></>,
    livingink: <><circle cx="8" cy="8" r="4"/><circle cx="16" cy="15" r="5"/></>,
    relief: <><path d="m3 6 7-3v15l-7 3Zm11 0 7-3v15l-7 3Z"/></>,
    resonance: <><circle cx="12" cy="12" r="9"/><path d="M5 5c14 0 0 14 14 14M19 5C5 5 19 19 5 19"/></>,
    glitchtunnel: <><rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10.5 10.5h3v3h-3zM3 12h4M17 12h4"/></>,
    rings: <><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/></>,
    soundtunnel: <><ellipse cx="6" cy="12" rx="3" ry="9"/><ellipse cx="12" cy="12" rx="3" ry="9"/><ellipse cx="18" cy="12" rx="3" ry="9"/></>,
    strata: <><path d="M4 21c0-7 3-9 8-9s8 2 8 9M7 21c0-4 2-6 5-6s5 2 5 6"/><circle cx="12" cy="7" r="5"/><path d="M9 7c1-2 5-2 6 0"/></>,
    moire: <><circle cx="9" cy="12" r="3"/><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="3"/><circle cx="15" cy="12" r="6"/></>,
    solidlight: <><circle cx="5" cy="12" r="1.5"/><path d="M7 11 21 3M7.5 11.5 21 8.5M7.5 12.5 21 15.5M7 13l14 8"/></>,
    cathedral: <><path d="M3 21V11a9 9 0 0 1 18 0v10M7 21v-9a5 5 0 0 1 10 0v9M10 21v-8a2 2 0 0 1 4 0v8"/></>,
    fracture: <><path d="m13 10 2-7M13 10l8-1M13 10l5 11M13 10 7 21M13 10 3 13M13 10 5 4M9 6.8l5.3-.8 3.2 3.4-1.7 6.8-6.3.4L8 11.5Z"/></>,
    iris: <><path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0Z"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></>,
    eventhorizon: <><circle cx="12" cy="12" r="4"/><path d="M8.2 13.4C4.5 14.700 2 16.100 2.500 17c.8 1.500 8.500-.2 14-3s6.800-5 5-5.700c-1-.4-3.200 0-5.800.8M6 10.500a6.500 6.500 0 0 1 12-1"/></>,
    infinity: <><path d="m12 2 9 5v10l-9 5-9-5V7ZM12 12v10M12 12 3 7M12 12l9-5"/><path d="m12 7 4 2.300v5l-4 2.300-4-2.300v-5Z"/></>,
    ferro: <><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM10.500 7.200 12 2l1.500 5.200M16.800 10.500 22 12l-5.200 1.500M13.500 16.800 12 22l-1.500-5.200M7.200 13.500 2 12l5.200-1.500M14.900 7.900l4.200-3-3 4.200M16.100 14.900l3 4.200-4.200-3M9.100 16.100l-4.200 3 3-4.200M7.900 9.100l-3-4.200 4.200 3"/></>,
    medusa: <><path d="M4 11a8 8 0 0 1 16 0c-1.300 1.600-2.700 1.600-4 0-1.300 1.600-2.700 1.600-4 0-1.300 1.600-2.700 1.600-4 0-1.300 1.600-2.700 1.600-4 0ZM7 14c2 3-2 4 0 7M12 14c2 3-2 4 0 7M17 14c2 3-2 4 0 7"/></>,
    lightning: <path d="M14 2 5 13h6l-2 9L19 10h-6Z"/>,
    swarm: <><circle cx="12" cy="11" r="1.600"/><circle cx="8" cy="8" r="1"/><circle cx="16" cy="7" r="1.200"/><circle cx="7" cy="13" r="1.300"/><circle cx="17" cy="13" r="1"/><circle cx="12" cy="16" r="1.200"/><circle cx="12" cy="5" r=".8"/><circle cx="3.500" cy="10" r=".7"/><circle cx="20.500" cy="10" r=".7"/><circle cx="8" cy="18.500" r=".7"/><circle cx="17" cy="18" r=".7"/></>,
    masks: <><path d="M5 9a7 7 0 0 1 14 0c0 6-3 12-7 12S5 15 5 9Z"/><circle cx="9.500" cy="10" r="1.300"/><circle cx="14.500" cy="10" r="1.300"/><ellipse cx="12" cy="16" rx="2.200" ry="1.600"/><path d="M6 5 4 2M18 5l2-3"/></>,
    clay: <><ellipse cx="12" cy="18.500" rx="7" ry="2.700"/><rect x="7" y="10.500" width="10" height="5.300" rx="1.800"/><ellipse cx="12" cy="8.200" rx="6" ry="2.200"/><circle cx="12" cy="4" r="1.900"/></>,
    paperstage: <><path d="M3 21h18M5 21v-7l3-3 3 3v7M16 21v-8"/><circle cx="16" cy="10" r="3"/><path d="M4 7a3 3 0 0 1 6 0"/></>,
    brush: <><path d="M4 17c3-9 6-9 7-4s4 4 9-6"/><path d="M4 20.500c4-9 6-9 8-4s4 3 8-5"/></>,
    dancers: <><circle cx="12" cy="4.500" r="2"/><path d="M12 7v6M12 9 6 6M12 9l6-3M12 13l-4 3 1 5M12 13l5 2-1 6"/></>,
    creature: <><path d="M7 21c0-4-2-5-2-9a7 7 0 0 1 14 0c0 4-2 5-2 9M10.500 21c0-2 .5-3 1.500-3s1.500 1 1.500 3M7 5 5 2M17 5l2-3"/><circle cx="9.500" cy="11" r="1.800"/><circle cx="15" cy="12.500" r="1"/></>,
    afterimage: <><circle cx="9" cy="5" r="2"/><path d="M9 8v6l-3 6M9 14l3 6M9 9 4 5M9 9l5-4M15 8c2 3 2 8 1 12M19 6c2.500 4 2.500 10 1 14"/></>,
    arabesque: <><circle cx="12" cy="12" r="2.5"/><path d="M12 9.500c-3-3-2-6 0-7.500 2 1.500 3 4.500 0 7.500ZM12 14.500c-3 3-2 6 0 7.500 2-1.500 3-4.500 0-7.500ZM9.500 12c-3-3-6-2-7.500 0 1.500 2 4.500 3 7.500 0ZM14.500 12c3-3 6-2 7.500 0-1.500 2-4.500 3-7.500 0Z"/></>,
    blacklight: <><path d="M12 12c1-2 4-1 4 1.500S13.500 18 11 18s-6-2-6-6 3-8 8-8"/><path d="M16.500 3.500h.01M20 6h.01M21.500 10h.01M20.500 14.500h.01M18 18.500h.01"/></>,
    rosettes: <><circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="5"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300 19 19M19 5l-1.700 1.700M6.700 17.300 5 19"/></>,
    opfold: <><path d="M3 3h18v18H3ZM11 3v18M11 11h10M5.500 3v18M8 3v18M14 14v4h4M17 14h1v1M11 7h10"/></>,
    fluted: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 3v18M12 3v18M16 3v18"/></>,
    louvre: <><path d="M8 3h8M5 7.5h14M4 12h16M5 16.5h14M8 21h8"/><circle cx="12" cy="12" r="2.5"/></>,
    strands: <><path d="M6 3c5 3 5 6 0 9s-5 6 0 9M12 3c5 3 5 6 0 9s-5 6 0 9M18 3c5 3 5 6 0 9s-5 6 0 9"/></>,
    lantern: <><path d="M7 4h10M4.5 9h15M4.5 15h15M7 20h10"/><path d="M7 4c-1.5 1-2.5 3-2.5 5M17 4c1.5 1 2.5 3 2.5 5M7 20c-1.5-1-2.5-3-2.5-5M17 20c1.5-1 2.5-3 2.5-5"/></>,
    agate: <><path d="M12 3c5-1 9 3 9 8s-3 10-9 10-9-4-9-9 4-8 9-9Z"/><path d="M12 8c3-1 5 1 5 4s-2 5-5 5-5-2-5-5 2-3 5-4Z"/><circle cx="12" cy="12.5" r="1"/></>,
    dotlattice: <><circle cx="5" cy="5" r="1"/><circle cx="12" cy="5" r="1.6"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="2.6"/><circle cx="19" cy="12" r="1.6"/><circle cx="5" cy="19" r="1"/><circle cx="12" cy="19" r="1.6"/><circle cx="19" cy="19" r="1"/></>,
    chromablocks: <><path d="M3 4h11v4H3zM17 4h4v4h-4zM3 11h5v3H3zM11 11h10v3H11zM3 17h13M3 20h13M19 17h2v3h-2z"/></>,
    texturecuts: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h6V3M15 21v-6h6M9 9l6 6M12 3v4M3 15h4"/></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 6-6 4 4 3-3 5 5" /></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" /></>,
    copy: <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V3H3v13h5" /></>,
    wave: <path d="M2 12c4-13 6-13 10 0s6 13 10 0" />,
    unlock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V6a4 4 0 0 1 8 0v4" /></>,
    shuffle: <><path d="M3 6h3c6 0 6 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-1 4-3m4-6c1-2 2-3 4-3h3m-4-4 4 4-4 4" /></>,
    library: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M12 8h5M12 12h5"/></>,
    inspector: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16M6 8h6M6 12h4"/></>,
    focus: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>,
    settings: <><path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></>,
    search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>,
    check: <path d="m4 12 5 5L20 6" />, arrow: <path d="m9 5 7 7-7 7" />,
    left: <path d="m15 6-6 6 6 6" />, right: <path d="m9 6 6 6-6 6" />, up: <path d="m6 15 6-6 6 6" />, down: <path d="m6 9 6 6 6-6" />,
    grid: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h18M12 3v18" /></>,
    swap: <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" />,
    reset: <><path d="M3 11a9 9 0 1 1 3 8M3 4v7h7" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></>,
    more: <><circle cx="5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="19" cy="12" r="1.2" fill="currentColor" /></>,
    star: <path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z" />,
    pin: <path d="M9 3h6l-1 6 3 3H7l3-3-1-6ZM12 12v9" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.info}</svg>;
}

/** A colour swatch. Its picker sends a change for every tick of a drag: all of them until it closes are one gesture. */
export function ColourInput({ label, value, onChange, onStart, onEnd }: { label: string; value: string; onChange: (colour: string) => void; onStart: () => void; onEnd: () => void }) {
  const input = useRef<HTMLInputElement>(null), open = useRef(false), end = useRef(onEnd);
  end.current = onEnd;
  // React's onChange is the native `input` event; the native `change`, which it does not offer, comes once, as the picker closes.
  const done = () => { if (open.current) { open.current = false; end.current(); } };
  useEffect(() => { const el = input.current!; el.addEventListener('change', done); return () => el.removeEventListener('change', done); }, []);
  return <input ref={input} aria-label={label} type="color" value={value} onBlur={done} onChange={e => { open.current = true; onStart(); onChange(e.target.value); }} />;
}

/** The number typed in a box, held inside its limits; null when it is not a number. */
export function typedNumber(text: string, min: number, max: number): number | null {
  const n = text.trim() ? Number(text) : NaN;
  return Number.isFinite(n) ? clamp(n, min, max) : null;
}
/** A number box that keeps its own draft and hands it over on blur or Enter; Escape drops it. */
export function NumberBox({ label, value, min, max, step, onCommit }: { label: string; value: number; min: number; max: number; step: number | 'any'; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null), cancelled = useRef(false);
  const commit = () => {
    const n = draft === null || cancelled.current ? null : typedNumber(draft, min, max);
    cancelled.current = false; setDraft(null);
    if (n !== null && n !== value) onCommit(n);
  };
  return <input type="number" aria-label={label} min={min} max={max} step={step} value={draft ?? value} onChange={e => setDraft(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape' && draft !== null) { e.stopPropagation(); cancelled.current = true; e.currentTarget.blur(); } }} />;
}

/** The palette of the layer whose controls are showing, so a control that picks a palette swatch (1 to 6) can draw them. */
export const SwatchPalette = createContext<string[] | null>(null);
/** The macro pins of the layer whose controls are showing. Rows outside a provider (Map, Motion, transform) show no pin. */
export const MacroPins = createContext<{ pinned: ReadonlySet<string>; /** The keys of this layer that can be pinned. */ pinnable: ReadonlySet<string>; max: number; toggle: (key: string) => void } | null>(null);
/** The motion of the layer whose controls are showing: which setting's is open, and its editor, drawn under that setting's row. */
export const MotionRows = createContext<{ /** Where its motion has a setting now. */ value?: (key: string) => number | undefined; open: string | null; /** Whether a setting can move. */ can: (key: string) => boolean; off: (key: string) => void; editor: ReactNode } | null>(null);
/**
 * Set where controls are drawn as a rack device's cells. `scope` keeps their ids apart from another device's; `only` leaves
 * the rest out; `pick` turns every cell into a choice for the dial being mapped.
 */
export const RackCells = createContext<{ scope: string; /** A setting's name as this device says it. */ name?: (label: string, key?: string) => string; only: ReadonlySet<string> | null; pick?: { /** The dial being mapped. */ now: number; dialOf: (key: string) => number | null; choose: (key: string) => void }; /** Create's rack: the device places its settings itself. */ rail?: RailApi; /** What a hand has said to Vary about them. */ vary?: VaryCells } | null>(null);
/** A whole-number control over the six palette swatches (0 may mean "none"), as its description says. */
export const isSwatchControl = (d: ParameterDefinition) => d.step === 1 && d.max === 6 && d.min <= 1 && /palette swatch|1–6/i.test(d.description ?? '');

/** One setting's slider: ordinary drags and keys land on its step, and holding Shift moves it at a tenth of the speed (drags: slider-grab.ts). */
export function Slider({ definition: d, value, usual, read, label, id, title, disabled, onChange, onDoubleClick, onStart, onEnd }: { definition: ParameterDefinition; value: number; /** Where a drag rests on its way past, whatever the steps. */ usual?: number; /** What it says. */ read?: string; label: string; id?: string; title: string; disabled?: boolean; onChange: (n: number) => void; onDoubleClick: () => void; onStart: () => void; onEnd: () => void }) {
  const fineBy = fineStep(d), share = (n: number) => (n - d.min) / (d.max - d.min) * 100, percent = share(value), middle = d.min < 0 && d.max > 0 ? share(0) : 0;
  // The slider itself steps in the fine step so fine values are representable; ordinary drags and keys still land on d.step.
  const snapFine = (n: number) => snapParameter(d, n, fineBy);
  const near = (n: number) => usual !== undefined && Math.abs(n - usual) <= fineBy / 2;
  return <input id={id} aria-label={label} aria-valuetext={read} data-usual={usual} disabled={disabled} type="range" min={d.min} max={d.max} step={fineBy} value={value} style={{ '--fill': `${percent}%`, /** The rack's bars fill from 0, wherever it stands. */ '--from': `${Math.min(middle, percent)}%`, '--to': `${Math.max(middle, percent)}%` } as CSSProperties} title={title}
    onPointerDown={onStart} onPointerUp={onEnd} onPointerCancel={onEnd}
    onDoubleClick={onDoubleClick}
    onKeyDown={e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); onStart();
      const by = e.shiftKey ? fineBy : d.step;
      onChange(snapFine(value + (['ArrowRight', 'ArrowUp'].includes(e.key) ? by : -by)));
    }}
    onKeyUp={onEnd} onChange={e => { const n = Number(e.target.value); onChange(near(n) ? usual! : snapParameter(d, n, (e.nativeEvent as MouseEvent).shiftKey ? fineBy : d.step)); }} />;
}

export interface ParameterProps {
  /** The setting's name in the layer's motion, where that is not its key. */ motionKey?: string; definition: ParameterDefinition; value: number; animated: boolean;
  onChange: (n: number) => void; onAnimate?: () => void; onStart: () => void; onEnd: () => void; extra?: ReactNode; readOnly?: boolean;
  /** Not a layer's setting: its number is shown as it is kept. */ plain?: boolean;
  /** The rail alone. The device draws it, in its place. */ placed?: boolean; name?: string; /** The second of two in one place: a mark for a name. */ sign?: string;
}
export function Parameter(props: ParameterProps) {
  const rail = useRail();
  if (!rail) return <PlainParameter {...props} />;
  return !props.placed && rail.own.has(props.motionKey ?? props.definition.key) ? null : <RailBar {...props} />;
}
/** What a setting goes back to, where the layer it belongs to is known: its look's value, or the one it starts with. */
export const Usual = createContext<((key: string) => number | undefined) | null>(null);
function PlainParameter({ definition: d, value, animated, onChange, onAnimate, onStart, onEnd, extra, readOnly = false, motionKey = d.key, plain = false }: ParameterProps) {
  const motion = useContext(MotionRows), waves = !!onAnimate && (!motion || motion.can(motionKey)), expanded = waves && motion?.open === motionKey;
  const sound = useContext(SoundRows), linkable = !!sound && waves && (sound.can(motionKey) || !!sound.link(motionKey)), linked = linkable && !!sound!.link(motionKey)?.on;
  const palette = useContext(SwatchPalette), swatches = palette && palette.length >= 6 && isSwatchControl(d) ? palette : null;
  const link = useContext(ParamLinks)?.(d) ?? null, pinApi = useContext(KnobPinContext);
  const sleeping = useContext(Asleep).has(d.key), cells = useContext(RackCells), id = `${cells?.scope ?? ''}parameter-${motionKey}`;
  const pins = useContext(MacroPins), pinnable = !!pins && pins.pinnable.has(d.key), pinned = !!pins?.pinned.has(d.key);
  // Fine control works in tenths of a slider step, so values show one more decimal place.
  const fineBy = fineStep(d);
  const precision = Math.min(7, Math.max(0, Math.ceil(-Math.log10(fineBy))));
  const usual = useContext(Usual)?.(motionKey) ?? d.default, units = plain ? null : unitsOf(d);
  const reset = () => { if (value !== usual) onChange(usual); };
  const formatted = units ? units.plain(value) : String(Number(value.toFixed(precision)));
  const [draft, setDraft] = useState(formatted), editing = useRef(false), cancelled = useRef(false), dirty = useRef(false);
  useEffect(() => { if (!editing.current) setDraft(formatted); }, [formatted]);
  const commit = () => {
    editing.current = false;
    if (cancelled.current || !dirty.current) { cancelled.current = false; dirty.current = false; setDraft(formatted); return; }
    dirty.current = false;
    const n = units ? units.parse(draft) : draft.trim() ? Number(draft) : NaN;
    if (n === null || !Number.isFinite(n)) { setDraft(formatted); return; }
    const next = clamp(d.step === 1 ? Math.round(n) : n, d.min, d.max);
    setDraft(units ? units.plain(next) : String(Number(next.toFixed(precision))));
    if (next !== value) onChange(next);
  };
  if (cells?.only && !cells.only.has(d.key)) return null;
  const dial = cells?.pick?.dialOf(d.key);
  return <><div data-key={cells ? d.key : undefined} className={`parameter${d.step < 0.001 ? ' precise-parameter' : ''}${link ? ' has-link' : ''}${linkable ? ' has-sound' : ''}${sleeping ? ' asleep' : ''}`} onContextMenu={e => askSetting(e, d, pinApi && canKnob(d) ? pinApi : null, { motion: motion ? () => motion.off(motionKey) : undefined, sound: sound ? () => sound.off(motionKey) : undefined, link: link?.onClear })}><div className="parameter-label"><label title={`${d.description ? `${d.label}: ${d.description}` : d.label}\nDouble-click to reset`} htmlFor={id} onDoubleClick={reset}>{cells?.name?.(d.label, d.key) ?? d.label}</label><div><button className="parameter-reset" aria-label={`Reset ${d.label}`} title={`Reset ${d.label}`} disabled={value===usual} onClick={reset}>↺</button>{extra}{waves && <button className={`mod-button ${animated ? 'active' : ''}`} onClick={onAnimate} title={`Animate ${d.label}`} aria-pressed={animated} aria-expanded={motion ? expanded : undefined}><Icon name="wave" size={14} /></button>}{linkable && <SoundButton label={d.label} motionKey={motionKey} api={sound!} />}<input aria-label={`${d.label} value`} disabled={readOnly} type="number" min={units ? units.plain(d.min) : d.min} max={units ? units.plain(d.max) : d.max} step={units ? 'any' : d.step} value={draft} onFocus={() => { editing.current = true; dirty.current = false; }} onChange={e => { dirty.current = true; setDraft(e.target.value); }} onBlur={commit} onKeyDown={e => { if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur(); } else if (e.key === 'Enter' || ((e.metaKey || e.ctrlKey) && ['s', 'o'].includes(e.key.toLowerCase()))) e.currentTarget.blur(); }} /></div></div>{swatches ? <div className="swatch-row" role="radiogroup" aria-label={d.label}>{Array.from({ length: 7 - d.min }, (_, n) => n + d.min).map(n =>
      <button key={n} type="button" role="radio" aria-checked={Math.round(value) === n} className={`swatch${n === 0 ? ' none' : ''}`} style={n ? { background: swatches[n - 1] } as CSSProperties : undefined}
        aria-label={n === 0 ? `${d.label}: none` : `${d.label}: palette colour ${n}`} title={n === 0 ? 'None' : `Palette colour ${n}`} disabled={readOnly}
        onClick={() => { onStart(); onChange(n); onEnd(); }} />)}</div> : <Slider id={id} label={d.label} definition={d} value={value} usual={usual} disabled={readOnly} title={`${cells && d.description ? `${d.label}: ${d.description}\n` : ''}Double-click to reset · hold Shift for fine control · right-click to animate or link`} onChange={onChange} onDoubleClick={reset} onStart={onStart} onEnd={onEnd} />}
    {pinnable && <button type="button" className={`macro-pin${pinned ? ' on' : ''}`} aria-label={pinned ? `Unpin ${d.label}` : `Pin ${d.label} to macros`} aria-pressed={pinned}
      title={pinned ? `Unpin ${d.label} from the macros` : pins!.pinned.size >= pins!.max ? `The macros hold ${pins!.max}` : `Pin ${d.label} to the macros`} disabled={!pinned && pins!.pinned.size >= pins!.max} onClick={() => pins!.toggle(d.key)}><Icon name="pin" size={12} /></button>}{link && <ParamLinkButton label={d.label} api={link} />}{linked && !swatches && <SoundMark min={d.min} max={d.max} read={() => sound!.value(motionKey)} />}
    {cells?.pick && <button type="button" className={`cell-pick${dial === undefined || dial === null ? '' : dial === cells.pick.now ? ' on here' : ' on'}`} aria-pressed={dial !== undefined && dial !== null} title={dial === undefined || dial === null ? `Put ${d.label} on this dial` : `On dial ${dial + 1}`} aria-label={`Map ${d.label}`} onClick={() => cells.pick!.choose(d.key)}>{dial === undefined || dial === null ? '' : dial + 1}</button>}</div>{expanded && motion!.editor}{linkable && sound!.open === motionKey && sound!.strip}</>;
}

/**
 * The Shape tab of Studio's layer inspector: the choices, then the setting groups in Studio's order and folding, then
 * the finish settings and palette. Studio passes its image panel, surface editor and smoke audio input as slots.
 * paramExtra: shown beside a setting's label (Map's ∿). readOnly: a setting that cannot be moved here.
 */
/** The Kaleidoscope's own controls: where it takes its picture from, and how it folds it. */
function KaleidoscopePanel({ layer, isBottom, onParam, onChoose, onRemove, onFit, echo }: {
  layer: Layer; isBottom: boolean; onParam: (key: string, value: number) => void; onChoose?: () => void; onRemove: () => void; onFit: (fit: 'contain' | 'cover') => void; echo: ReactNode;
}) {
  const input = kaleidoscopeInput(layer.params), spiral = Math.round(layer.params.spiral ?? 0) === 1;
  const [failed, setFailed] = useState<string | null>(null);
  const image = layer.image, unreadable = !!image && failed === image.dataUrl;
  // Decode on its own, so a failure that happens before the preview mounts is still noticed.
  useEffect(() => {
    if (!image) return;
    const probe = new Image(), url = image.dataUrl;
    probe.onerror = () => setFailed(url);
    probe.src = url;
    probe.decode().catch(() => setFailed(url));
  }, [image?.dataUrl]);
  return <div className="kaleidoscope-options">
    <ChoiceParameter label="Source" name="Source" options={KALEIDOSCOPE_SOURCES} value={input} onChange={n => onParam('input', n)} />
    {input === KALEIDOSCOPE_INPUT.image && <div className="image-settings kaleidoscope-image">
      {image && !unreadable && <img src={image.dataUrl} alt={image.name} onError={() => setFailed(image.dataUrl)} />}
      <p className="muted-text" role={unreadable || !image ? 'status' : undefined}>{!image ? 'No image chosen. Showing the motif instead.' : unreadable ? 'This image could not be loaded. Showing the motif instead.' : image.name}</p>
      <div className="button-row">{onChoose && <button className="secondary-button" onClick={onChoose}>{image ? 'Replace image' : 'Choose image'}</button>}{image && <button className="secondary-button" onClick={onRemove}>Remove image</button>}</div>
      {image && <label className="stacked-label">Image fit<select aria-label="Image fit" value={image.fit} onChange={e => onFit(e.target.value as 'contain' | 'cover')}><option value="cover">Cover</option><option value="contain">Contain</option></select></label>}
    </div>}
    {input === KALEIDOSCOPE_INPUT.below && <p className="muted-text">{isBottom ? 'Nothing is below this layer yet, so it shows empty. ' : 'Folds the picture drawn beneath this layer. '}Echo does not apply to the layer below.</p>}
    {input === KALEIDOSCOPE_INPUT.feedback && <><p className="muted-text">Each frame folds a faded copy of the last one. Raise Echo amount to see it; at 0 the motif shows.</p>{echo}</>}
    {kaleidoscopeDrawsMotif(layer.params) && <ChoiceParameter label="Motif" name="Motif" options={KALEIDOSCOPE_MOTIFS} value={layer.params.motif ?? 0} onChange={n => onParam('motif', n)} />}
    {kaleidoscopeDrawsMotif(layer.params) && <ChoiceParameter label="Morphs into" name="Morphs into" options={KALEIDOSCOPE_MORPHS} value={layer.params.morphTo ?? 0} onChange={n => onParam('morphTo', n)} />}
    <SwitchParameter k="spiral" label="Spiral" on={spiral} onChange={on => onParam('spiral', on ? 1 : 0)}><label className="checkbox-row"><input type="checkbox" aria-label="Spiral" checked={spiral} onChange={e => onParam('spiral', e.target.checked ? 1 : 0)} />Spiral</label></SwitchParameter>
    {spiral ? <p className="muted-text">The spiral replaces the mirrors with a repeating spiral. Motif scale moves in whole steps here.</p> : <ChoiceParameter label="Symmetry" name="Symmetry" options={KALEIDOSCOPE_SYMMETRIES} value={layer.params.group ?? 0} onChange={n => onParam('group', n)} />}
  </div>;
}

function OrbitalLookControls({ onRecall }: { onRecall: (id: string, locks: OrbitalLookLocks) => void }) {
  const [look, setLook] = useState('');
  const [locks, setLocks] = useState<OrbitalLookLocks>({ layout: false, motion: false, colour: false });
  return <details className="control-section orbital-look-controls">
    <summary>Look cues</summary>
    <label className="stacked-label">Look
      <select aria-label="Orbital Chroma look" value={look} onChange={event => setLook(event.target.value)}>
        <option value="" disabled>Choose a look</option>
        {ORBIT_LOOKS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <div className="orbital-look-locks">
      {(['layout', 'motion', 'colour'] as const).map(key => <label className="checkbox-row" key={key}>
        <input type="checkbox" checked={locks[key]} onChange={event => setLocks({ ...locks, [key]: event.target.checked })} />
        Keep {key}
      </label>)}
    </div>
    <button className="text-button" type="button" disabled={!look} onClick={() => onRecall(look, locks)}>Recall look</button>
  </details>;
}

export function LayerShapeControls({ isBottomLayer = false, onChooseKaleidoscopeImage, locked = false, layer: selected, edit, onAnimateKey, onStart, onEnd, seed, duration, loopSeconds, width, height, notify, oilFine, setOilFine, imageSlot, surfaceSlot, scopeAudioSlot, tunnelAudioSlot, graphicAudioSlot, parametersSlot, paramExtra, readOnly }: {
  layer: Layer; edit: (change: (l: Layer) => Layer) => void; onAnimateKey?: (key: string) => void; onStart: () => void; onEnd: () => void;
  seed: number; duration: number; /** Map: how long the loop really takes at the show's speed, for the Safety notes. */ loopSeconds?: number; /** The project's output size: the Fluted Glass note reads limits at the shape the layer is drawn in. */ width: number; height: number; notify: (message: string) => void; oilFine: boolean; setOilFine: (change: (on: boolean) => boolean) => void;
  imageSlot?: ReactNode; surfaceSlot?: ReactNode; scopeAudioSlot?: ReactNode; tunnelAudioSlot?: ReactNode; graphicAudioSlot?: ReactNode;
  /** Replaces the setting groups and the seed row with an instrument's own surface. */
  parametersSlot?: ReactNode;
  paramExtra?: (d: ParameterDefinition) => ReactNode; readOnly?: (d: ParameterDefinition) => boolean;
  isBottomLayer?: boolean; onChooseKaleidoscopeImage?: () => void;
  /** Map: a locked shape's effect. Every control in it is disabled, choices and swatches too. */
  locked?: boolean;
}) {
  const definitions = steadyDefinitions(selected), sleeping = asleep(selected, 'src'), rail = useRail();
  const pickPattern = (i: number) => edit(l => ({ ...l, params: { ...l.params, style: i, ...(l.kind === 'surface' && i === SURFACE_FOLD ? { variant: 0 } : {}) } }));
  const morphOnBeat = (on: boolean) => edit(l => ({ ...l, params: { ...l.params, foldMorphBeat: Number(on) } }));
  const isFold = selected.kind === 'surface' && selected.params.style === SURFACE_FOLD;
  const isOrbital = selected.kind === 'orbital';
  const scopeMode = definitions.find(d => d.key === 'scopeMode');
  const scopeLocked = scopeMode && readOnly?.(scopeMode);
  const readyColours = ownsStrata(selected) && (selected.params.strataColours ?? 0) > 0; // the picture ignores the layer palette
  const isEmber = selected.kind === 'scope' && selected.params.scopeMode === 1;
  const emberScheme = isEmber ? EMBER_PALETTES.find(look => look.palette.every((colour, i) => colour === selected.palette[i]))?.id ?? '' : '';
  const cellWave = selected.kind === 'graphic' && isCellWave(selected.params.style, selected.params.variant);
  const isFoil = selected.kind === 'sculpture' && selected.params.form === FOLDED_FOIL_FORM;
  const specialPalettes = isFold ? FOLD_PALETTES : cellWave ? CELL_WAVE_PALETTES : isOrbital ? ORBIT_PALETTES : isFoil ? FOIL_PALETTES : null;
  const palettes = specialPalettes ? [...specialPalettes, ...PALETTE_LIBRARY] : PALETTE_LIBRARY;
  const paletteName = palettes.find(choice => choice.colors.every((color, i) => color === selected.palette[i]?.toLowerCase()))?.name ?? '';
  const paletteOptionsMarkup = (options: typeof PALETTE_LIBRARY) => options.map(choice => <option key={choice.name} value={choice.name}>{choice.name}</option>);
  const scopeSwatch = (i: number) => isEmber && i === 5 ? 'Smoke tint' : scopePaletteLabels[i];
  const foilMaterial = isFoil ? FOIL_MATERIALS.find(look =>
    Object.entries(look.params).every(([key, value]) => selected.params[key] === value))?.name ?? '' : '';
  const controlGroups = selected.kind === 'super8'
    ? super8ControlGroups.filter(([title]) => title !== 'Film gate' || selected.params.gateMode > 0)
      .map(([title, keys]) => ({ title, defs: keys.flatMap(key => definitions.find(d => d.key === key) ?? []).filter(d => d.key !== 'sprockets' || selected.params.gateMode === 2) }))
    : (['Shape', 'Motion', 'Material', 'Camera'] as const).map(title => ({ title, defs: definitions.filter(d => d.section === title) }));
  /** A plain sculpture has two colours of its own; lines use the first five. */
  const coloured = (i: number) => selected.kind === 'sculpture' && !isFoil ? i === 0 || i === 2 : !(ownsStrata(selected) && i === 5);
  const shownColours = selected.palette.filter((_, i) => coloured(i));
  const colours = <div className={`palette-editor${paletteIdle(selected) ? ' asleep' : ''}`}>{selected.palette.map((color, i) => {
            if (!coloured(i)) return null;
            const label = isFoil ? (i === 5 && selected.params.foilBody === 1 ? 'Background B and warm light' : FOIL_SWATCHES[i])
              : isFold ? foldSwatches[i]
              : selected.kind === 'sculpture' ? (i === 0 ? 'Base color' : 'Sheen color')
              : selected.kind === 'oil' ? oilPaletteLabels[i]
              : selected.kind === 'liquid' ? liquidPaletteLabels[i]
              : selected.kind === 'scope' ? scopeSwatch(i)
              : selected.kind === 'super8' ? super8PaletteLabels[i]
              : selected.kind === 'creature' ? creaturePaletteLabels[i]
              : isLoopKind(selected.kind) ? loopPaletteLabels[i]
              : isOrbital ? ORBIT_SWATCHES[i]
              : cellWave && i === 5 ? 'Palette background' : undefined;
            return <label key={i} style={{ background: color }} title={label ?? `Color ${i + 1}`}>
              <ColourInput label={label ?? `Palette color ${i + 1}`} value={color} onStart={onStart} onEnd={onEnd}
                onChange={colour => edit(l => ({ ...l, palette: l.palette.map((c, j) => i === j ? colour : c) }))} />
            </label>;
          })}</div>;
  const specialName = isFold ? 'Liquid Fold' : isOrbital ? 'Orbital Chroma' : isFoil ? 'Folded Foil' : 'Packed Tiles';
  const paletteGroups = [...(isEmber ? [{ label: 'Ember', palettes: EMBER_PALETTES.map(p => ({ name: p.name, colors: p.palette })) }] : []), ...(specialPalettes ? [{ label: specialName, palettes: specialPalettes }] : []), { label: isEmber || specialPalettes ? 'Palettes' : '', palettes: PALETTE_LIBRARY }];
  return <SleepingRows layer={selected} keys={sleeping}><fieldset className="layer-controls" disabled={locked}>
        {patterns[selected.kind] && (rail ? <ChoiceParameter k="style" label={selected.kind === 'fractal' ? 'Fractal family' : 'Pattern'} name="Pattern" options={patterns[selected.kind]!} value={selected.params.style ?? 0} onChange={pickPattern} /> : <div className="field-group"><label>{selected.kind === 'fractal' ? 'Fractal family' : 'Pattern'}</label><div className="pattern-picker">{patterns[selected.kind]!.map((label, i) => <button key={i} aria-pressed={Math.round(selected.params.style ?? 0) === i} className={Math.round(selected.params.style ?? 0) === i ? 'active' : ''} onClick={() => pickPattern(i)}>{label}</button>)}</div></div>)}
        {isInstrument(selected.kind) && <p className="projection-help" title={`Pattern scale reveals more of the field. Field background controls transparent gaps.${selected.kind==='livingink' ? ' Growth family and Branching prepare a seeded chemical pattern; playback animates its flow and pigment.' : ''}`}>{INSTRUMENTS.find(i=>i.kind===selected.kind)!.description}</p>}
        {isOrbital && <div className="orbital-choices">
          <OrbitalLookControls key={selected.id} onRecall={(look, locks) => edit(layer => recallOrbitalLook(layer, look, locks))} />
          <div>{definitions.filter(d => d.key in ORBIT_CHOICES).map(d => (
            <ChoiceParameter key={d.key} label={d.label} name={d.label} options={[...ORBIT_CHOICES[d.key as keyof typeof ORBIT_CHOICES]]}
              value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} />
          ))}</div>
          {selected.params.orbitPlayback === 2 && <p className="motion-help">The cue fades at the end of the composition duration. Return to start to replay it.</p>}
        </div>}
        {selected.kind === 'morphogen' && <div>{definitions.filter(d => d.key in MORPH_CHOICES).map(d => (
          <ChoiceParameter key={d.key} label={d.label} name={d.label} options={[...MORPH_CHOICES[d.key as keyof typeof MORPH_CHOICES]!]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} />
        ))}</div>}
        {selected.kind === 'rings' && <div>{definitions.filter(d => d.key in RING_CHOICES).map(d => (
          <div key={d.key} title={`${d.label}: ${d.description}`}><ChoiceParameter label={d.label} name={d.label} options={RING_CHOICES[d.key]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} /></div>
        ))}</div>}
        {selected.kind === 'soundtunnel' && <div>{definitions.filter(d => d.key in TUNNEL_CHOICES).map(d => (
          <div key={d.key} title={`${d.label}: ${d.description}`}><ChoiceParameter label={d.label} name={d.label} options={TUNNEL_CHOICES[d.key]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} /></div>
        ))}</div>}
        {selected.kind === 'moire' && <div>{definitions.filter(d => d.key in MOIRE_CHOICES).map(d => {
          const note = d.key === 'moireSafety' && moireLimitNote(selected.params, loopSeconds ?? duration, width / height, 1 / selected.transform.scale);
          return <div key={d.key} title={`${d.label}: ${d.description}`}><ChoiceParameter label={d.label} name={d.label} options={MOIRE_CHOICES[d.key]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} />
            {note !== false && <p className="muted-text limit-note" title={note || undefined}>{note}</p>}</div>;
        })}</div>}
        {selected.kind === 'fluted' && <div>{definitions.filter(d => d.key in FLUTE_CHOICES).map(d => {
          const note = d.key === 'glassSafety' && fluteLimitNote(selected.params, loopSeconds ?? duration, width / height, height, 1 / selected.transform.scale);
          return <div key={d.key} title={`${d.label}: ${d.description}`}><ChoiceParameter label={d.label} name={d.label} options={FLUTE_CHOICES[d.key]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} />
            {note !== false && <p className="muted-text limit-note" title={note || undefined}>{note}</p>}</div>;
        })}</div>}
        {definitions.filter(d => d.key in INSTRUMENT_CHOICES).map(d => (
          <div key={d.key} title={`${d.label}: ${d.description}`}><ChoiceParameter label={d.label} name={d.label} options={INSTRUMENT_CHOICES[d.key]}
            value={selected.params[d.key]} disabled={readOnly?.(d)} onChange={value => edit(layer => ({ ...layer, params: { ...layer.params, [d.key]: value } }))} /></div>
        ))}
        {selected.kind === 'kaleidoscope' && <KaleidoscopePanel key={selected.id} layer={selected} isBottom={isBottomLayer}
          onParam={(key, value) => edit(l => ({ ...l, params: { ...l.params, [key]: value, ...(key === 'input' && value === KALEIDOSCOPE_INPUT.feedback && !((l.params.echo ?? 0) > 0) ? { echo: .8 } : {}) } }))}
          onChoose={onChooseKaleidoscopeImage}
          onRemove={() => edit(l => { const { image: _removed, ...rest } = l; return rest; })}
          onFit={fit => edit(l => ({ ...l, image: l.image ? { ...l.image, fit } : undefined }))}
          echo={definitions.filter(d => d.key === 'echo').map(d => <Parameter key={d.key} definition={{ ...d, label: 'Echo amount', description: 'How long the folded picture lingers from frame to frame. 0 shows the motif alone; higher values leave longer trails.' }} value={selected.params.echo ?? 0} animated={!!selected.modulations.echo} onChange={n => edit(l => ({ ...l, params: { ...l.params, echo: n } }))} onAnimate={onAnimateKey ? () => onAnimateKey('echo') : undefined} onStart={onStart} onEnd={onEnd} />)} />}
        {selected.kind === 'graphic' && <div className="graphic-options">
          <ChoiceParameter label="Pattern family" name="Graphic family" options={GRAPHIC_FAMILIES} value={selected.params.style} onChange={style => edit(l => applyPreset(l, GRAPHIC_LOOKS.find(look => look.params.style === style)!.id))} />
          <ChoiceParameter label="Starting look" name="Graphic look" options={GRAPHIC_VARIANTS[Math.round(selected.params.style)]} value={selected.params.variant} onChange={variant => edit(l => {
            const look = GRAPHIC_LOOKS.find(look => look.params.style === l.params.style && look.params.variant === variant);
            return look ? applyPreset(l, look.id) : { ...l, params: { ...l.params, variant } };
          })} />
          {selected.params.style === 2 && !cellWave && <>
            <ChoiceParameter label="Tile finish" name="Tile finish" options={['Solid', 'Hollow outlines', 'Nested contours']} value={selected.params.fill} onChange={fill => edit(l => ({...l, params:{...l.params,fill}}))} />
            <ChoiceParameter label="Wave layout" name="Tile wave layout" options={['Still', 'Linear sweep', 'Radial ripple']} value={selected.params.sweep} onChange={sweep => edit(l => ({...l, params:{...l.params,sweep}}))} />
          </>}
          {selected.params.style === 3 && <ChoiceParameter label="Shape profile" name="Spiral shape profile" options={['Circle','Line','Triangle','Square','Pentagon','Hexagon','Heptagon','Octagon','Nonagon','Decagon']} value={selected.params.profile} onChange={profile => edit(l => ({...l, params:{...l.params,profile}}))} />}
          {selected.params.style === 4 && <ChoiceParameter label="Path corners" name="Path corners" options={['Square','Round','Soft bevel']} value={selected.params.corners} onChange={corners => edit(l => ({...l, params:{...l.params,corners}}))} />}
          <p>Pattern background at 0 leaves gaps transparent.</p>
        </div>}
        {selected.kind === 'surface' && selected.params.style !== SURFACE_FOLD && <ChoiceParameter label="Variant" name="Surface variant" options={SURFACE_VARIANTS[Math.round(selected.params.style ?? 0)]} value={selected.params.variant} onChange={variant => edit(l => ({ ...l, params: { ...l.params, variant } }))} />}
        {isFold && <ChoiceParameter label="Fold shape" name="Fold shape" options={FOLD_SHAPES} value={selected.params.foldShape ?? 0}
          onChange={foldShape => edit(l => ({ ...l, params: { ...l.params, foldShape } }))} />}
        {isFold && <SwitchParameter k="foldMorphBeat" label="Morph on next beat" on={!!selected.params.foldMorphBeat} onChange={morphOnBeat}><label className="checkbox-row"><input type="checkbox" checked={!!selected.params.foldMorphBeat}
          onChange={e => morphOnBeat(e.target.checked)} />
          Morph on next beat</label></SwitchParameter>}
        {isFold && <ChoiceParameter label="Opening motion" name="Fold opening motion" options={FOLD_PATHS} value={selected.params.foldPath ?? 0}
          onChange={foldPath => edit(l => ({ ...l, params: { ...l.params, foldPath } }))} />}
        {isFold && <ChoiceParameter label="Flow direction" name="Fold flow direction" options={FOLD_DIRECTIONS} value={selected.params.foldDirection} onChange={foldDirection => edit(l => ({ ...l, params: { ...l.params, foldDirection } }))} />}
        {selected.kind === 'sculpture' && <ChoiceParameter label="Form" name="Sculpture form" options={sculptureForms} value={selected.params.form} onChange={form => edit(l => ({ ...l, params: { ...l.params, form } }))} />}
        {isFoil && <>
          <ChoiceParameter label="Foil body" name="Foil body" options={['Sheet', 'Inflated']} value={selected.params.foilBody ?? 0}
            onChange={foilBody => edit(l => ({ ...l, params: { ...l.params, foilBody } }))} />
          <ChoiceParameter k="foilMotion" label="Motion style" name="Foil motion" options={FOIL_MOTIONS} value={selected.params.foilMotion ?? 0}
            onChange={foilMotion => edit(l => ({ ...l, params: { ...l.params, foilMotion } }))} />
          <label className="stacked-label">Material style<select aria-label="Foil material style" value={foilMaterial} onChange={e => {
            const look = FOIL_MATERIALS.find(item => item.name === e.target.value);
            if (look) edit(l => ({ ...l, params: { ...l.params, ...look.params } }));
          }}><option value="" disabled>Custom</option>{FOIL_MATERIALS.map(look => <option key={look.name}>{look.name}</option>)}</select></label>
          <ChoiceParameter k="foilGrey" label="View" name="Foil view" options={['Material', 'Grey proof']} value={selected.params.foilGrey ?? 0}
            onChange={foilGrey => edit(l => ({ ...l, params: { ...l.params, foilGrey } }))} />
        </>}
        {selected.kind === 'fractal' && <div className="fractal-options"><ChoiceParameter k="variant" label="Variant" name="Fractal variant" options={FRACTAL_VARIANTS[Math.round(selected.params.style ?? 0)]} value={selected.params.variant ?? 0} onChange={variant => edit(l => ({ ...l, params: { ...l.params, variant } }))} />{Math.round(selected.params.style ?? 0) === 2 && <ChoiceParameter k="radial" label="Radial fold" name="Mandelbox radial fold" options={['Off', 'On']} value={selected.params.radial ?? 0} onChange={radial => edit(l => ({ ...l, params: { ...l.params, radial } }))} />}<ChoiceParameter k="quality" label="Render quality" name="Fractal render quality" options={['Draft', 'Standard', 'High']} value={selected.params.quality ?? 2} onChange={quality => edit(l => ({ ...l, params: { ...l.params, quality } }))} /><p>Quality sets export sampling; preview is lighter.</p></div>}
        {selected.kind === 'fractal' && selected.params.style === 3 && <ChoiceParameter label="Travel mode" name="Fractal travel mode" options={['Manual', 'Loop']} value={selected.params.autoTravel} onChange={autoTravel => edit(l => ({ ...l, params: { ...l.params, autoTravel } }))} />}
        {selected.kind === 'fractal' && <ChoiceParameter label="Colouring" name="Fractal colouring" options={coloringModes} value={selected.params.colorMode} onChange={colorMode => edit(l => ({ ...l, params: { ...l.params, colorMode } }))} />}
        {scopeMode && <ChoiceParameter label="Oscilloscope mode" name="Oscilloscope mode" options={SCOPE_MODES} value={selected.params.scopeMode ?? 0} disabled={scopeLocked}
          onChange={scopeMode => edit(l => ({ ...l, params: { ...l.params, scopeMode } }))} />}
        {isEmber && <ChoiceParameter label="Smoke style" name="Smoke style" options={[...EMBER_SMOKE_STYLES]} value={selected.params.emberSmokeStyle ?? 1} disabled={scopeLocked} onChange={emberSmokeStyle => edit(l => ({ ...l, params: { ...l.params, emberSmokeStyle } }))} />}
        {isEmber && <ChoiceParameter label="Smoke source" name="Smoke source" options={[...EMBER_SMOKE_ORIGINS]} value={selected.params.emberSmokeOrigin ?? 0} disabled={scopeLocked} onChange={emberSmokeOrigin => edit(l => ({ ...l, params: { ...l.params, emberSmokeOrigin } }))} />}
        {cellWave && <details className="control-section">
          <summary>Reflection motion</summary>
          <ChoiceParameter label="Reflection pattern" name="Reflection pattern"
            options={CELL_LIGHT_LAYOUTS} value={selected.params.cellLightLayout}
            onChange={cellLightLayout => edit(l => ({...l, params:{...l.params, cellLightLayout}}))} />
          <ChoiceParameter label="Light cycles per loop" name="Light cycles per loop"
            options={CELL_LIGHT_CYCLES} value={selected.params.cellLightCycles}
            onChange={cellLightCycles => edit(l => ({...l, params:{...l.params, cellLightCycles}}))} />
        </details>}
        {isEmber && scopeAudioSlot}
        {selected.kind === 'soundtunnel' && tunnelAudioSlot}
        {cellWave &&
          <details className="control-section" open>
            <summary>Tile highlight audio</summary>
            <ChoiceParameter label="Highlight input" name="Tile highlight input"
              options={CELL_AUDIO_SOURCES.map(source => source.label)} value={selected.params.cellAudioSource}
              onChange={cellAudioSource => edit(l => ({...l, params:{...l.params, cellAudioSource}}))} />
            {graphicAudioSlot}
          </details>}
        {selected.kind === 'super8' && <div className="super8-options"><ChoiceParameter label="Mode" name="Super 8 mode" options={SUPER8_MODES} value={selected.params.mode} onChange={mode => edit(l => ({ ...l, params: { ...l.params, mode } }))} /><ChoiceParameter label="Substrate" name="Super 8 substrate" options={['Transparent cutout', 'Painted paper']} value={selected.params.substrate} onChange={substrate => edit(l => ({ ...l, params: { ...l.params, substrate } }))} /><ChoiceParameter label="Projector view" name="Super 8 projector view" options={['Full canvas', 'Rounded gate', 'Film strip']} value={selected.params.gateMode} onChange={gateMode => edit(l => ({ ...l, params: { ...l.params, gateMode } }))} /><p>Paint holds at the film frame rate. Frame advance and shutter move between exposures. Reel turns scroll the strip; Full canvas fills the output without a border.</p></div>}
        {isInstrument(selected.kind) && !['soundtunnel', 'rings', 'fluted', 'moire', 'creature'].includes(selected.kind) && !isLoopKind(selected.kind) && selected.params.reliefMode !== 2 && selected.params.inkMode !== 2 && <ChoiceParameter label="Motion phrase" name="Motion phrase" options={['Steady travel','Gather and release','Drift and settle']} value={selected.params.phrase} onChange={phrase=>edit(l=>({...l,params:{...l.params,phrase}}))}/>}
        {selected.kind === 'livingink' && <>{selected.params.inkMode===2&&<ChoiceParameter label="Chemical resolution" name="Chemical resolution" options={['128 × 128','256 × 256','384 × 384']} value={selected.params.simulationQuality} onChange={simulationQuality=>edit(l=>({...l,params:{...l.params,simulationQuality}}))}/>}<ChoiceParameter label="Pigment motion" name="Pigment motion" options={['Prepared growth','Flowing pigment loop','Evolving chemistry']} value={selected.params.inkMode} onChange={inkMode=>{if(inkMode===2&&duration>60){notify('Shorten the clip to 60 seconds before enabling evolving chemistry.');return;}if(inkMode===2&&selected.modulations.scale){notify('Remove Pattern scale animation before enabling evolving chemistry.');return;}edit(l=>({...l,params:{...l.params,inkMode}}));}}/>{selected.params.inkMode===2&&<p className="motion-help">{(selected.params.loopReturn??0)>0?'Evolving chemistry grows through the loop, then recedes back to its seeds over the Loop return share, so it loops seamlessly.':'Evolving chemistry develops through this clip and stops at the end. Raise Loop return to make it loop.'} Growth and transport settings re-prepare its fixed simulation.</p>}</>}
        {selected.kind === 'relief' && <ChoiceParameter label="Relief construction" name="Relief construction" options={['Shaded field','Hinged solids','Concertina sheet']} value={selected.params.reliefMode} onChange={reliefMode=>edit(l=>({...l,params:{...l.params,reliefMode}}))}/>}
        {selected.kind === 'livingink' && <ChoiceParameter label="Growth family" name="Ink growth family" options={['Seeded cells','Fingerprints','Coral labyrinth','Cellular lace']} value={selected.params.pattern} onChange={pattern=>edit(l=>({...l,params:{...l.params,pattern}}))}/>}
        {selected.kind === 'relief' && selected.params.reliefMode !== 2 && selected.params.panelMove !== 2 && <ChoiceParameter k="axis" label="Hinge axis" name="Relief hinge axis" options={['Vertical','Horizontal','Diagonal']} value={selected.params.axis} onChange={axis=>edit(l=>({...l,params:{...l.params,axis}}))}/>}
        {selected.kind === 'oil' && <div className="oil-options"><ChoiceParameter label="Render quality" name="Oil render quality" options={['Draft', 'Standard', 'High']} value={selected.params.quality} onChange={quality => edit(l => ({ ...l, params: { ...l.params, quality } }))} /><ChoiceParameter label="Substrate" name="Oil substrate" options={['Transparent cutout', 'Colored substrate']} value={selected.params.substrate} onChange={substrate => edit(l => ({ ...l, params: { ...l.params, substrate } }))} />{selected.params.substrate === 0 && <p>Keeps glass tint and reflections.</p>}{!rail && <button className="oil-fine-button" aria-expanded={oilFine} onClick={() => setOilFine(value => !value)}>{oilFine ? 'Hide fine tuning' : 'Show fine tuning'}<Icon name={oilFine ? 'up' : 'down'} size={13} /></button>}{oilFine && !rail && <p>Fine tuning: dome softness, lens bulge, branching, edge colour.</p>}</div>}
        {imageSlot}
        {selected.kind === 'strata' && <details className="control-section inspector-section" open><summary>Lines</summary>
          <StrataSection layer={selected} definitions={[...definitions]} edit={edit} animate={onAnimateKey} onStart={onStart} onEnd={onEnd} extra={paramExtra} readOnly={readOnly} loopSeconds={loopSeconds ?? duration} /></details>}
        {parametersSlot ?? controlGroups.map(({ title, defs: groupDefs }) => { const defs = groupDefs.filter(d => !(selected.kind === 'kaleidoscope' && (KALEIDOSCOPE_OWN_KEYS.includes(d.key) || kaleidoscopeHidden(selected.params).has(d.key))) && !choiceKeys.includes(d.key) && !(selected.kind === 'livingink' && d.key === 'pattern') && !(selected.kind === 'relief' && d.key === 'axis') && !(selected.kind === 'graphic' && graphicChoiceKeys.includes(d.key)) && !gradingKeys.includes(d.key) && (selected.kind !== 'oil' || oilFine || rail || !oilFineControls.includes(d.key))).map(d => ({ ...d, advanced: d.advanced || secondaryShapeControls[selected.kind]?.includes(d.key) && !(isFoil && ['stretch', 'foldFrequency'].includes(d.key)) })); if (!defs.length) return null; return <details className="control-section inspector-section" key={`${selected.kind}-${title}`} open={title === 'Shape' || title === 'Paint geometry' || (selected.kind === 'fractal' || isFold) && title === 'Motion' || isFold && title === 'Material'}><summary>{title}<span>{defs.length}</span></summary>{defs.filter(d=>!d.advanced).map(d => <Parameter key={d.key} definition={d} value={selected.params[d.key] ?? d.default} animated={!!selected.modulations[d.key]} onChange={n => edit(l => ({ ...l, params: { ...l.params, [d.key]: n } }))} onAnimate={!onAnimateKey || d.step === 1 || d.preparation || d.structural ? undefined : () => onAnimateKey(d.key)} extra={paramExtra?.(d)} readOnly={readOnly?.(d)} onStart={onStart} onEnd={onEnd} />)}{defs.some(d=>d.advanced)&&<details className="advanced-controls"><summary>Advanced {title.toLowerCase()}<span>{defs.filter(d=>d.advanced).length}</span></summary>{defs.filter(d=>d.advanced).map(d=><Parameter key={d.key} definition={d} value={selected.params[d.key]??d.default} animated={!!selected.modulations[d.key]} onChange={n=>edit(l=>({...l,params:{...l.params,[d.key]:n}}))} onAnimate={!onAnimateKey||d.step===1||d.preparation||d.structural?undefined:()=>onAnimateKey(d.key)} extra={paramExtra?.(d)} readOnly={readOnly?.(d)} onStart={onStart} onEnd={onEnd}/>)}</details>}</details>; })}
        {surfaceSlot}
        {selected.kind !== 'image' && selected.kind !== 'morphogen' && !(readyColours && parametersSlot) && <section className="control-section">
          {!readyColours && <>
          {!rail && <h3>Palette</h3>}
          {!rail && isEmber && <label className="stacked-label">Colour scheme<select aria-label="Ember colour scheme" value={emberScheme} disabled={scopeLocked}
            onChange={e => { const look = EMBER_PALETTES.find(item => item.id === e.target.value); if (look) edit(l => ({ ...l, palette: [...look.palette] })); }}>
            <option value="" disabled>Custom</option>{EMBER_PALETTES.map(look => <option value={look.id} key={look.id}>{look.name}</option>)}
          </select></label>}
          {rail ? <PlacedPalette><PalettePicker now={selected.palette} shown={shownColours} idle={paletteIdle(selected)} disabled={locked || !!scopeLocked && isEmber} groups={paletteGroups} onPick={palette => { onStart(); edit(l => ({ ...l, palette: [...palette] })); onEnd(); }} editor={colours} /></PlacedPalette> : colours}
          {!rail && <label className="stacked-label palette-choice">Palette preset<select aria-label="Palette preset" value={paletteName}
            onChange={e => { const choice = palettes.find(item => item.name === e.target.value); if (choice) edit(l => ({ ...l, palette: [...choice.colors] })); }}>
            <option value="" disabled>Custom</option>
            {specialPalettes && <optgroup label={specialName}>{paletteOptionsMarkup(specialPalettes)}</optgroup>}
            {specialPalettes ? <optgroup label="Palette library">{paletteOptionsMarkup(PALETTE_LIBRARY)}</optgroup>
              : paletteOptionsMarkup(PALETTE_LIBRARY)}
          </select></label>}
          </>}
          {!parametersSlot && <div className="seed-row"><label>Seed<input aria-label="Layer seed" type="number" min="0" max="4294967295" value={selected.params.seed ?? seed} onChange={e => edit(l => ({ ...l, params: { ...l.params, seed: clamp(Math.round(Number(e.target.value)), 0, 4294967295) } }))} /></label><button className="icon-button" title="Next seed" onClick={() => edit(l => ({ ...l, params: { ...l.params, seed: ((l.params.seed ?? 1) + 1) >>> 0 } }))}><Icon name="shuffle" size={15} /></button></div>}
        </section>}
  </fieldset></SleepingRows>;
}
