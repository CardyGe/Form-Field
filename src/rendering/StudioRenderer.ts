import { FrameGate } from './gate';
import type { Link } from '../react/links';
import type { OrbitalClock } from '../core/orbital';
import { TunnelAudio, usesTunnelAudio } from '../react/tunnel-audio';
import { EmberSmokeAudio, usesEmberSmokeAudio, type SmokeAudioFrame } from '../react/ember-smoke';
import { TileLightAudio, usesTileLightAudio } from '../react/tile-light';
import type { Signals } from '../react/signals';
import {FINISH_KEYS, FINISH_PARAMETERS} from '../core/finishing';
import { InstrumentRenderer } from './InstrumentRenderer';
import { Carry } from '../core/carry';
import { STEP_FADE_MS, stepLeft, steppedBetween } from '../core/step-fade';
import { ProgramGate, ProgramsCompiling, retryWhenLinked, type LinkingProgram } from './program-gate';
import { isInstrument } from '../core/instruments';
import * as THREE from 'three';
import { GraphicRenderer } from './GraphicRenderer';
import { isRadialPattern } from '../core/graphics';
import { OrbitalRenderer } from './OrbitalRenderer';
import { KaleidoscopeRenderer, kaleidoscopeInputMode } from './KaleidoscopeRenderer';
import { graphicRenderPlan } from './graphic-view';
import { imageFit, sourceViewMatrix } from './source-view';
import { EXRExporter, ZIP_COMPRESSION } from 'three/addons/exporters/EXRExporter.js';
import { LayerLinks, withoutLayerLinks } from '../core/layer-links';
import { heardLayer } from '../mix/board';
import { evaluateLayer, frameCount, phaseAtFrame } from '../core/timeline';
import { echoAppliedInSource, echoFade, echoSettings, feedbackActive, feedbackFragment, frameAtPhase, historyFrames, kaleidoscopeInput, supportsFeedback } from './feedback';
import { channelSliceCounts, echoWeights, previewSliceScale, slicePhase, sliceWarpScale, slitActive, slitFragment, sliceDelays, sliceSourceRenders, supportsSlitScan } from './slitscan';
import { TIME_ECHO, TIME_MEDIAN, medianFramePlan, type MedianPlan, timeGatherFragment, timeMedianFragment, timeMode, timeTargetNeeds } from './time-stats';
import { KALEIDOSCOPE_INPUT, parameterDefinitions, SURFACE_FOLD } from '../core/project';
import { FOLDED_FOIL_FORM } from '../core/foil';
import type { Layer, Project } from '../shared/types';
import { encodePNG } from './png';
import { fractalFragment } from './fractal';
import { oilFieldsFragment, oilPaintFragment, oilLensFragment } from './oil';
import { oilMotion, OIL_WAKE_SAMPLES } from './oil-motion';
import { OilPatternBaker } from './oil-pattern';
import { liquidFragment } from './liquid';
import { FoldTransition, type FoldTransitionFrame } from './fold-transition';
import { ScopeRenderer } from './ScopeRenderer';
import { SmokeCloudRenderer } from './SmokeCloud';
import { compositesPlainly, plainOverFragment } from './smoke-cloud-composite';
import { MeridianRenderer, type MeridianRuntime } from './MeridianRenderer';
import { MorphogenRenderer, morphogenKey } from './MorphogenRenderer';
import { MeridianGovernor, type MeridianQuality } from '../meridian/governor';
import { BLUE_NOISE_SIZE, blueNoise, printActive, printShimmerShift, printUniforms, retroColours } from './print-screen';
import { HaloPass } from './HaloPass';
import { effectRuns } from './effect-chain';
import { BLOOM_HEIGHTS, BloomPyramid, StreakBlur, bloomChannelWeights, glowActive, glowBrightFragment, lightTarget, setWrap, supportsGlow } from './bloom';
import { gradientStops, lensActive, lensFragment, safeMidpoint, spectralWeights, whiteBalance } from './colour-lens';
import { currentFragment, currentRows, driverBlurFragment, driverFragment, driverRows, layerWarpView, lumaSigma, warpActive, warpFragment, warpPicture, warpPoints } from './warp';
import { CHAR_PICKS, CHAR_SETS, TILE_ODD_ROWS, TILE_STYLES, cellColourFragment, fitCellGrid, tileFragment, tilesActive } from './tiles';
import { CRT_TINTS, crtFragment, databendFragment, dropFragment, loopFrame, signalActive, signalStages, vhsFragment } from './signal';
import { blockGrid, jpegFragments, jpegSamples, jpegSteps } from './jpeg-blocks';
import { sortAcross, sortActive, sortBackFragment, sortLineRanges, sortMapFragment, sortMaxRun, sortPasses, sortPixel, sortPolar, sortPolarRanges, sortRunFragment, sortStepFragment, swingRange } from './sort';
import { StrataHold, ownsStrata, strataActive, strataSettings } from './strata';
import { StrataPass } from './StrataPass';
import { DatamoshPass } from './DatamoshPass';
import { DepthPass } from './DepthPass';
import { NeonPass } from './NeonPass';
import { EXTRAS, activeExtras, extraActive, extrasActive, type ExtraId } from './extras';
import { EXTRA_PASSES, type ExtraPass } from './extras/index';
import { pointsActive, depthActive, neonActive, popActive, rasterActive, raysActive } from './depth';
import { moshActive, moshKey, supportsMosh } from './datamosh';
import { GLYPH_PX, GLYPH_SPREAD, buildGlyphAtlas } from './glyph-atlas';
import { SURFACE_DEFAULTS, snapQuarterTurn, tileBlockers, tilePeriod } from '../core/tile-edges';
import { packDroplets, liquidPackKey, LIQUID_BINS, LIQUID_SLOTS } from './liquid-pack';
import { finiteEvolving } from '../core/playback';
import { super8Fragment } from './super8';
import { super8ProjectorFragment } from './super8-projector';
import type { GpuTimer } from './gpu-timer';
import { super8Clock, super8History, super8Transport, SUPER8_HISTORY } from './super8-motion';
import { sculptureDeformation, sculptureDetail, sculptureLight, sculptureBackdropFragment, createSculptureTorusGeometry } from './sculpture';
import { foilBackgroundFragment, foilReflection } from './foil';
import {
  fullscreenVertex, surfaceFragment, imageFragment, compositeFragment,
  finishFragment, displayFragment, stepFadeFragment,
  downsampleFragment,
  patternFrameFragment,
} from './shaders';

const TAU = Math.PI * 2;
const SCULPTURE_SHAPE_DEFAULTS = Object.fromEntries(parameterDefinitions('sculpture')
  .filter(({ key }) => ['form','lobes','thickness','stretch','curl','foldFrequency','asymmetry','ridgeScale',
    'foilBody','foilMotion','foilDirection','foilTravel','foilFlow','foilGather','foilDelay','foilHold','foilWidth',
    'foilHighlightWidth','foilSparkle','foilOptics','foilDispersion','foilColourTravel','foilGrey'].includes(key) || key.startsWith('sculpt'))
  .map(({ key, default: value }) => [key,value]));
const FRACTAL_DEFAULTS = Object.fromEntries(parameterDefinitions('fractal')
  .filter(({ key }) => !['cycles','saturation','hue','colorMode','colorSteps','colorMix'].includes(key)).map(({ key, default: value }) => [key, value]));
const LIQUID_UNIFORMS = ['dropLight','scale','drift','warp','breathing','shimmer','thickness','outline','backgroundOpacity','crowding','dimple','rim','floaters','farLayer','farBlur','refraction','wash','vein','merge','press','pressRadius','pressPulse','pressX','pressY','vignette','focus','fringe','grain'];
const LIQUID_DEFAULTS = Object.fromEntries(parameterDefinitions('liquid').filter(({ key }) => LIQUID_UNIFORMS.includes(key)).map(({ key, default: value }) => [key, value]));
/** Baked droplet layouts kept ready; switching between a few looks does not rebuild them. */
const LIQUID_LAYOUTS = 4;
const OIL_DEFAULTS = Object.fromEntries(parameterDefinitions('oil').map(({ key, default: value }) => [key, value]));
const DEFAULT_PALETTE = ['#26cfee', '#adfc35', '#ec72dd', '#7535c0', '#ff805f', '#152043'];
type Uniforms = Record<string, THREE.IUniform>;
interface Asset { texture: THREE.Texture; promise: Promise<THREE.Texture> }
/** Per-layer feedback history: `current` holds the layer output at `frame`. */
/**
 * Per-layer feedback history. `current` holds the layer output at `frame`;
 * when `previousValid`, `next` holds the output at frame - 1.
 */
interface FeedbackState {
  /** The loop's frame count. A change discards the history. */
  total: number;
  /** The layer settings of the latest step. */
  key: string;
  frame: number;
  current: THREE.WebGLRenderTarget;
  next: THREE.WebGLRenderTarget;
  previousValid: boolean;
  /** Frames run since the history was last black. */
  depth: number;
  /** The history covers the full warm-up with the current settings. */
  exact: boolean;
  /** Preview only: an exact history being rebuilt in the background. */
  settle: { key: string; frame: number; step: number; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget } | null;
  spare: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null;
}
/** A seek in the preview draws at most this many earlier frames at once; playing or the paused settle fills in the rest. */
const PREVIEW_WARMUP = 6;
/** The preview steps through short forward jumps instead of warming up again. A wall locked to a fast tempo takes longer strides than this. */
const PREVIEW_STEP_LIMIT = 8;
/** Background settle source renders per preview frame while paused. */
const SETTLE_CHUNK = 6;
/** Source renders per feedback step: one, or one per time slice. */
const stepCost = (layer: Layer) => slitActive(layer) ? sliceSourceRenders(layer) : 1;
const layerKey = (layer: Layer) =>
  JSON.stringify(layer, (key, value) => key === 'dataUrl' && typeof value === 'string' ? `${value.length}:${value.slice(-64)}` : value);

function viewUniforms(): Uniforms {
  return {uView:{value:new THREE.Matrix3()},uViewInverse:{value:new THREE.Matrix3()},uViewScale:{value:1}};
}
function setSourceView(uniforms: Uniforms, matrix: THREE.Matrix3, scale: number): void {
  (uniforms.uView.value as THREE.Matrix3).copy(matrix);
  (uniforms.uViewInverse.value as THREE.Matrix3).copy(matrix).invert();
  uniforms.uViewScale.value=1/scale;
}

function material(fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: fullscreenVertex, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
}

/** Chromatic Field with the periodic TILE branch; see surface.ts. */
function tiledSurfaceMaterial(): THREE.ShaderMaterial {
  const result = material(surfaceFragment, { ...surfaceUniforms(), uTile: { value: new THREE.Vector2() } });
  result.defines = { TILE: '' }; result.name = 'tiledSurface';
  return result;
}

function surfaceUniforms(): Uniforms {
  return {
    ...viewUniforms(),
    uPalette: { value: DEFAULT_PALETTE.map((hex) => new THREE.Color(hex)) },
    uAspect: { value: 1 }, uPhase: { value: 0 }, uLoopPhase: { value: 0 }, uSeed: { value: 0 },
    uFoldMorphFrom: { value: 0 }, uFoldMorphMix: { value: 1 }, uFoldMorphDirection: { value: 0 },
    uResolution:{value:new THREE.Vector2(1,1)},
    ...Object.fromEntries(Object.entries(SURFACE_DEFAULTS).map(([key,value])=>[`u${key[0].toUpperCase()}${key.slice(1)}`,{value}])),
  };
}

/** One program per pixel sort shape, by the SHAPE define (see sort.ts), all sharing `uniforms`. */
function sortShapes(fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial[] {
  return [0, 1, 2].map(shape => { const result = material(fragmentShader, uniforms); result.defines = { SHAPE: shape }; return result; });
}

function target(depth = false, bytes = false): THREE.WebGLRenderTarget {
  const result = new THREE.WebGLRenderTarget(1, 1, {
    type: bytes ? THREE.UnsignedByteType : THREE.HalfFloatType,
    format: THREE.RGBAFormat, depthBuffer: depth, stencilBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
  result.texture.colorSpace = bytes ? THREE.NoColorSpace : THREE.LinearSRGBColorSpace;
  return result;
}

/** The uniforms every JPEG damage pass shares (signalCommon's and the block size). */
function jpegUniforms(): Uniforms {
  return { uSource: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLines: { value: 1 }, uSeed: { value: 0 }, uFrame: { value: 0 }, uAmount: { value: 0 }, uBlock: { value: 8 }, uChromaX: { value: 8 }, uN: { value: 8 }, uNc: { value: 8 } };
}

function number(layer: Layer, key: string, fallback: number): number {
  const value = layer.params[key];
  return Number.isFinite(value) ? value : fallback;
}
const oilPatternSeed = (layer: Layer): number => Math.round(number(layer, 'seed', 0)) % 1000003;

/** Kinds that draw geometry, or Smoke Cloud's sparks, straight into the source. Every other kind fills it with one shader, which smooths its own edges. */
const SOLID_KINDS: ReadonlySet<Layer['kind']> = new Set(['sculpture', 'relief', 'orbital', 'smokecloud']);
/** Whether a layer draws into the smoothed target. Fold looks change along the frame's diagonal without it. */
/** Finishes that read the frame around a pixel: a Graphic Pattern, kept as one repeating tile, must be laid into the frame for them. */
const framesPattern = (l: Layer): boolean => l.kind === 'graphic' && l.params.patLayout > 0 || feedbackActive(l) || slitActive(l) || warpActive(l) || strataActive(l) || lensActive(l) || sortActive(l) ||
  depthActive(l) || tilesActive(l) || signalActive(l) || glowActive(l) || printActive(l) || extrasActive(l) || !!effectRuns(l);
const drawsSolid = (layer: Layer) => SOLID_KINDS.has(layer.kind) || layer.kind === 'surface' && layer.params.style === SURFACE_FOLD;
/** An effect's targets are kept this long after its last use: a link can rest an amount at zero between beats. */
const REST_MS = 5000;
/** An effect a knob, link or animation can raise on a playing look: the settings that switch it on, the layers that take it, and its passes. */
interface Finish { keys: readonly string[]; takes(layer: Layer): boolean; passes(): readonly Pass[] }
/** A program and the format it draws into: the driver builds it for good only on its first draw into that format. */
interface Pass { program: THREE.ShaderMaterial; into: 'colour' | 'floats' | 'pair' }
const colour = (...programs: THREE.ShaderMaterial[]): Pass[] => programs.map(program => ({ program, into: 'colour' }));
const FINISH_DEFAULTS: Record<string, number> = { saturation: 1, exposure: 1, ...Object.fromEntries(FINISH_PARAMETERS.map(d => [d.key, d.default])) };
/** The settings a Smoke Cloud needs the full compositor for (see compositesPlainly). */
const COMPOSITE_KEYS = [...FINISH_KEYS, 'saturation', 'hue', 'exposure', 'glow'];
const atRest = (key: string): number => FINISH_DEFAULTS[key] ?? 0;
/** Settles when the last renderer's pass is built: building one holds up every picture on the graphics card, so they go one at a time. */
let building: Promise<void> = Promise.resolve();
const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });
/** Longest a project's preparation waits for a shader compile. */
const COMPILE_WAIT_MS = 15000;

/**
 * Whose gate a graphics context's draws go through. While that gate is on, a draw whose shader is still linking is refused
 * here, before three.js would wait for it. A context with one renderer has one gate; the mixer's decks take turns.
 */
interface DrawTurn { gate: ProgramGate | null }
const drawTurns = new WeakMap<THREE.WebGLRenderer, DrawTurn>();
function drawTurn(renderer: THREE.WebGLRenderer): DrawTurn {
  let turn = drawTurns.get(renderer);
  if (turn) return turn;
  const own: DrawTurn = turn = { gate: null }, draw = renderer.render.bind(renderer);
  drawTurns.set(renderer, own);
  renderer.render = (scene, camera) => {
    const { gate } = own;
    if (gate?.on) {
      const materials: THREE.Material[] = [];
      scene.traverse(object => { const m = (object as THREE.Mesh).material; if (m) materials.push(...(Array.isArray(m) ? m : [m])); });
      if (!gate.knows(materials)) {
        gate.awaitTurn();
        gate.before([...renderer.compile(scene, camera)].map(m => (renderer.properties.get(m) as { currentProgram?: LinkingProgram }).currentProgram));
        gate.remember(materials);
      }
    }
    draw(scene, camera);
  };
  return own;
}

/** What a frame hears. */
export interface StudioSound { signals: Signals; now: number; externalTempo?: boolean; tempoOnly?: boolean; loop?: number; /** The composition as it is set, where what is drawn has already been moved by sound (Map). */ asked?: Project }

/** A device's own phase: the loop's, moved along by the clock it is on. */
const clocked = (layer: Layer, device: string, phase: number): number => { const by = layer.clocks?.[device]; return by === undefined ? phase : ((phase + by) % TAU + TAU) % TAU; };

/**
 * One GPU pipeline for preview and export. Sources and composition are associated
 * scene-linear RGBA16F; linearOutput is finished-SDR LINEAR-sRGB, STRAIGHT alpha.
 * Only displayMaterial applies an output transfer function (sRGB) and 8-bit dither.
 * The EXR cache deliberately contains no transfer function or display metadata guess.
 */
export class StudioRenderer {
  private tileLightAudio?: TileLightAudio;
  private emberAudio?: EmberSmokeAudio;
  private tunnelAudio?: TunnelAudio;
  /** Reused by render() to read the canvas size without allocating. */
  private readonly canvasSize = new THREE.Vector2();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly maxTargetSize: number;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeometry = new THREE.PlaneGeometry(2, 2);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Where a kind that is one fullscreen shader draws: one sample, no depth. */
  private readonly flat = target();
  /** Where a kind made of geometry draws: smoothed edges and depth. Made on first use. */
  private solid: THREE.WebGLRenderTarget | null = null;
  /** The one of the two the layer being drawn uses. */
  private source = this.flat;
  private readonly samples: number;
  private readonly fractalPreview = target();
  private readonly copy = material(`precision highp float;varying vec2 vUv;uniform sampler2D uImage;void main(){gl_FragColor=texture2D(uImage,vUv);}`, { uImage: { value: null } });
  private readonly graphics = new GraphicRenderer();
  private kaleidoscope: KaleidoscopeRenderer | null = null;
  /** A mip-mapped copy of the composite, held only while a visible Kaleidoscope folds the layer below. */
  private belowCapture: THREE.WebGLRenderTarget | null = null;
  /** The capture for the layer being drawn; null when there is nothing below it. */
  private belowInput: THREE.Texture | null = null;
  /** The previous output during a feedback step, for a source that folds its own echo. */
  private feedbackHistory: THREE.Texture | null = null;
  private readonly instruments = new InstrumentRenderer();
  private readonly accumA = target();
  private readonly accumB = target();
  private readonly linearOutput = target();
  /** A step's fade (core/step-fade): the picture it goes from, and the blend shown. */
  private fadePair: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  /** The composition drawn last while playing, when, and how long ago (ms) a setting of it that goes in steps was changed. */
  private stepFrom: Project | null = null; private stepNow = 0; private stepAge = Infinity;
  private readonly byteOutput = target(false, true);
  /** Delivery-size result of a supersampled export; sized independently of the working targets. */
  private readonly resolved = target();
  private readonly surface: THREE.ShaderMaterial;
  /** Chromatic Field compiled with TILE, built on the first tiled frame. */
  private tiledSurface: THREE.ShaderMaterial | null = null;
  /** Tile edges for this frame: the project asks for it and every visible layer can tile. */
  private tiling = false;
  private readonly fractal: THREE.ShaderMaterial;
  private readonly image: THREE.ShaderMaterial;
  private readonly super8: THREE.ShaderMaterial;
  private readonly super8Projector: THREE.ShaderMaterial;
  private super8Source: THREE.WebGLRenderTarget | null = null;
  private orbital: OrbitalRenderer | null = null;
  private graphicSource: THREE.WebGLRenderTarget | null = null;
  private readonly liquid: THREE.ShaderMaterial;
  private readonly liquidLayouts = new Map<string, THREE.DataTexture>();
  private scope: ScopeRenderer | null = null;
  /** Wall-only overload fallback. Exact sampling bypasses live stepping entirely. */
  liveSimulationLevel = 0;
  private smokeClouds: SmokeCloudRenderer | null = null;
  private plainOver: THREE.ShaderMaterial | null = null;
  /** For checks: draws every layer through the full compositor. */
  fullCompositorOnly = false;
  private readonly foldTransitions = new Map<string, FoldTransition>();
  private readonly foldFrames = new Map<string, FoldTransitionFrame>();
  private foldProject: string | null = null;
  private previewPlaying = true;
  /** The phase of the last live frame, and whether this one stands at the same place (a source held at speed 0). */
  private lastPhase = NaN;
  private phaseHeld = false;
  /** The live clock's real loop this frame (none in export), for sources drawn at many phases (feedback, slit). */
  private frameLoop: number | undefined;
  private meridian: MeridianRenderer | null = null;
  private morphogen: MorphogenRenderer | null = null;
  /** Places Morphogen's finished picture in the layer's view (Scale, Position, Turn); transparent outside it. */
  private morphogenView: THREE.ShaderMaterial | null = null;
  private readonly meridianRuntime: MeridianRuntime = {};
  private performanceSet = false;
  /** Meridian's quality governor for this renderer's live picture. An export never uses it. */
  private readonly meridianGovernor = new MeridianGovernor();
  /** The Meridian layers drawn last, so state for a removed layer can be let go. */
  private meridianIds: string[] = [];
  /** One Mark record, rewritten in place, so a Mark costs no allocation per frame. */
  private meridianMark: NonNullable<MeridianRuntime['mark']> | null = null;
  private readonly drawPass = (material: THREE.ShaderMaterial, output: THREE.WebGLRenderTarget) => this.draw(material, output);
  /** Reduced-size stand-ins for `source` while the preview draws time slices. */
  private sliceSource: THREE.WebGLRenderTarget | null = null;
  private sliceSourceSmooth: THREE.WebGLRenderTarget | null = null;
  private readonly oilFields: THREE.ShaderMaterial;
  private readonly oilPaint: THREE.ShaderMaterial;
  private readonly oilLens: THREE.ShaderMaterial;
  private oilData: THREE.WebGLRenderTarget | null = null;
  private readonly oilPattern: OilPatternBaker;
  private oilUnderlay: THREE.WebGLRenderTarget | null = null;
  private readonly composite: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly stepFade: THREE.ShaderMaterial;
  private readonly display: THREE.ShaderMaterial;
  private readonly downsample: THREE.ShaderMaterial;
  private readonly feedback: THREE.ShaderMaterial;
  private readonly slit: THREE.ShaderMaterial;
  /** Slit-scan accumulation, consumed before the next layer is drawn. */
  private slitTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  /** The slit shader in its MAX-blended form: the brightest straight colour among the slices. */
  private readonly slitBound: THREE.ShaderMaterial;
  /** The slit shader in its additive form: the change Colour lag makes to red and blue. */
  private readonly slitLag: THREE.ShaderMaterial;
  /** Half the slice size, for the Brightness map. Allocated on first use. */
  private slitDriverTarget: THREE.WebGLRenderTarget | null = null;
  /** Slice size, for Colour lag. Allocated on first use. */
  private slitBoundTarget: THREE.WebGLRenderTarget | null = null;
  private slitLagTarget: THREE.WebGLRenderTarget | null = null;
  /** Echo, Darkest and Brightest: combines the slices over the slit targets. */
  private readonly timeGather: THREE.ShaderMaterial;
  /** The gather shader in its MAX-blended form: the brightest straight colour each channel combined. */
  private readonly timeBound: THREE.ShaderMaterial;
  /** The gather shader's light with no coverage: added for Echo, MAX-blended otherwise. */
  private readonly timeLight: THREE.ShaderMaterial;
  private readonly timeMedian: THREE.ShaderMaterial;
  /** Allocated only while channels remember different numbers of slices. */
  private statBoundTarget: THREE.WebGLRenderTarget | null = null;
  private statLightTarget: THREE.WebGLRenderTarget | null = null;
  /** The Median slices. Allocated on first use, within the memory budget. */
  private medianTarget: THREE.WebGLArrayRenderTarget | null = null;
  /** This frame's size for the Median array, the same for every layer. */
  private medianPlan: MedianPlan | null = null;
  private frameSignals: Signals | undefined;
  private patternFrame: THREE.ShaderMaterial | null = null;
  private readonly glowBright: THREE.ShaderMaterial;
  /** Glow finish: one bright-pass target and blur pyramid, shared by all layers. */
  private glow: { bright: THREE.WebGLRenderTarget; pyramid: BloomPyramid; streak: StreakBlur } | null = null;
  /** Colour and Lens finish: one target shared by all layers, built on first use. */
  private lensTarget: THREE.WebGLRenderTarget | null = null;
  private readonly lens = material(lensFragment, {
    uSource: { value: null }, uAspect: { value: 1 }, uHeight: { value: 1 }, uTile: { value: 0 }, uPhase: { value: 0 }, uSeed: { value: 0 },
    uSplitOn: { value: 0 }, uSplitAmount: { value: 0 }, uSplitShape: { value: 0 }, uSplitThreshold: { value: .15 },
    uSplitWaves: { value: 4 }, uSplitTravel: { value: 1 }, uSplitOrder: { value: 0 }, uSplitBlocks: { value: 0 }, uSplitChance: { value: .5 },
    uSplitDirection: { value: new THREE.Vector2(1, 0) }, uSplitCount: { value: 3 },
    uSplitOffsets: { value: new Array<number>(15).fill(0) },
    uSplitWeights: { value: Array.from({ length: 15 }, () => new THREE.Vector3()) },
    uGradMix: { value: 0 }, uGradMidpoint: { value: .5 }, uGradShift: { value: 0 }, uGradRepeat: { value: 1 }, uGradKeep: { value: 0 }, uGradCount: { value: 0 },
    uGradStops: { value: Array.from({ length: 8 }, () => new THREE.Color()) },
    uGradeWb: { value: new THREE.Vector3(1, 1, 1) }, uShadowColour: { value: new THREE.Color() }, uHighlightColour: { value: new THREE.Color() },
    uShadowTint: { value: 0 }, uHighlightTint: { value: 0 },
    uKeyMix: { value: 0 }, uKeyMode: { value: 0 }, uKeyLow: { value: .25 }, uKeyHigh: { value: 1 }, uKeySoft: { value: .1 },
    uKeyHue: { value: 120 }, uKeyHueRange: { value: 40 }, uKeyInvert: { value: 0 },
  });
  /** Warp finish: one target shared by all layers, built on first use. */
  private warpTarget: THREE.WebGLRenderTarget | null = null;
  /** Holds the picture between the runs of a rearranged layer. */
  private chainTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private readonly nothing = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  /** Strata's programs and targets, while a visible layer uses it. */
  private strata: StrataPass | null = null;
  /** Set by a live show only: how long the phase really takes to go round. */
  private liveLoop: number | undefined;
  /** Effects idle now, with the timer that frees what they hold (see rest). */
  private readonly resting = new Map<string, ReturnType<typeof setTimeout>>();
  /** Programs that have drawn on this context, so drawing them again builds nothing. */
  private built = new WeakSet<THREE.Material>();
  /** The look whose effects are being built ahead of need (see warmFinishes), and whether that is still going on. */
  private warmFor: Project | null = null;
  private warming = false;
  /** Effects raised before they were built: next in line. */
  private readonly wanted = new Set<Finish>();
  /** Effects over a finished picture that are set to come in: built after those, and before what is only possible. */
  private readonly soon = new Set<Finish>();
  /** The effects each layer showed in the last frame. Empty after a prepare: a new look's first frame is always whole. */
  private readonly shownFinishes = new Map<string, readonly Finish[]>();
  private readonly layerLinks = new LayerLinks(heardLayer);
  readonly carry = new Carry();
  private mosh: DatamoshPass | null = null;
  private depth: DepthPass | null = null;
  private neon: NeonPass | null = null;
  private readonly extras: Partial<Record<ExtraId, ExtraPass>> = {};
  private readonly extra = (id: ExtraId): ExtraPass => this.extras[id] ??= EXTRA_PASSES[id]();
  private readonly strataHolds = new Map<string, StrataHold>();
  private readonly warp = material(warpFragment, {
    uSource: { value: null }, uResolution: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uSeed: { value: 0 },
    uBendAmount: { value: 0 }, uBendField: { value: 0 }, uBendScale: { value: 3 }, uBendDirection: { value: new THREE.Vector2(1, 0) },
    uBendTurn: { value: 0 }, uBendDetail: { value: 3 }, uBendFalloff: { value: .5 }, uBendChroma: { value: 0 }, uBendCount: { value: 1 },
    uBendPoints: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uLiquidAmount: { value: 0 }, uLiquidStyle: { value: 0 }, uLiquidScale: { value: 2 }, uLiquidSteps: { value: 6 }, uLiquidDetail: { value: 3 },
    uLiquidTurn: { value: 0 }, uLiquidTrail: { value: 0 }, uLiquidChroma: { value: 0 }, uLiquidDrift: { value: new THREE.Vector2(1, 0) },
    uCurrent: { value: null }, uCurrentCover: { value: new THREE.Vector2(1, 1) }, uCurrentScale: { value: new THREE.Vector4() },
    uDriver: { value: null }, uLumaAmount: { value: 0 }, uLumaSource: { value: 0 }, uLumaMode: { value: 0 },
    uLumaDirection: { value: new THREE.Vector2(0, 1) }, uLumaSoft: { value: .2 }, uLumaChroma: { value: 0 },
    uPolarAmount: { value: 0 }, uPolarMode: { value: 0 }, uPolarCentre: { value: new THREE.Vector2() }, uPolarTwist: { value: 0 }, uPolarRepeats: { value: 1 }, uPolarTravel: { value: 0 },
    uMirrorAmount: { value: 0 }, uMirrorMode: { value: 0 }, uMirrorSegments: { value: 6 }, uMirrorTurn: { value: 0 },
    uLayerView: { value: new THREE.Matrix3() }, uLayerInverse: { value: new THREE.Matrix3() }, uLayerMoved: { value: 0 }, uLayerBounded: { value: 0 }, uLayerExtent: { value: new THREE.Vector2(1, 1) }, uPictureInset: { value: new THREE.Vector2(0, 0) },
  });
  /** Liquid's current and Luma Warp's softened driver, each drawn just before the warp that reads it. */
  private currentTarget: THREE.WebGLRenderTarget | null = null;
  private driverTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private readonly current = material(currentFragment, {
    uCover: { value: new THREE.Vector2(1, 1) },
    ...Object.fromEntries(['uSeed', 'uLiquidDrift', 'uLiquidScale', 'uLiquidTurn', 'uLiquidStyle', 'uLiquidDetail'].map(key => [key, this.warp.uniforms[key]])),
  });
  private readonly driver = material(driverFragment, { uSource: { value: null }, uPixel: { value: new THREE.Vector2() }, uTaps: { value: 1 }, uLumaThreshold: { value: 0 }, uLumaChannel: { value: 0 } });
  private readonly driverBlur = material(driverBlurFragment, { uSource: { value: null }, uStep: { value: new THREE.Vector2() } });
  /** Material tiles: the cell colours and the rebuilt layer, shared by all layers and built on first use. */
  private tileCells: THREE.WebGLRenderTarget | null = null;
  private tileTarget: THREE.WebGLRenderTarget | null = null;
  private readonly cellColour = material(cellColourFragment, {
    uSource: { value: null }, uSourceSize: { value: new THREE.Vector2(1, 1) }, uCellUv: { value: new THREE.Vector2(1, 1) }, uRows: { value: 1 },
    uOrigin: { value: new THREE.Vector2() }, uOddShift: { value: 0 },
  });
  /** Characters: each set's glyphs, drawn on first use and kept until the tile targets are released. */
  private readonly glyphTextures = new Map<string, { texture: THREE.DataTexture; count: number; columns: number }>();
  private readonly tile = material(tileFragment, {
    uSource: { value: null }, uCells: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uCellsSize: { value: new THREE.Vector2(1, 1) }, uCellUv: { value: new THREE.Vector2(1, 1) },
    uCellPx: { value: new THREE.Vector2(1, 1) }, uSeed: { value: 0 }, uPhase: { value: 0 },
    uLedAmount: { value: 0 }, uLedDot: { value: .75 }, uLedShape: { value: 0 }, uLedBrightness: { value: 1.5 }, uLedDead: { value: 0 },
    uLedScan: { value: 0 }, uLedFlicker: { value: 0 }, uLedCycles: { value: 10 }, uLedGapOn: { value: 1 }, uLedGap: { value: new THREE.Color() },
    uGlyphs: { value: null }, uCharGrid: { value: new THREE.Vector2(1, 1) }, uCharCellUv: { value: new THREE.Vector2(1, 1) }, uCharCellPx: { value: new THREE.Vector2(1, 1) },
    uCharOrigin: { value: 0 }, uCharAmount: { value: 0 }, uCharCount: { value: 2 }, uCharColumns: { value: 2 }, uCharGlyphPx: { value: GLYPH_PX }, uCharSpread: { value: GLYPH_SPREAD },
    uCharContrast: { value: 1 }, uCharBrightness: { value: 1 }, uCharInkOn: { value: 0 }, uCharGapOn: { value: 1 }, uCharSwaps: { value: 0 }, uCharSwapChance: { value: 0 },
    uCharPick: { value: 0 }, uCharWeight: { value: 0 }, uCharFill: { value: 0 },
    uCharInk: { value: new THREE.Color() }, uCharGap: { value: new THREE.Color() },
    uTileGrid: { value: new THREE.Vector2(1, 1) }, uTileCellUv: { value: new THREE.Vector2(1, 1) }, uTileCellPx: { value: new THREE.Vector2(1, 1) }, uTileLight: { value: new THREE.Vector2(-1, 0) },
    uTileOrigin: { value: 0 }, uTileAmount: { value: 0 }, uTileStyle: { value: 0 }, uTileGrout: { value: .12 }, uTileRelief: { value: .5 }, uTileJitter: { value: .3 }, uTileShine: { value: 0 }, uTileTaps: { value: 4 },
    uTileGapOn: { value: 1 }, uTileGap: { value: new THREE.Color() },
  });
  private readonly halos: { crt?: HaloPass; tiles?: HaloPass; cloud?: HaloPass; neon?: HaloPass } = {};
  /** This frame's loop length in seconds, so LED flicker keeps its pace on long and short loops. */
  private loopSeconds = 10;
  /** Signal path: two targets the stages ping-pong between, shared by all layers and built on first use. */
  private signalTargets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private readonly vhs = material(vhsFragment, {
    uSource: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLines: { value: 1 }, uSeed: { value: 0 }, uFrame: { value: 0 }, uAmount: { value: 0 },
    uPhase: { value: 0 }, uFrames: { value: 1 }, uTracking: { value: .4 }, uBleed: { value: .5 }, uNoise: { value: .3 }, uHead: { value: .4 }, uAge: { value: .3 }, uRoll: { value: 0 },
  });
  private readonly drop = material(dropFragment, {
    uSource: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLines: { value: 1 }, uSeed: { value: 0 }, uFrame: { value: 0 }, uAmount: { value: 0 },
    uFrames: { value: 1 }, uChance: { value: .15 }, uBands: { value: 4 }, uFill: { value: 0 }, uBurst: { value: 1 }, uVary: { value: 0 },
  });
  private readonly crt = material(crtFragment, {
    uSource: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLines: { value: 1 }, uSeed: { value: 0 }, uFrame: { value: 0 }, uAmount: { value: 0 },
    uCurve: { value: .15 }, uScanLines: { value: 480 }, uDepth: { value: .5 }, uMask: { value: 1 }, uMaskSize: { value: 5 }, uCorners: { value: .4 }, uBezel: { value: 1 }, uBright: { value: 1.3 }, uMono: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
  });
  private readonly databend = material(databendFragment, {
    uSource: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLines: { value: 1 }, uSeed: { value: 0 }, uFrame: { value: 0 }, uAmount: { value: 0 },
    uPhase: { value: 0 }, uFrames: { value: 1 }, uMode: { value: 0 }, uAxis: { value: 2 }, uDistance: { value: 120 }, uRepeats: { value: 4 }, uFeedback: { value: .55 },
    uSplit: { value: .33 }, uDepth: { value: .5 }, uCycles: { value: 1 }, uRows: { value: 1 },
  });
  /**
   * JPEG damage: two grid targets (one texel per sample of every block) and one as wide as the grid and as tall as the
   * frame. They grow to fit at once, shrink at the start of a frame when the last frame needed under half of them,
   * each pass drawing into its own corner, and go with the signal targets.
   */
  private jpegTargets: { grid: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; columns: THREE.WebGLRenderTarget } | null = null;
  /** How many times the JPEG targets were reallocated, for the checks. */
  jpegReallocations = 0;
  /** The largest size each JPEG target (grid, grid, columns) was asked for this frame. */
  private jpegNeed: [number, number][] = [[0, 0], [0, 0], [0, 0]];
  private readonly jpegRows = material(jpegFragments.rowsForward, jpegUniforms());
  private readonly jpegStepTable = new Float32Array(128).fill(1);
  private readonly jpegColumns = material(jpegFragments.columnsForward, { ...jpegUniforms(), uGrid: { value: null }, uSteps: { value: this.jpegStepTable } });
  private readonly jpegColumnsInverse = material(jpegFragments.columnsInverse, { ...jpegUniforms(), uTerms: { value: null } });
  private readonly jpegRowsInverse = material(jpegFragments.rowsInverse, {
    ...jpegUniforms(), uTerms: { value: null }, uColumns: { value: null }, uBlocks: { value: new THREE.Vector2(1, 1) }, uChroma: { value: .5 }, uGlitch: { value: 0 }, uSlot: { value: 0 }, uSlips: { value: 0 },
  });
  /**
   * Pixel sort: the sort buffer's colour and two key targets it ping-pongs between (one texel per sample, one row per
   * line), shared by all layers, plus the frame-sized output. The buffer targets grow within a frame and shrink at the
   * start of one, like the JPEG targets, and go when no visible layer sorts.
   */
  private sortTargets: { colour: THREE.WebGLRenderTarget; keys: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]; output: THREE.WebGLRenderTarget } | null = null;
  /** How many times the sort buffer targets were reallocated (all three at once counts once), for the checks. */
  sortReallocations = 0;
  /** The largest buffer this frame asked for. */
  private sortNeed: [number, number] = [0, 0];
  /** The largest buffer this frame's shapes could grow to (see sortSource). */
  private sortHold: [number, number] = [0, 0];
  /** Geometry every sort pass shares (see sort.ts). */
  private readonly sortGeometry: Uniforms = { uSize: { value: new THREE.Vector2(1, 1) }, uDir: { value: new THREE.Vector2(1, 0) }, uSpan: { value: new THREE.Vector2(1, 1) }, uStep: { value: new THREE.Vector2(1, 1) }, uSamples: { value: 1 }, uRange: { value: null },
    uCentre: { value: new THREE.Vector2() }, uTurn: { value: 0 }, uBy: { value: 0 }, uLow: { value: 0 }, uHigh: { value: 1 }, uInvert: { value: 0 }, uUneven: { value: 0 } };
  /** Map, Runs and Back come one program per shape (Across, Rays, Rings), each set sharing its uniforms. */
  private readonly sortMap = sortShapes(sortMapFragment, { ...this.sortGeometry, uSource: { value: null } });
  private readonly sortRun = sortShapes(sortRunFragment, {
    ...this.sortGeometry, uColour: { value: null }, uKeys: { value: null }, uMode: { value: 0 }, uMaxRun: { value: 1 },
    uReverse: { value: 0 }, uChance: { value: 1 }, uSeed: { value: 0 }, uRunPixels: { value: 1 },
  });
  /** The sort network, one program per number of steps a pass runs (1 to 3). */
  private readonly sortSteps = [1, 2, 3].map(steps => material(sortStepFragment(steps), { ...this.sortGeometry, uKeys: { value: null }, uMasks: { value: [0, 0, 0] } }));
  /** Each line's first and last sample that matter, one texel per line; grows only, and goes with the targets. */
  private sortRanges: THREE.DataTexture | null = null;
  private readonly sortBack = sortShapes(sortBackFragment, { ...this.sortGeometry, uSource: { value: null }, uColour: { value: null }, uKeys: { value: null }, uAmount: { value: 0 } });
  /** This frame's loop length in frames, so per-frame randomness repeats on seeks and across the loop seam. */
  private loopFrames = 300;
  private readonly feedbackStates = new Map<string, FeedbackState>();
  /** Exports need the full steady state; the preview may approximate after a seek. */
  private exactFeedback = false;
  private readonly sculptureScene = new THREE.Scene();
  private readonly sculptureCamera = new THREE.PerspectiveCamera(40, 1, .1, 50);
  private readonly sculptureGeometry = new THREE.SphereGeometry(1, 320, 192);
  private readonly sculptureTorusGeometry = createSculptureTorusGeometry();
  private foilGeometry: THREE.BoxGeometry | null = null;
  private readonly foilBackground = material(foilBackgroundFragment, {
    uStart: { value: new THREE.Color() }, uEnd: { value: new THREE.Color() },
    uRose: { value: new THREE.Color() }, uAqua: { value: new THREE.Color() },
    uDirection: { value: new THREE.Vector2() }, uOpacity: { value: 0 },
    uBody: { value: 0 }, uPhase: { value: 0 }, uColourTravel: { value: 0 },
  });
  private readonly sculptureBackdrop = material(sculptureBackdropFragment, {
    uPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, uAspect: { value: 1 }, uPhase: { value: 0 }, uAmount: { value: 0 },
  });
  private readonly copyMatrix = new THREE.Matrix4();
  private readonly copyScale = new THREE.Vector3();
  private readonly copyRoll = new THREE.Quaternion();
  private readonly copyAxis = new THREE.Vector3(0, 0, 1);
  private readonly sculptureMaterial: THREE.MeshPhysicalMaterial;
  private readonly sculptureDepthMaterial: THREE.MeshDepthMaterial;
  private readonly sculpture: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly keyLight = new THREE.DirectionalLight(0xffe8d4, 2.8);
  private readonly rimLight = new THREE.DirectionalLight(0xb5caff, 2.4);
  private readonly fillLight = new THREE.DirectionalLight(0xc9d3ed, 1.35);
  private environment: THREE.WebGLRenderTarget | null = null;
  private readonly gate = new ProgramGate();
  private readonly turn: DrawTurn;
  /** The prepare whose look must draw a whole frame before the gate closes, and the last prepare to finish. */
  private holdFor: number | null = null;
  private preparedRevision = 0;
  private readonly filmThickness: THREE.DataTexture;
  private readonly sculptureUniforms: Uniforms = {
    ...viewUniforms(),
    studioPhase: { value: 0 }, studioClock: { value: 0 }, studioPalette: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, studioFold: { value: .6 }, studioRidges: { value: .5 },
    studioBreath: { value: .25 }, studioSeed: { value: 1 },
    studioOpening: { value: .55 }, studioTwist: { value: .3 },
    studioFoilBase: { value: new THREE.Color() }, studioFoilMain: { value: new THREE.Color() }, studioFoilSecondary: { value: new THREE.Color() },
    studioFoilHighlight: { value: new THREE.Color() }, studioFoilWarm: { value: new THREE.Color() }, studioFoilLightPower: { value: 1 },
    studioFoilLightAngle: { value: 0 }, studioFoilFilm: { value: 0 },
    ...Object.fromEntries(Object.entries(SCULPTURE_SHAPE_DEFAULTS).map(([key,value])=>[`studio${key[0].toUpperCase()}${key.slice(1)}`,{value}])) ,
  };
  private readonly assets = new Map<string, Asset>();
  private readonly fallback: THREE.DataTexture;
  /** Print screen's blue-noise threshold tile: one red byte per cell, read exactly. */
  private readonly printNoise: THREE.DataTexture;
  private width = 1;
  private height = 1;
  private disposed = false;
  private passTimer: GpuTimer | null = null;
  private exporting = false;
  private prepareRevision = 0;

  /** Anything whose contents were built up over frames lived on the lost context, so it is rebuilt. */
  private readonly onContextRestored = () => {
    this.stepFrom = null; this.stepAge = Infinity;
    for (const state of this.feedbackStates.values()) this.disposeFeedback(state);
    this.feedbackStates.clear();
    for (const timer of this.resting.values()) clearTimeout(timer);
    this.resting.clear();
    this.releaseOilTargets();
    this.instruments.resetGpuHistory();
    this.scope?.resetGpuHistory();
    this.smokeClouds?.resetGpuHistory();
    this.morphogen?.resetGpuHistory();
    // The studio light was drawn on the lost context: it is made again the next time a sculpture needs it.
    this.environment?.dispose(); this.environment = null; this.sculptureScene.environment = null;
    // Every program links again on the new context, so none counts as linked, and a wait on the old one is over.
    this.gate.forget();
    this.built = new WeakSet(); this.warmFor = null; this.wanted.clear(); this.soon.clear(); this.shownFinishes.clear();
    this.treatState = 'cold'; this.treating = false;
  };

  /** The picture `treat` works on, in place of the layer's own source, and how far its first programs are. */
  private outside: THREE.Texture | null = null;
  private readonly outsideCopy = material(`precision highp float;varying vec2 vUv;uniform sampler2D uImage;void main(){gl_FragColor=vec4(max(texture2D(uImage,vUv).rgb,0.),1.);}`, { uImage: { value: null } });
  private treatState: 'cold' | 'building' | 'ready' = 'cold';
  private treating = false;

  /** `shared`: another renderer's graphics context to work in, for `treat` (Camera) or `picture` (the mixer). Its settings and its life stay its owner's. */
  constructor(private readonly canvas: HTMLCanvasElement, private readonly shared?: THREE.WebGLRenderer) {
    this.renderer = shared ?? new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    this.maxTargetSize=Math.min(this.renderer.capabilities.maxTextureSize,
      this.renderer.getContext().getParameter(this.renderer.getContext().MAX_RENDERBUFFER_SIZE) as number);
    if (!shared) {
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.info.autoReset = false;
      this.renderer.setClearColor(0, 0);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    if (!this.renderer.extensions.has('EXT_color_buffer_float')) {
      if (!shared) this.renderer.dispose();
      throw new Error('This GPU does not support the half-float render buffers required for high-quality output.');
    }
    this.samples = Math.min(4, this.renderer.capabilities.maxSamples);
    this.fallback = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.fallback.needsUpdate = this.nothing.needsUpdate = true;
    this.printNoise = new THREE.DataTexture(blueNoise(), BLUE_NOISE_SIZE, BLUE_NOISE_SIZE, THREE.RedFormat, THREE.UnsignedByteType);
    this.printNoise.magFilter = this.printNoise.minFilter = THREE.NearestFilter;
    this.printNoise.wrapS = this.printNoise.wrapT = THREE.RepeatWrapping;
    this.printNoise.unpackAlignment = 1; this.printNoise.generateMipmaps = false; this.printNoise.needsUpdate = true;

    this.surface = material(surfaceFragment, surfaceUniforms());
    this.fractal = material(fractalFragment, {
      ...viewUniforms(),
      uPalette: { value: DEFAULT_PALETTE.map((hex) => new THREE.Color(hex)) },
      uResolution: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 },
      uPhase: { value: 0 }, uSeed: { value: 0 }, uStyle: { value: 0 },
      ...Object.fromEntries(Object.entries(FRACTAL_DEFAULTS).map(([key, value]) => [`u${key[0].toUpperCase()}${key.slice(1)}`, { value }])),
    });
    this.liquid = material(liquidFragment, {
      ...viewUniforms(),
      uPalette: { value: DEFAULT_PALETTE.map((hex) => new THREE.Color(hex)) },
      uDroplets: { value: this.fallback }, uAspect: { value: 1 }, uPhase: { value: 0 }, uSeed: { value: 0 },
      ...Object.fromEntries(Object.entries(LIQUID_DEFAULTS).map(([key, value]) => [`u${key[0].toUpperCase()}${key.slice(1)}`, { value }])),
    });
    const oilUniforms: Uniforms = {
      ...viewUniforms(),
      ...Object.fromEntries(Object.entries(OIL_DEFAULTS).map(([key, value]) => [`u${key[0].toUpperCase()}${key.slice(1)}`, { value }])),
      uPalette: { value: DEFAULT_PALETTE.map(hex => new THREE.Color(hex)) },
      uResolution: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 }, uSeed: { value: 0 },
      uSlide: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() },
      uDirection: { value: new THREE.Vector2(1, 0) }, uSlideAngle: { value: 0 },
      uLensAngle: { value: 0 }, uLensShapePhase: { value: 0 }, uPresence: { value: 1 }, uStrain: { value: 0 }, uLoop: { value: 0 },
      uWake: { value: Array.from({ length: OIL_WAKE_SAMPLES }, () => new THREE.Vector4()) },
      uFields: { value: this.fallback }, uUnderlay: { value: this.fallback },
      uPattern: { value: this.fallback }, uPatternOffset: { value: new THREE.Vector2() },
    };
    this.oilFields = material(oilFieldsFragment, oilUniforms);
    this.oilPaint = material(oilPaintFragment, oilUniforms);
    this.oilLens = material(oilLensFragment, oilUniforms);
    this.oilPattern = new OilPatternBaker(this.renderer, () => this.gate.on);
    this.super8 = material(super8Fragment, {
      ...viewUniforms(),
      uPalette: { value: DEFAULT_PALETTE.map(hex => new THREE.Color(hex)) },
      uResolution: { value: new THREE.Vector2(1, 1) }, uAspect: { value: 1 },
      uSeed: { value: 0 }, uMode: { value: 0 }, uSubstrate: { value: 1 },
      uShape: { value: Array.from({ length: SUPER8_HISTORY * 2 }, () => new THREE.Vector4()) },
      uPaint: { value: Array.from({ length: SUPER8_HISTORY * 2 }, () => new THREE.Vector4()) },
      uMotion: { value: Array.from({ length: SUPER8_HISTORY * 2 }, () => new THREE.Vector4()) },
      uEmulsion: { value: Array.from({ length: SUPER8_HISTORY * 2 }, () => new THREE.Vector2()) },
      uTransport: { value: new THREE.Vector2() }, uDust: { value: 0 }, uLamp: { value: 0 }, uFull: { value: 0 }, uRoll: { value: new THREE.Vector4(0, 28, 1, 0) },
      uFilm: { value: new THREE.Vector4() }, uFeedback: { value: new THREE.Vector4() },
    });
    this.super8Projector = material(super8ProjectorFragment, {
      ...viewUniforms(), uPaintViewInverse: {value:new THREE.Matrix3()},
      uImage: { value: this.fallback }, uResolution: { value: new THREE.Vector2(1, 1) },
      uAspect: { value: 1 }, uSeed: { value: 0 }, uSubstrate: { value: 1 },
      uGate: { value: new THREE.Vector4() }, uOptics: { value: new THREE.Vector4() },
      uWear: { value: new THREE.Vector4() }, uTransport: { value: new THREE.Vector4() },
    });
    this.image = material(imageFragment, { ...viewUniforms(), uImage: { value: this.fallback }, uFit: { value: new THREE.Vector2(1, 1) }, uMirror: { value: 0 }, uRepeat: { value: 1 }, uExactEdge: { value: 0 } });
    this.composite = material(compositeFragment, {
      uBelow: { value: this.accumA.texture }, uSource: { value: this.source.texture }, uMask: { value: this.fallback },
      uTranslation: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2(1, 1) },
      uScale: { value: 1 }, uRotation: { value: 0 }, uOpacity: { value: 1 }, uBlend: { value: 0 }, uTopMean: { value: new THREE.Vector3(.5, .5, .5) },
      uAspect: { value: 1 }, uMaskKind: { value: 0 }, uMaskSize: { value: 1 }, uMaskSoftness: { value: .1 },
      uPatternScale: { value: new THREE.Vector2(1, 1) }, uPatternTranslation: { value: new THREE.Vector2() },
      uPatternRotation: { value: 0 }, uPatternRepeat: { value: 0 },
      uSourceInView: {value:0},uSourceViewInverse:{value:new THREE.Matrix3()},
      uPatternRing: { value: new THREE.Vector4() }, uPatternBackground: { value: new THREE.Color() },
      uMaskInvert: { value: 0 }, uGlow: { value: 0 },
      ...Object.fromEntries(BLOOM_HEIGHTS.map((_, i) => [`uGlowLevel${i}`, { value: this.fallback }])),
      uGlowChannels: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) }, uGlowStreakMap: { value: this.fallback }, uGlowColour: { value: new THREE.Color() }, uGlowOn: { value: 0 },
      uPrintOn: { value: 0 }, uPrintCells: { value: 135 }, uPrintOffset: { value: 0 }, uPrintAngles: { value: [0, 0, 0, 0] },
      uPrintNoise: { value: this.printNoise }, uPrintShift: { value: new THREE.Vector2() },
      uPrintRetroColours: { value: Array.from({ length: 8 }, () => new THREE.Color()) }, uPrintRetroCount: { value: 2 },
      ...Object.fromEntries(FINISH_PARAMETERS.map(d=>['u'+d.key[0].toUpperCase()+d.key.slice(1),{value:d.default}])),
      uSaturation: {value:1}, uHue: {value:0}, uExposure:{value:1},
      uColorMode:{value:0},uColorSteps:{value:6},uColorMix:{value:1},uColorOffset:{value:0},
      uGradePalette:{value:DEFAULT_PALETTE.map(hex=>new THREE.Color(hex))},
      uLoopPhase:{value:0},
    });
    this.glowBright = material(glowBrightFragment, { uSource: { value: this.fallback }, uThreshold: { value: .5 } });
    this.finish = material(finishFragment, {
      uImage: { value: this.accumA.texture }, uBackground: { value: new THREE.Color(0) },
      uOpaque: { value: 0 }, uExactHighlights: { value: 0 }, toneMappingExposure: { value: 1 },
    });
    this.stepFade = material(stepFadeFragment, { uFrom: { value: null }, uTo: { value: this.linearOutput.texture }, uMix: { value: 1 } });
    this.display = material(displayFragment, { uImage: { value: this.linearOutput.texture } });
    this.downsample = material(downsampleFragment, { uImage: { value: this.linearOutput.texture }, uSourceSize: { value: new THREE.Vector2(1, 1) }, uFactor: { value: 1 }, uWrap: { value: 0 } });
    this.slit = material(slitFragment, {
      uAccum: { value: null }, uSource: { value: null }, uIndex: { value: 0 }, uCount: { value: 2 }, uSmooth: { value: 0 },
      uShape: { value: 0 }, uBlocks: { value: 8 }, uScroll: { value: 0 }, uAspect: { value: 1 }, uReverse: { value: 0 }, uSeed: { value: 0 },
      uDriver: { value: this.fallback }, uBound: { value: this.fallback }, uLag: { value: this.fallback }, uTwist: { value: 0 }, uZoom: { value: 0 }, uChroma: { value: 0 },
    });
    this.slitBound = material(slitFragment, this.slit.uniforms);
    this.slitBound.defines = { SLIT_BOUND: '' };
    this.slitBound.blending = THREE.CustomBlending;
    this.slitBound.blendEquation = THREE.MaxEquation;
    this.slitBound.blendSrc = THREE.OneFactor; this.slitBound.blendDst = THREE.OneFactor;
    this.slitLag = material(slitFragment, this.slit.uniforms);
    this.slitLag.defines = { SLIT_LAG: '' };
    this.slitLag.blending = THREE.CustomBlending;
    this.slitLag.blendEquation = THREE.AddEquation;
    this.slitLag.blendSrc = THREE.OneFactor; this.slitLag.blendDst = THREE.OneFactor;
    this.timeGather = material(timeGatherFragment, {
      uAccum: { value: this.fallback }, uSource: { value: this.fallback }, uBoundMap: { value: this.fallback }, uLightMap: { value: this.fallback },
      uMode: { value: 1 }, uFirst: { value: 0 }, uLast: { value: 0 }, uBounded: { value: 0 }, uAlphaWeight: { value: 1 },
      uKeep: { value: new THREE.Vector3(1, 1, 1) }, uWeights: { value: new THREE.Vector3(1, 1, 1) },
    });
    this.timeBound = material(timeGatherFragment, this.timeGather.uniforms);
    this.timeBound.defines = { GATHER_BOUND: '' };
    this.timeLight = material(timeGatherFragment, this.timeGather.uniforms);
    this.timeLight.defines = { GATHER_LIGHT: '' };
    for (const mat of [this.timeBound, this.timeLight]) {
      mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.MaxEquation;
      mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneFactor;
    }
    this.timeMedian = material(timeMedianFragment, {
      uLayers: { value: null }, uFill: { value: new THREE.Vector2(1, 1) }, uCount: { value: 3 }, uBounded: { value: 0 }, uChannels: { value: new THREE.Vector3(3, 3, 3) },
    });
    this.feedback = material(feedbackFragment, {
      uSource: { value: null }, uPrevious: { value: null }, uAspect: { value: 1 }, uZoom: { value: 1 }, uRotate: { value: 0 },
      uFade: { value: 0 }, uHue: { value: 0 }, uWarp: { value: 0 }, uMode: { value: 0 }, uHole: { value: 0 }, uWindow: { value: 0 }, uCut: { value: 1 }, uDrift: { value: new THREE.Vector2() },
      uCentre: { value: new THREE.Vector2() }, uTilt: { value: new THREE.Vector2() }, uLens: { value: 0 }, uRound: { value: 0 }, uSquare: { value: 0 },
      uStreak: { value: 0 }, uStreakAxis: { value: 0 }, uBlock: { value: 0 }, uSlip: { value: 0 }, uCrush: { value: 0 }, uFrame: { value: 0 }, uEdge: { value: 0 }, uKeep: { value: 0 }, uEvents: { value: 0 }, uColourDrift: { value: 0 }, uPunch: { value: 0 }, uPixel: { value: 0 }, uTexels: { value: new THREE.Vector2(1, 1) },
    });
    this.quad = new THREE.Mesh(this.quadGeometry, this.surface);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.sculptureMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xf2e8ee, metalness: .49, roughness: .3, clearcoat: .82, clearcoatRoughness: .16,
      iridescence: .85, sheen: .23, sheenRoughness: .45, envMapIntensity: .72,
      premultipliedAlpha: true,
    });
    const film = new Uint8Array(128 * 128 * 4);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const value = Math.round(255 * (.24 + .43*y/127 + .13*Math.sin(x/127*TAU+.6*Math.sin(y/127*4.))));
      film.set([value, value, value, 255], (y * 128 + x) * 4);
    }
    this.filmThickness = new THREE.DataTexture(film, 128, 128);
    this.filmThickness.minFilter = this.filmThickness.magFilter = THREE.LinearFilter;
    this.filmThickness.needsUpdate = true;
    this.sculptureMaterial.iridescenceThicknessMap = this.filmThickness;
    this.sculptureMaterial.iridescenceThicknessMinimum = 110;
    this.sculptureMaterial.iridescenceThicknessMaximum = 1050;
    this.sculptureMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.sculptureUniforms);
      shader.vertexShader = 'uniform mat3 uViewInverse;\nvarying vec3 studioSource, studioSurf;\n' + sculptureDeformation + '\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = studioNormal(position, normal);');
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        'vec3 transformed = studioDeform(position);\nstudioSource = studioSourceCoordinates(position);\nstudioSurf = vec3(position.xy, float(gl_InstanceID));');
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvec2 viewOffset=uViewInverse[0].xy+uViewInverse[1].xy+2.*uViewInverse[2].xy-vec2(1.);\ngl_Position.xy=mat2(uViewInverse)*gl_Position.xy+viewOffset*gl_Position.w;');
      shader.fragmentShader = sculptureDetail + '\n' + sculptureLight + '\n' + foilReflection + '\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float foilFootprint=0.;
        if(studioForm>3.5 && studioFoilBody>.5) {
          normal=studioInflatedFoilNormal(-vViewPosition,normal,foilFootprint);
        } else {
          normal=studioDetailNormal(-vViewPosition,normal);
        }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        if(studioForm>3.5) {
          if(studioFoilGrey>.5) outgoingLight=vec3(dot(outgoingLight,vec3(.2126,.7152,.0722)));
          else outgoingLight=outgoingLight*(studioFoilBody>.5 ? .49 : 1.)+
            studioFoilLight(normal,normalize(vViewPosition),roughnessFactor,foilFootprint);
        } else outgoingLight=studioSculptureLight(outgoingLight,normal,normalize(vViewPosition),roughnessFactor);
        #include <opaque_fragment>`);
    };
    this.sculptureMaterial.customProgramCacheKey = () => 'form-field-sculpture-v12';
    this.sculptureDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.sculptureDepthMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.sculptureUniforms);
      shader.vertexShader = sculptureDeformation + '\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = studioDeform(position);');
    };
    this.sculptureDepthMaterial.customProgramCacheKey = () => 'form-field-sculpture-depth-v12';
    this.sculpture = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>(this.sculptureGeometry, this.sculptureMaterial, 7);
    // Shader deformation moves vertices outside the original sphere bounds.
    this.sculpture.frustumCulled = false;
    this.sculpture.castShadow = true;
    this.sculpture.receiveShadow = true;
    this.sculpture.customDepthMaterial = this.sculptureDepthMaterial;
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.keyLight.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: .5, far: 12 });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -.00008;
    this.keyLight.shadow.normalBias = .007;
    this.sculptureScene.add(this.sculpture);
    this.sculptureScene.add(new THREE.HemisphereLight(0xe5e8ff, 0x32283c, .12));
    this.keyLight.position.set(4, 3, 4);
    this.rimLight.position.set(-3, 2, -3);
    this.fillLight.position.set(0, -1, 5);
    this.sculptureScene.add(this.keyLight, this.rimLight, this.fillLight);
    this.renderer.info.reset();
    this.turn = drawTurn(this.renderer);
    if (!shared) this.turn.gate = this.gate;
  }

  /** The studio light the sculpture reflects, made the first time a sculpture is drawn: most looks never need it. Made in one go, which stops the picture, so the mixer asks for it before it shows anything. */
  ensureEnvironment(): void {
    if (this.environment) return;
    const room = new THREE.Scene();
    room.background = new THREE.Color('#545361');
    const cards: [number[], number[], string, number][] = [
      [[-4, 2, 3], [1.5, 5, .15], '#fff0df', 6],
      [[4, .5, -2], [1.1, 4, .15], '#c4dcff', 7],
      [[0, 5, 0], [3, .12, 2.5], '#f5edff', 3],
      [[1, -3, 2], [2.5, .15, 1.4], '#eac8d9', 1.8],
    ];
    for (const [position, size, color, intensity] of cards) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(...size as [number, number, number]),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
      card.position.fromArray(position); card.lookAt(0, 0, 0); room.add(card);
    }
    // Its own short passes are not gated: stopping half way would leave the generator's state behind.
    const gated = this.gate.on;
    this.gate.on = false;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(room, .025);
    this.sculptureScene.environment = this.environment.texture;
    room.traverse(object => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); object.material.dispose(); } });
    pmrem.dispose();
    this.gate.on = gated;
  }

  /** From now until a whole frame has been drawn, a shader still linking postpones the draw instead of blocking the page. */
  holdFirstDraw(): void { this.gate.open(); this.holdFor = this.prepareRevision + 1; }
  /** A postponed draw is waiting on the driver, or on another look's link: trying again now would do nothing. */
  get linking(): boolean { return this.gate.blocked; }
  /** Still holding for a new look's first whole frame. */
  get holding(): boolean { return this.gate.on; }
  /** Puts back what an abandoned frame may have left set, so the next attempt starts clean. */
  private abandon(state: { autoClear: boolean; clear: THREE.Color; alpha: number }): void {
    this.renderer.autoClear = state.autoClear;
    this.renderer.setClearColor(state.clear, state.alpha);
    this.renderer.setRenderTarget(null);
  }
  private drawState() { return { autoClear: this.renderer.autoClear, clear: this.renderer.getClearColor(new THREE.Color()), alpha: this.renderer.getClearAlpha() }; }

  /** For a page that draws on every refresh. */
  frameGate(): FrameGate { return new FrameGate(this.renderer.getContext() as WebGL2RenderingContext); }
  isContextLost(): boolean { return this.renderer.getContext().isContextLost(); }

  private assertUsable(): void {
    if (this.disposed) throw new Error('This renderer has been disposed.');
    if (this.isContextLost()) throw new Error('The GPU context was lost. Reload the renderer to resume the saved project.');
  }

  // Looked up every frame. Building the key by joining strings would copy and
  // hash a multi-megabyte data URL each time, so keys are remembered per URL.
  private readonly assetKeys = new Map<string, string[]>();
  private assetKey(url: string, mask: boolean, repeat = false): string {
    const slot = mask ? 0 : repeat ? 1 : 2;
    let keys = this.assetKeys.get(url);
    if (!keys) { if (this.assetKeys.size > 16) this.assetKeys.clear(); keys = []; this.assetKeys.set(url, keys); }
    return keys[slot] ??= `${mask ? 'mask' : repeat ? 'repeat' : 'color'}:${url}`;
  }

  private loadAsset(url: string, mask: boolean, repeat = false): Asset {
    const key = this.assetKey(url, mask, repeat);
    const cached = this.assets.get(key);
    if (cached) return cached;
    const texture = new THREE.Texture();
    texture.colorSpace = mask ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    if(repeat) texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const promise = new Promise<THREE.Texture>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        if (this.disposed) { texture.dispose(); reject(new Error('Renderer closed while loading an image.')); return; }
        if (image.naturalWidth > this.renderer.capabilities.maxTextureSize || image.naturalHeight > this.renderer.capabilities.maxTextureSize) {
          reject(new Error('The imported image exceeds this GPU’s maximum texture size.')); return;
        }
        texture.image = image; texture.needsUpdate = true;
        resolve(texture);
      };
      image.onerror = () => reject(new Error('An imported image could not be decoded. Reimport the original PNG or JPEG.'));
      image.src = url;
    });
    const asset = { texture, promise };
    this.assets.set(key, asset);
    // Attach a rejection observer immediately; prepare() still propagates the error.
    void promise.catch(() => { if (this.assets.get(key) === asset) this.assets.delete(key); texture.dispose(); });
    return asset;
  }

  async prepare(project: Project): Promise<void> {
    this.assertUsable();
    const revision = ++this.prepareRevision;
    try { await this.prepareRevisionOf(project, revision); }
    finally { if (revision === this.prepareRevision) { this.preparedRevision = revision; this.shownFinishes.clear(); } }
  }

  private async prepareRevisionOf(project: Project, revision: number): Promise<void> {
    const required = new Set<string>();
    const pending: Promise<THREE.Texture>[] = [];
    for (const layer of project.layers) {
      if (layer.kind === 'image' && layer.image) {
        const repeat=layer.params.repeat>1;
        required.add(this.assetKey(layer.image.dataUrl, false, repeat));
        pending.push(this.loadAsset(layer.image.dataUrl, false, repeat).promise);
      }
      if (layer.kind === 'meridian' && layer.meridian?.mark) {
        required.add(this.assetKey(layer.meridian.mark.dataUrl, false));
        pending.push(this.loadAsset(layer.meridian.mark.dataUrl, false).promise);
      }
      if (layer.kind === 'kaleidoscope' && layer.image) {
        required.add(this.assetKey(layer.image.dataUrl, false));
        // A picture that cannot be decoded leaves the layer on its motif.
        pending.push(this.loadAsset(layer.image.dataUrl, false).promise.catch(() => this.fallback));
      }
      if (layer.mask.kind === 'image' && layer.mask.dataUrl) {
        required.add(this.assetKey(layer.mask.dataUrl, true));
        pending.push(this.loadAsset(layer.mask.dataUrl, true).promise);
      }
    }
    await Promise.all(pending);
    this.assertUsable();
    if (revision === this.prepareRevision) await this.compileKaleidoscope(project);
    if (revision === this.prepareRevision) await this.compileSort(project);
    if (revision === this.prepareRevision) await this.compileStrata(project);
    if (revision === this.prepareRevision && project.layers.some(layer => layer.visible && moshActive(layer))) await this.compileAhead([this.feedback, this.copy, ...(this.mosh ??= new DatamoshPass()).programs]);
    const shown = (active: (layer: Layer) => boolean) => project.layers.some(layer => layer.visible && active(layer)), depth = () => this.depth ??= new DepthPass();
    if (revision === this.prepareRevision && shown(depthActive)) await this.compileAhead([
      ...(shown(popActive) ? depth().popPrograms : []), ...(shown(rasterActive) ? depth().rasterPrograms : []), ...(shown(raysActive) ? depth().rayPrograms : []),
      ...(shown(pointsActive) ? [...depth().pointsPrograms, ...(this.halos.cloud ??= new HaloPass()).programs] : []), ...(shown(neonActive) ? [...(this.neon ??= new NeonPass()).programs, ...(this.halos.neon ??= new HaloPass()).programs] : [])]);
    if (revision === this.prepareRevision && shown(extrasActive)) await this.compileAhead(EXTRAS.filter(e => shown(layer => extraActive(layer, e.id))).flatMap(e => this.extra(e.id).programs));
    this.assertUsable();
    for (const layer of project.layers) if (layer.visible && layer.kind === 'oil' && number(layer, 'layout', 0) < 2.5 && revision === this.prepareRevision) {
      await this.oilPattern.warm(oilPatternSeed(layer), () => new Promise(resolve => setTimeout(resolve, 4)),
        () => { this.assertUsable(); return revision === this.prepareRevision; });
    }
    const morphogens = project.layers.filter(layer => layer.visible && layer.kind === 'morphogen');
    if (morphogens.length && revision === this.prepareRevision) {
      this.morphogen ??= new MorphogenRenderer();
      await this.morphogen.warm(this.renderer, morphogens, this.width, this.height, () => new Promise(resolve => setTimeout(resolve, 8)),
        () => { this.assertUsable(); return revision === this.prepareRevision; });
    }
    if (revision === this.prepareRevision) {
      const done = await retryWhenLinked(() => {
        const state = this.drawState();
        this.turn.gate = this.gate;
        try {
          this.instruments.prepare(project,(m,t)=>this.draw(m,t),layer=>layer.mask.dataUrl?this.assets.get(this.assetKey(layer.mask.dataUrl,true))?.texture.image as CanvasImageSource|undefined:undefined);
        } catch (error) {
          if (error instanceof ProgramsCompiling) this.abandon(state);
          throw error;
        } finally { if (this.shared) this.turn.gate = null; }
      }, this.gate, () => new Promise(resolve => setTimeout(resolve, 8)), () => { this.assertUsable(); return revision === this.prepareRevision; });
      if (!done) return;
      for (const [key, asset] of this.assets) if (!required.has(key)) { asset.texture.dispose(); this.assets.delete(key); }
      if (!project.layers.some(layer => layer.kind === 'oil' && layer.visible)) this.releaseOilTargets();
      this.scope?.keepEmberLayers(new Set(project.layers.filter(layer => layer.kind === 'scope' && layer.visible && layer.params.scopeMode === 1).map(layer => layer.id)));
      this.smokeClouds?.keep(new Set(project.layers.filter(layer => layer.kind === 'smokecloud' && layer.visible).map(layer => layer.id)));
      const orbitalIds = new Set(project.layers.filter(layer => layer.visible && layer.kind === 'orbital').map(layer => layer.id));
      if (orbitalIds.size) this.orbital?.keep(orbitalIds);
      else if (this.orbital) { this.orbital.dispose(); this.orbital = null; }
      if (morphogens.length) this.morphogen?.keep(new Set(morphogens.map(morphogenKey)));
      else if (this.morphogen) { this.morphogen.dispose(); this.morphogen = null; }
      if (!project.layers.some(layer => layer.kind === 'graphic' && layer.visible)) {
        this.graphicSource?.dispose(); this.graphicSource = null;
      }
      if (!project.layers.some(layer => layer.kind === 'super8' && layer.visible)) {
        this.super8Source?.dispose(); this.super8Source = null;
      }
    }
  }

  /**
   * Compiles the Kaleidoscope before its first draw, so a Map slot does not stall the shared wall loop.
   * Only for projects that show one. The wait is capped: a slow driver falls back to compiling at first draw.
   */
  private async compileKaleidoscope(project: Project): Promise<void> {
    const layer = project.layers.find(item => item.visible && item.kind === 'kaleidoscope');
    if (!layer) return;
    this.kaleidoscope ??= new KaleidoscopeRenderer();
    const material = this.kaleidoscope.materialFor(layer);
    const shown = this.quad.material, bound = this.renderer.getRenderTarget();
    // The program depends on the output, so compile for the render target the layer draws into.
    this.quad.material = material;
    this.renderer.setRenderTarget(this.flat);
    let ready: Promise<unknown>;
    try { ready = this.renderer.compileAsync(this.quadScene, this.quadCamera); }
    finally { this.quad.material = shown; this.renderer.setRenderTarget(bound); }
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([ready, new Promise(resolve => { timer = setTimeout(resolve, COMPILE_WAIT_MS); })]);
    clearTimeout(timer);
  }

  /**
   * Compiles every pixel sort program, all three shapes, before the first sorted frame, so a shape change mid-set does
   * not stall. Only for projects that sort; the wait is capped like the Kaleidoscope's.
   */
  private async compileSort(project: Project): Promise<void> {
    if (!project.layers.some(layer => layer.visible && sortActive(layer))) return;
    await this.compileAhead([...this.sortMap, ...this.sortRun, ...this.sortSteps, ...this.sortBack]);
  }

  private async compileStrata(project: Project): Promise<void> {
    if (!project.layers.some(layer => layer.visible && strataActive(layer))) return;
    await this.compileAhead((this.strata ??= new StrataPass()).programs);
  }

  /** Links programs before they are first drawn. The wait is capped. */
  private async compileAhead(programs: THREE.ShaderMaterial[]): Promise<void> {
    const shown = this.quad.material, bound = this.renderer.getRenderTarget(), ready: Promise<unknown>[] = [];
    this.renderer.setRenderTarget(this.flat);
    try {
      for (const program of programs) {
        this.quad.material = program;
        ready.push(this.renderer.compileAsync(this.quadScene, this.quadCamera));
      }
    } finally { this.quad.material = shown; this.renderer.setRenderTarget(bound); }
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([Promise.all(ready), new Promise(resolve => { timer = setTimeout(resolve, COMPILE_WAIT_MS); })]);
    clearTimeout(timer);
  }

  private readonly finishes: readonly Finish[] = [
    { keys: COMPOSITE_KEYS, takes: layer => layer.kind === 'smokecloud' && layer.opacity === 1, passes: () => colour(this.composite) },
    { keys: ['glowMix'], takes: supportsGlow, passes: () => colour(this.glowBright, this.glowPasses().pyramid.blur) },
    { keys: ['glowStreak'], takes: supportsGlow, passes: () => colour(...this.glowPasses().streak.programs) },
    { keys: ['echo'], takes: supportsFeedback, passes: () => colour(this.feedback) },
    { keys: ['splitAmount', 'splitOrder', 'gradMix', 'gradeTemperature', 'gradeTint', 'gradeShadowTint', 'gradeHighlightTint', 'keyMix'], takes: () => true, passes: () => colour(this.lens) },
    { keys: ['ledAmount', 'charAmount', 'tileAmount'], takes: () => true, passes: () => colour(this.cellColour, this.tile, ...(this.halos.tiles ??= new HaloPass()).programs) },
    { keys: ['crtAmount'], takes: () => true, passes: () => colour(this.crt, ...(this.halos.crt ??= new HaloPass()).programs) },
    { keys: ['vhsAmount'], takes: () => true, passes: () => colour(this.vhs) },
    { keys: ['dropAmount'], takes: () => true, passes: () => colour(this.drop) },
    { keys: ['databendAmount'], takes: () => true, passes: () => colour(this.databend) },
    { keys: ['jpegAmount'], takes: () => true, passes: () => [...[this.jpegRows, this.jpegColumns, this.jpegColumnsInverse].map(program => ({ program, into: 'pair' as const })), ...colour(this.jpegRowsInverse)] },
    { keys: ['strataAmount'], takes: () => true, passes: () => {
      const [lay, sum, ink] = (this.strata ??= new StrataPass()).programs;
      return [{ program: lay, into: 'floats' }, { program: sum, into: 'floats' }, ...colour(ink)];
    } },
    { keys: ['moshAmount'], takes: supportsMosh, passes: () => colour(this.feedback, this.copy, ...(this.mosh ??= new DatamoshPass()).programs) },
    { keys: ['popAmount'], takes: () => true, passes: () => colour(...(this.depth ??= new DepthPass()).popPrograms) },
    { keys: ['rasterAmount'], takes: () => true, passes: () => colour(...(this.depth ??= new DepthPass()).rasterPrograms) },
    { keys: ['pointsAmount'], takes: () => true, passes: () => colour(...(this.depth ??= new DepthPass()).pointsPrograms, ...(this.halos.cloud ??= new HaloPass()).programs) },
    { keys: ['neonAmount'], takes: () => true, passes: () => colour(...(this.neon ??= new NeonPass()).programs, ...(this.halos.neon ??= new HaloPass()).programs) },
    { keys: ['rayAmount'], takes: () => true, passes: () => colour(...(this.depth ??= new DepthPass()).rayPrograms) },
    ...EXTRAS.map((e): Finish => ({ keys: [e.keys[0]], takes: () => true, passes: () => colour(...this.extra(e.id).programs) })),
    { keys: ['slitShift'], takes: layer => supportsSlitScan(layer) && timeMode(layer.params.slitMode) === 0, passes: () => colour(this.slit) },
    { keys: ['slitShift'], takes: layer => supportsSlitScan(layer) && timeMode(layer.params.slitMode) === TIME_MEDIAN, passes: () => colour(this.copy, this.timeMedian) },
    { keys: ['slitShift'], takes: layer => supportsSlitScan(layer) && ![0, TIME_MEDIAN].includes(timeMode(layer.params.slitMode)), passes: () => colour(this.timeGather) },
    { keys: ['slitChroma'], takes: supportsSlitScan, passes: () => colour(this.slitBound, this.slitLag) },
    { keys: ['slitReach'], takes: supportsSlitScan, passes: () => colour(this.timeBound, this.timeLight) },
    // Never held back: these are for choosing another Time mode, which restarts the look.
    { keys: [], takes: supportsSlitScan, passes: () => colour(this.slit, this.timeGather, this.copy, this.timeMedian) },
    { keys: ['sortAmount'], takes: () => true, passes: () => [...colour(...this.sortMap, ...this.sortBack), ...[...this.sortRun, ...this.sortSteps].map(program => ({ program, into: 'floats' as const }))] },
    // Last: by far the slowest to build.
    { keys: ['lumaWarpAmount'], takes: () => true, passes: () => colour(this.driver, this.driverBlur, this.warp) },
    { keys: ['liquidAmount'], takes: () => true, passes: () => colour(this.current, this.warp) },
    { keys: ['bendAmount', 'polarAmount', 'mirrorAmount'], takes: () => true, passes: () => colour(this.warp) },
  ];

  /**
   * Builds, in the background and one pass at a time, the effects that can be raised on this look while it plays, so
   * raising one never stops the picture. Call after drawing it. Draws into single pixels: no effect at rest gets its real targets.
   */
  warmFinishes(project: Project): void {
    if (this.warmFor === project) return;
    if (!this.warmFor) void this.compileAhead([this.stepFade, this.copy]);
    this.warmFor = project;
    if (!this.warming && this.nextUnbuilt()) void this.warm();
  }

  /** Another engine on this context, whose own effects are built before those nobody has asked for here. */
  buildAfter: StudioRenderer | null = null;
  /** Every effect that is in, or set to come in, is built. */
  get ownBuilt(): boolean { return !this.unbuilt(this.wanted) && !this.unbuilt(this.soon); }

  /** So is everything else that could be raised on the look drawn last. */
  get allBuilt(): boolean { return !this.nextUnbuilt(); }

  private nextUnbuilt(): Pass | undefined { return this.unbuilt(this.wanted) ?? this.unbuilt(this.soon) ?? this.unbuilt(); }
  private unbuilt(among?: ReadonlySet<Finish>): Pass | undefined {
    for (const finish of this.finishes) {
      if (among && !among.has(finish) || !this.warmFor?.layers.some(layer => layer.visible && finish.takes(layer))) continue;
      const pass = finish.passes().find(item => !this.built.has(item.program));
      if (pass) return pass;
    }
  }

  private async warm(): Promise<void> {
    this.warming = true;
    const pixel = (type: THREE.TextureDataType, format: THREE.PixelFormat) => new THREE.WebGLRenderTarget(1, 1, { type, format, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const pixels = { colour: target(), floats: pixel(THREE.FloatType, THREE.RGFormat), pair: pixel(THREE.HalfFloatType, THREE.RGFormat) };
    const usable = () => !this.disposed && !this.isContextLost();
    try {
      while (usable() && this.nextUnbuilt()) {
        // A look being got ready for the wall goes first.
        if (this.gate.on || ProgramGate.linking() || this.buildAfter && this.ownBuilt && !this.buildAfter.ownBuilt) { await pause(16); continue; }
        const before = building;
        let done!: () => void;
        building = new Promise(resolve => { done = resolve; });
        try {
          await before;
          const pass = usable() ? this.nextUnbuilt() : undefined;
          if (!pass) continue;
          await this.compileAhead([pass.program]);
          if (!usable() || this.gate.on) continue;
          const bound = this.renderer.getRenderTarget();
          this.draw(pass.program, pixels[pass.into]);
          this.renderer.setRenderTarget(bound);
          this.renderer.getContext().flush();
          // Leaves the frames in between to the pictures playing.
          await pause(16);
        } finally { done(); }
      }
    } catch (error) {
      // Drawn when first needed instead.
      console.warn('Effects could not be prepared ahead.', error);
    } finally {
      this.warming = false;
      for (const rt of Object.values(pixels)) rt.dispose();
    }
  }

  /** The look as it can be drawn without stopping: an effect raised before it is built stays at rest until it is, a moment later. */
  private holdUnbuilt(project: Project, phase: number): Project {
    if (this.warmFor && !this.warming) return project;
    let held = false;
    const layers = project.layers.map(layer => {
      if (!layer.visible) return layer;
      const now = evaluateLayer(layer, phase).params, rest = (key: string) => FINISH_DEFAULTS[key] ?? 0, before = this.shownFinishes.get(layer.id);
      const raised = this.finishes.filter(finish => finish.takes(layer) && finish.keys.some(key => (now[key] ?? rest(key)) !== rest(key)));
      const cold = this.warming && before ? raised.filter(finish => !before.includes(finish) && finish.passes().some(item => !this.built.has(item.program))) : [];
      this.shownFinishes.set(layer.id, raised.filter(finish => !cold.includes(finish)));
      if (!cold.length) return layer;
      held = true;
      const params = { ...layer.params }, modulations = { ...layer.modulations };
      for (const finish of cold) {
        this.wanted.add(finish);
        for (const key of finish.keys) { params[key] = rest(key); delete modulations[key]; }
      }
      return { ...layer, params, modulations };
    });
    return held ? { ...project, layers } : project;
  }

  private resize(width: number, height: number): void {
    const limit = this.maxTargetSize;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > limit || height > limit) {
      throw new Error(`Output dimensions must be positive whole pixels, no larger than ${limit} on this GPU.`);
    }
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    for (const rt of [this.accumA, this.accumB, this.linearOutput]) rt.setSize(width, height);
  }

  private draw(mat: THREE.ShaderMaterial, output: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    this.renderer.setRenderTarget(output);
    const timer = this.passTimer;
    if (timer === null) { this.renderer.render(this.quadScene, this.quadCamera); this.built.add(mat); return; }
    // A material made after setPassTimer: look for it again once, then label it for good.
    if (mat.name === '') { this.nameMaterials(); if (mat.name === '') mat.name = 'unnamed'; }
    timer.begin(mat.name);
    this.renderer.render(this.quadScene, this.quadCamera);
    timer.end();
    this.built.add(mat);
  }

  /**
   * Times every fullscreen pass by material name. Pass null to stop; with no timer draw pays one null check.
   * Materials reachable from this object (fields, arrays, maps, helper objects, up to four levels deep)
   * are named by their path. Any material that cannot be reached is labelled 'unnamed' and its passes
   * are lumped together under that label.
   */
  setPassTimer(timer: GpuTimer | null): void {
    if (timer !== null) this.nameMaterials();
    this.passTimer = timer;
  }

  private nameMaterials(): void {
    const seen = new Set<object>();
    const visit = (value: unknown, path: string, depth: number): void => {
      if (typeof value !== 'object' || value === null || seen.has(value)) return;
      seen.add(value);
      if (value instanceof THREE.ShaderMaterial) { if (value.name === '') value.name = path; return; }
      if (depth >= 4 || value instanceof THREE.WebGLRenderer || value instanceof THREE.Texture
        || value instanceof THREE.WebGLRenderTarget || value instanceof THREE.Object3D || value instanceof THREE.BufferGeometry
        || value instanceof HTMLElement) return;
      if (value instanceof Map) { for (const [k, v] of value) visit(v, `${path}.${String(k)}`, depth + 1); return; }
      if (Array.isArray(value)) { value.forEach((v, i) => visit(v, `${path}[${i}]`, depth + 1)); return; }
      for (const [k, v] of Object.entries(value)) visit(v, path ? `${path}.${k}` : k, depth + 1);
    };
    visit(this, '', 0);
  }

  /** Draws with blending onto what the target already holds. */
  private drawOnto(mat: THREE.ShaderMaterial, output: THREE.WebGLRenderTarget): void {
    const autoClear = this.renderer.autoClear;
    this.renderer.autoClear = false;
    try { this.draw(mat, output); } finally { this.renderer.autoClear = autoClear; }
  }

  private releaseOilTargets(): void {
    this.oilData?.dispose(); this.oilUnderlay?.dispose();
    this.oilData = null; this.oilUnderlay = null;
    this.oilFields.uniforms.uFields.value = this.fallback;
    this.oilFields.uniforms.uUnderlay.value = this.fallback;
    this.oilFields.uniforms.uPattern.value = this.fallback;
    this.oilPattern?.release();
  }

  private drawOil(layer: Layer, original: Layer, phase: number): THREE.Texture {
    if (!this.oilData) {
      this.oilData = target();
      this.oilData.texture.colorSpace = THREE.NoColorSpace;
      this.oilUnderlay = target();
    }
    const data = this.oilData, underlay = this.oilUnderlay!;
    const u = this.oilFields.uniforms;
    const motion = oilMotion(original, phase);
    const draft = number(layer, 'quality', 1) < .5 ? .5 : 1;
    const fw = Math.max(1, Math.round(this.width * draft)), fh = Math.max(1, Math.round(this.height * draft));
    if (data.width !== fw || data.height !== fh) data.setSize(fw, fh);
    if (underlay.width !== this.width || underlay.height !== this.height) underlay.setSize(this.width, this.height);
    for (const [key, fallback] of Object.entries(OIL_DEFAULTS)) {
      u[`u${key[0].toUpperCase()}${key.slice(1)}`].value = number(layer, key, fallback);
    }
    u.uSeed.value = number(layer, 'seed', 0) % 1000003;
    const patternSeed = oilPatternSeed(layer);
    // Slick and Backlit draw without the ink tile, so they show at once.
    if (number(layer, 'layout', 0) < 2.5) u.uPattern.value = this.oilPattern.texture(patternSeed);
    (u.uPatternOffset.value as THREE.Vector2).set((patternSeed * .6180339887) % 1, (patternSeed * .7548776662) % 1);
    u.uAspect.value = this.width / this.height;
    (u.uSlide.value as THREE.Vector2).set(motion.slideX, motion.slideY);
    (u.uLens.value as THREE.Vector2).set(motion.x, motion.y);
    (u.uDirection.value as THREE.Vector2).set(motion.direction[0], motion.direction[1]);
    u.uSlideAngle.value = motion.rotation; u.uLensAngle.value = motion.angle;
    u.uLensShapePhase.value = motion.rotation + motion.slideX * 2. + motion.slideY;
    u.uPresence.value = motion.presence * number(layer, 'dome', 1); u.uStrain.value = motion.strain;
    // Slick and Backlit stand still when both motion dials are at zero.
    u.uLoop.value = layer.params.layout > 2 && !layer.params.travel && !layer.params.relativeRotation ? 0 : phase * Math.max(1, Math.round(number(layer, 'cycles', 1)));
    const wakes = u.uWake.value as THREE.Vector4[];
    motion.wake.forEach((sample, index) => wakes[index].set(sample[0], sample[1], sample[2], sample[3]));
    const palette = u.uPalette.value as THREE.Color[];
    for (let i = 0; i < 6; i++) palette[i].set(layer.palette[i]);
    (u.uResolution.value as THREE.Vector2).set(fw, fh);
    this.draw(this.oilFields, data);
    u.uFields.value = data.texture;
    this.draw(this.oilPaint, underlay);
    u.uUnderlay.value = underlay.texture;
    (u.uResolution.value as THREE.Vector2).set(this.width, this.height);
    // The raw fields are no longer needed after the underlay is shaded. Reuse
    // their full-resolution buffer for associated linear colour. The compositor
    // samples its numerical values directly, with no colour-space conversion.
    // Fullscreen Oil already filters its edges; a 4x MSAA resolve adds no detail.
    const output = draft === 1 ? data : this.source;
    this.draw(this.oilLens, output);
    return output.texture;
  }

  private drawSuper8(layer: Layer, original: Layer, phase: number, duration: number): void {
    const samples = super8History(original, phase, duration);
    const p = layer.params;
    const view=sourceViewMatrix(layer.transform,this.width/this.height);
    const inset=p.gateMode>.5?p.gateInset:0,rail=p.gateMode>1.5?.085:0;
    const gate=new THREE.Matrix3().set(1/(1-2*inset-rail),0,.5-(.5+rail*.5)/(1-2*inset-rail),
      0,1/(1-2*inset),.5-.5/(1-2*inset),0,0,1).multiply(view);
    setSourceView(this.super8.uniforms,gate,layer.transform.scale*(1-2*inset));
    const transport = super8Transport(phase, duration, original.params.filmFps, p.pullDown, p.shutter, p.shutterBlades, p.reelLoops);
    const previous = super8History(original, transport.previousPhase, duration);
    const u = this.super8.uniforms;
    u.uAspect.value = this.width / this.height;
    u.uSeed.value = number(layer, 'seed', 0) % 1_000_003;
    u.uMode.value = layer.params.mode; u.uSubstrate.value = layer.params.substrate;
    (u.uResolution.value as THREE.Vector2).set(this.width, this.height);
    (u.uFilm.value as THREE.Vector4).set(layer.params.scratches, layer.params.grain, layer.params.flicker, layer.params.weave);
    (u.uFeedback.value as THREE.Vector4).set(layer.params.feedback, layer.params.feedbackZoom, layer.params.feedbackRotation, samples[0].frame);
    (u.uTransport.value as THREE.Vector2).set(transport.pull, transport.roll);
    u.uDust.value = p.dust; u.uLamp.value = p.lampLight ?? 0; u.uFull.value = p.fullFrame ?? 0;
    (u.uRoll.value as THREE.Vector4).set(p.rollAmount ?? 0, p.rollBands ?? 28, p.rollOrigin ?? 1, p.rollSmear ?? 0);
    [...samples, ...previous].forEach(({ layer: sample, phase: samplePhase, frame }, index) => {
      const p = sample.params;
      (u.uShape.value as THREE.Vector4[])[index].set(p.scale, p.steps, p.coverage, p.erosion);
      (u.uPaint.value as THREE.Vector4[])[index].set(p.texture, p.textureScale, p.roughness, p.bleed);
      (u.uMotion.value as THREE.Vector4[])[index].set(p.travel, p.rotation, p.cycles, samplePhase);
      (u.uEmulsion.value as THREE.Vector2[])[index].set(p.emulsion, frame);
    });
    const colors = u.uPalette.value as THREE.Color[];
    for (let i = 0; i < 6; i++) colors[i].set(layer.palette[i] ?? DEFAULT_PALETTE[i]);
    if (!this.super8Source) this.super8Source = target(false);
    if (this.super8Source.width !== this.width || this.super8Source.height !== this.height) this.super8Source.setSize(this.width, this.height);
    this.draw(this.super8, this.super8Source);
    const lens = this.super8Projector.uniforms;
    (lens.uPaintViewInverse.value as THREE.Matrix3).copy(gate).invert();
    lens.uImage.value = this.super8Source.texture;
    lens.uAspect.value = this.width / this.height; lens.uSeed.value = u.uSeed.value;
    lens.uSubstrate.value = p.substrate;
    (lens.uResolution.value as THREE.Vector2).set(this.width, this.height);
    (lens.uGate.value as THREE.Vector4).set(p.gateMode, p.gateInset, p.gateRoundness, p.sprockets);
    (lens.uOptics.value as THREE.Vector4).set(p.lensSoftness, p.halation, p.vignette, p.colorFade);
    (lens.uWear.value as THREE.Vector4).set(p.hair, p.lightLeak, p.frameLines, p.weave);
    (lens.uTransport.value as THREE.Vector4).set(transport.pull, transport.roll, transport.light, transport.phase);
    this.draw(this.super8Projector, this.source);
  }

  /** The baked droplet layout for this layer's seed, size range and density. */
  private liquidLayout(layer: Layer): THREE.DataTexture {
    const seed = number(layer, 'seed', 0), range = number(layer, 'sizeRange', 16), density = number(layer, 'density', .6);
    const key = liquidPackKey(seed, range, density);
    let texture = this.liquidLayouts.get(key);
    if (texture) { this.liquidLayouts.delete(key); this.liquidLayouts.set(key, texture); return texture; }
    texture = new THREE.DataTexture(packDroplets(seed, range, density).texture, LIQUID_BINS * LIQUID_SLOTS, LIQUID_BINS, THREE.RGBAFormat, THREE.FloatType);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.NoColorSpace; texture.needsUpdate = true;
    this.liquidLayouts.set(key, texture);
    while (this.liquidLayouts.size > LIQUID_LAYOUTS) {
      const oldest = this.liquidLayouts.keys().next().value!;
      this.liquidLayouts.get(oldest)!.dispose(); this.liquidLayouts.delete(oldest);
    }
    return texture;
  }

  /** How a Graphic Pattern's tile lies on the layer at this phase. */
  private setPattern(u: Record<string, THREE.IUniform>, layer: Layer, phase: number): void {
    const p = layer.params;
    u.uPatternRepeat.value = graphicRenderPlan(layer, phase, this.width, this.height, this.maxTargetSize).inView ? 2 : 1;
    (u.uPatternRing.value as THREE.Vector4).set(p.innerRadius ?? 0, p.ringWidth ?? 0, p.backgroundOpacity ?? 0, Number(p.style === 4 && p.variant === 3));
    (u.uPatternBackground.value as THREE.Color).set(layer.palette[5]);
    (u.uPatternScale.value as THREE.Vector2).set(p.size * p.stretch, p.size);
    (u.uPatternTranslation.value as THREE.Vector2).set(p.centerX * .5, p.centerY * .5);
    u.uPatternRotation.value = p.orientation + (p.style === 4 ? 0 : p.turns * phase);
  }

  private drawSource(layer: Layer, phase: number, original: Layer = layer, duration = 10, smokeAudio?: SmokeAudioFrame, signals?: Signals, orbitalClock?: OrbitalClock, plain?: { loop?: number }): THREE.Texture {
    if (this.outside) {
      this.outsideCopy.uniforms.uImage.value = this.outside;
      this.draw(this.outsideCopy, this.source);
      this.outsideCopy.uniforms.uImage.value = null;
      return this.source.texture;
    }
    const aspect = this.width / this.height;
    const surface = this.tiling ? this.tiledSurface ??= tiledSurfaceMaterial() : this.surface;
    const uniforms=layer.kind==='surface'?surface.uniforms:layer.kind==='fractal'?this.fractal.uniforms:
      layer.kind==='oil'?this.oilFields.uniforms:layer.kind==='liquid'?this.liquid.uniforms:layer.kind==='super8'?this.super8Projector.uniforms:
      layer.kind==='image'?this.image.uniforms:layer.kind==='sculpture'?this.sculptureUniforms:null;
    // Tile edges snap the view to quarter turns so the frame stays a whole period.
    phase = clocked(layer, 'src', phase);
    const transform = this.tiling ? { ...layer.transform, rotation: snapQuarterTurn(layer.transform.rotation) } : layer.transform;
    if(uniforms)setSourceView(uniforms,sourceViewMatrix(transform,aspect),layer.transform.scale);
    const cycles = Math.max(1, Math.round(number(layer, 'cycles', 1)));
    const localPhase = phase * cycles;
    if (isInstrument(layer.kind)) {
      this.instruments.draw(layer,phase,this.width,this.height,this.source,(m,t)=>this.draw(m,t),this.renderer,Math.max(0,Math.min(1,phase/TAU))*duration,duration,orbitalClock,this.previewPlaying&&!this.exporting,plain,this.liveLoop);
    } else if (layer.kind === 'orbital') {
      this.orbital ??= new OrbitalRenderer();
      this.orbital.draw(this.renderer, this.source, layer, phase, duration, this.width, this.height, orbitalClock, this.previewPlaying);
    } else if (layer.kind === 'graphic') {
      if (!this.graphicSource) {
        this.graphicSource = target(true);
        this.graphicSource.samples = this.samples;
        this.graphicSource.texture.wrapS = this.graphicSource.texture.wrapT = THREE.RepeatWrapping;
        this.graphicSource.texture.generateMipmaps = true;
        this.graphicSource.texture.minFilter = THREE.LinearMipmapLinearFilter;
      }
      const plan=graphicRenderPlan(layer,phase,this.width,this.height,this.maxTargetSize);
      if (this.graphicSource.width !== plan.width || this.graphicSource.height !== plan.height) this.graphicSource.setSize(plan.width,plan.height);
      this.graphics.draw(this.renderer,this.graphicSource,layer,phase,plan.width,plan.height,plan.inView,signals);
      if (!framesPattern(original)) return this.graphicSource.texture;
      const frame = this.patternFrame ??= material(patternFrameFragment, {
        uSource: { value: null }, uTranslation: { value: new THREE.Vector2() }, uScale: { value: 1 }, uRotation: { value: 0 }, uAspect: { value: 1 },
        uPatternScale: { value: new THREE.Vector2() }, uPatternTranslation: { value: new THREE.Vector2() }, uPatternRotation: { value: 0 }, uPatternRepeat: { value: 1 },
        uPatternRing: { value: new THREE.Vector4() }, uPatternBackground: { value: new THREE.Color() }, uPatternFold: { value: new THREE.Vector4() }, uPatternPixel: { value: 0 },
      }), f = frame.uniforms;
      f.uSource.value = this.graphicSource.texture;
      (f.uTranslation.value as THREE.Vector2).set(layer.transform.x, -layer.transform.y);
      f.uScale.value = layer.transform.scale; f.uRotation.value = layer.transform.rotation; f.uAspect.value = aspect;
      this.setPattern(f, layer, phase);
      const mirrored = isRadialPattern(layer.params.style);
      (f.uPatternFold.value as THREE.Vector4).set(layer.params.patLayout, layer.params.patAround, (layer.params.motion > 0 ? layer.params.patFly : 0) * phase / TAU * (mirrored ? 2 : 1), Number(mirrored));
      f.uPatternPixel.value = 1 / (this.height * layer.transform.scale);
      this.draw(frame, this.source);
    } else if (layer.kind === 'super8') {
      this.drawSuper8(layer, original, phase, duration);
    } else if (layer.kind === 'oil') {
      return this.drawOil(layer, original, phase);
    } else if (layer.kind === 'scope') {
      this.scope ??= new ScopeRenderer();
      this.scope.draw(this.renderer, layer, localPhase, this.width, this.height, this.source, (m, t) => this.draw(m, t), smokeAudio, { exact: this.exactFeedback, playing: this.previewPlaying, duration });
    } else if (layer.kind === 'smokecloud') {
      this.smokeClouds ??= new SmokeCloudRenderer();
      this.smokeClouds.draw(this.renderer, layer, original, localPhase, this.width, this.height, this.source, smokeAudio, { exact: this.exactFeedback, playing: this.previewPlaying, duration, liveLevel: this.liveSimulationLevel });
    } else if (layer.kind === 'liquid') {
      const u = this.liquid.uniforms;
      u.uAspect.value = aspect; u.uPhase.value = localPhase;
      u.uSeed.value = number(layer, 'seed', 0) % 1_000_003;
      u.uDroplets.value = this.liquidLayout(layer);
      for (const [key, fallback] of Object.entries(LIQUID_DEFAULTS)) {
        u[`u${key[0].toUpperCase()}${key.slice(1)}`].value = number(layer, key, fallback);
      }
      const colors = u.uPalette.value as THREE.Color[];
      for (let i = 0; i < 6; i++) colors[i].set(layer.palette[i] ?? DEFAULT_PALETTE[i]);
      this.draw(this.liquid, this.source);
    } else if (layer.kind === 'surface') {
      const u = surface.uniforms;
      (u.uResolution.value as THREE.Vector2).set(this.width,this.height);
      u.uAspect.value = aspect; u.uPhase.value = localPhase; u.uLoopPhase.value = phase;
      u.uSeed.value = number(layer, 'seed', 0) % 1_000_003;
      for (const [key, fallback] of Object.entries(SURFACE_DEFAULTS)) {
        u[`u${key[0].toUpperCase()}${key.slice(1)}`].value = number(layer, key, fallback);
      }
      const morph = this.foldFrames.get(original.id);
      if (layer.params.style === SURFACE_FOLD) {
        u.uFoldShape.value = morph?.to ?? u.uFoldShape.value;
        u.uFoldMorphFrom.value = morph?.from ?? u.uFoldShape.value;
        u.uFoldMorphMix.value = morph?.mix ?? 1;
        u.uFoldMorphDirection.value = morph?.angle ?? 0;
      }
      const colors = u.uPalette.value as THREE.Color[];
      for (let i = 0; i < 6; i++) colors[i].set(layer.palette[i] ?? DEFAULT_PALETTE[i]);
      if (this.tiling) {
        const period = tilePeriod(layer, aspect);
        (u.uTile.value as THREE.Vector2).set(period.x, period.y);
        u.uRotation.value = snapQuarterTurn(number(layer, 'rotation', 0));
      }
      this.draw(surface, this.source);
    } else if (layer.kind === 'fractal') {
      const u = this.fractal.uniforms;
      u.uAspect.value = aspect; u.uPhase.value = localPhase;
      u.uSeed.value = number(layer, 'seed', 0) % 1_000_003;
      (u.uResolution.value as THREE.Vector2).set(this.width, this.height);
      for (const [key, fallback] of Object.entries(FRACTAL_DEFAULTS)) {
        u[`u${key[0].toUpperCase()}${key.slice(1)}`].value = number(layer, key, fallback);
      }
      // A whole number of palette trips per cycle, so the colour run closes with the loop.
      u.uOffset.value = number(layer, 'offset', .2) + Math.round(number(layer, 'colorRun', 0)) * localPhase / TAU;
      if(number(layer,'colorMode',0)>0&&number(layer,'colorMix',1)>0)u.uExposure.value=1;
      // The live preview takes one fractal sample per pixel; Retina density
      // already oversamples it. Exports keep the chosen Render quality.
      if (!this.exporting) u.uQuality.value = 0;
      const colors = u.uPalette.value as THREE.Color[];
      for (let i = 0; i < 6; i++) colors[i].set(layer.palette[i] ?? DEFAULT_PALETTE[i]);
      if (!this.exporting && Math.round(number(layer, 'style', 0)) === 2) {
        // The ray-marched Mandelbox is the costliest source. The live preview
        // traces half as many pixels and scales them up; exports trace every pixel.
        const pw = Math.max(1, Math.round(this.width / 2)), ph = Math.max(1, Math.round(this.height / 2));
        if (this.fractalPreview.width !== pw || this.fractalPreview.height !== ph) this.fractalPreview.setSize(pw, ph);
        // uResolution stays at full size so the surface keeps the same level of detail as the export.
        this.draw(this.fractal, this.fractalPreview);
        this.copy.uniforms.uImage.value = this.fractalPreview.texture;
        this.draw(this.copy, this.source);
      } else this.draw(this.fractal, this.source);
    } else if (layer.kind === 'image') {
      if (!layer.image) { this.renderer.setRenderTarget(this.source); this.renderer.clear(); return this.source.texture; }
      const asset = this.assets.get(this.assetKey(layer.image.dataUrl, false,layer.params.repeat>1));
      if (!asset?.texture.image) throw new Error('The image is still loading. Wait for preparation before rendering.');
      this.image.uniforms.uImage.value = asset.texture;
      this.image.uniforms.uMirror.value = number(layer,'mirror',0);
      this.image.uniforms.uRepeat.value = number(layer,'repeat',1);
      const [x, y] = imageFit(layer.image, aspect);
      (this.image.uniforms.uFit.value as THREE.Vector2).set(x, y);
      this.draw(this.image, this.source);
    } else if (layer.kind === 'morphogen') {
      this.morphogen ??= new MorphogenRenderer();
      this.morphogenView ??= material(`precision highp float;varying vec2 vUv;uniform sampler2D uImage;uniform mat3 uView,uViewInverse;uniform float uViewScale;
void main(){vec2 p=(uView*vec3(vUv,1.)).xy;gl_FragColor=any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))?vec4(0.):texture2D(uImage,p);}`, { uImage: { value: null }, ...viewUniforms() });
      this.morphogenView.uniforms.uImage.value = this.morphogen.draw(this.renderer, layer, this.width, this.height, { phase, duration, exporting: this.exporting, playing: this.previewPlaying });
      setSourceView(this.morphogenView.uniforms, sourceViewMatrix(transform, aspect), layer.transform.scale);
      this.draw(this.morphogenView, this.source);
    } else if (layer.kind === 'meridian') {
      this.meridian ??= new MeridianRenderer();
      this.meridianRuntime.structure = original.params;
      this.meridianRuntime.live = !this.exporting && !slitActive(original);
      this.meridianRuntime.duration = duration;
      const mark = layer.meridian?.mark, markAsset = mark ? this.assets.get(this.assetKey(mark.dataUrl, false)) : undefined;
      if (mark && markAsset?.texture.image) {
        const held = this.meridianMark ??= { texture: markAsset.texture, width: mark.width, height: mark.height };
        held.texture = markAsset.texture; held.width = mark.width; held.height = mark.height;
        this.meridianRuntime.mark = held;
      } else this.meridianRuntime.mark = null;
      this.meridian.draw(this.renderer, layer, phase, this.width, this.height, this.source, this.drawPass, this.meridianRuntime);
    } else if (layer.kind === 'kaleidoscope') {
      this.kaleidoscope ??= new KaleidoscopeRenderer();
      const asset = layer.image ? this.assets.get(this.assetKey(layer.image.dataUrl, false)) : undefined;
      const picture = asset?.texture.image ? asset.texture : null;
      // Inside a feedback step the ground follows the echo, so a modulated echo fades it rather than flashing it.
      const folding = this.feedbackHistory !== null && kaleidoscopeInput(layer.params) === KALEIDOSCOPE_INPUT.feedback;
      const mode = folding ? 'feedback' : kaleidoscopeInputMode(layer, { image: picture !== null, hasBelow: this.belowInput !== null });
      this.kaleidoscope.draw({ layer, phase, width: this.width, height: this.height, target: this.source,
        draw: (m, t) => this.draw(m, t), mode, imageFit: layer.image?.fit,
        input: mode === 'image' ? picture : mode === 'below' ? this.belowInput : null,
        history: mode === 'feedback' ? this.feedbackHistory : null,
        imageAspect: mode === 'image' && layer.image ? layer.image.width / layer.image.height : aspect });
    } else {
      const u = this.sculptureUniforms;
      for(const [key,value] of Object.entries(SCULPTURE_SHAPE_DEFAULTS))u[`studio${key[0].toUpperCase()}${key.slice(1)}`].value=number(layer,key,value);
      const form = number(layer, 'form', 0);
      const foil = form === FOLDED_FOIL_FORM;
      const inflated = foil && u.studioFoilBody.value === 1;
      const grey = foil && number(layer, 'foilGrey', 0) === 1;
      this.sculpture.geometry = foil && !inflated
        ? (this.foilGeometry ??= new THREE.BoxGeometry(2, 2, 2, 176, 152, 1))
        : !foil && form >= 2 ? this.sculptureTorusGeometry : this.sculptureGeometry;
      u.studioPhase.value = u.studioClock.value = localPhase;
      (u.studioPalette.value as THREE.Color[]).forEach((colour, i) => colour.set(layer.palette[i]));
      u.studioFold.value = number(layer, 'fold', .6); u.studioRidges.value = number(layer, 'ridges', .5);
      u.studioOpening.value = number(layer, 'opening', .55); u.studioTwist.value = number(layer, 'twist', .3);
      u.studioBreath.value = number(layer, 'breath', .25); u.studioSeed.value = number(layer, 'seed', 1) % 1_000_003;
      this.sculptureMaterial.color.set(grey ? '#b7b7b7' : layer.palette[0] ?? '#f6dfef').lerp(new THREE.Color('#ffffff'), .10).multiplyScalar(.58);
      this.sculptureMaterial.sheenColor.set(layer.palette[2] ?? '#bdb7eb');
      this.sculptureMaterial.roughness = grey ? .46 : number(layer, 'roughness', .3);
      this.sculptureMaterial.metalness = grey ? .05 : THREE.MathUtils.lerp(Math.max(0,.48-this.sculptureMaterial.roughness*.55),1,number(layer,'metallic',0));
      this.sculptureMaterial.clearcoat=grey ? 0 : number(layer,'clearcoat',.82);
      this.sculptureMaterial.sheen=foil ? 0 : number(layer,'sheen',.23);
      const film=number(layer,'filmScale',1);
      this.sculptureMaterial.iridescenceThicknessMinimum=110*film;
      this.sculptureMaterial.iridescenceThicknessMaximum=1050*film;
      const power=number(layer,'lightPower',1);
      this.keyLight.intensity=2.8*power;this.rimLight.intensity=2.4*power;this.fillLight.intensity=1.35*power;
      this.sculptureMaterial.envMapIntensity=.72*power;
      this.keyLight.shadow.intensity=number(layer,'shadowStrength',1);
      this.keyLight.shadow.radius=1+11*number(layer,'shadowSoftness',0);
      const copies = Math.round(number(layer, 'sculptCopies', 1)), grow = 1 + .9 * number(layer, 'sculptGap', .4);
      this.sculpture.count = copies;
      for (let i = 0; i < copies; i++) this.sculpture.setMatrixAt(i, this.copyMatrix.makeRotationZ(i * .36).scale(this.copyScale.setScalar(grow ** i)).setPosition(0, 0, -.22 * (grow ** i - 1)));
      this.sculpture.instanceMatrix.needsUpdate = true;
      const extent=(2.2*Math.max(1,number(layer,'stretch',1))+.4*number(layer,'asymmetry',0))*Math.min(2.6,grow**(copies-1));
      const shadowCamera=this.keyLight.shadow.camera;
      if(shadowCamera.right!==extent){Object.assign(shadowCamera,{left:-extent,right:extent,top:extent,bottom:-extent});shadowCamera.updateProjectionMatrix();}
      this.sculptureMaterial.iridescence = grey ? 0 : number(layer, 'iridescence', .85);
      const breath = foil ? 0 : number(layer, 'breath', .25);
      // Spin turns the form a whole number of times per loop about a tilted
      // axis, so its silhouette keeps changing and the loop still closes.
      const spin = Math.round(number(layer, 'spin', 0)) * localPhase;
      this.sculpture.rotation.set(breath * .12 * Math.sin(localPhase) + .35 * Math.sin(spin), breath * .3 * Math.sin(localPhase) + spin, -.1 + breath * .08 * Math.sin(localPhase + .6));
      // Rolling after every other turn keeps the form facing the camera.
      if (number(layer, 'sculptRoll', 0)) this.sculpture.quaternion.premultiply(this.copyRoll.setFromAxisAngle(this.copyAxis, Math.round(number(layer, 'sculptRoll', 0)) * localPhase));
      const yaw = number(layer, 'cameraYaw', 0);
      const pitch = number(layer, 'cameraPitch', .2);
      const distance = 4.4 / Math.max(.2, number(layer, 'zoom', 1));
      this.sculptureCamera.aspect = aspect;
      this.sculptureCamera.position.set(Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance);
      this.sculptureCamera.lookAt(0, 0, 0); this.sculptureCamera.updateProjectionMatrix();
      const light = number(layer, 'lightAngle', .5) + .65;
      this.sculptureScene.environmentRotation.y = light * .35;
      this.keyLight.position.set(Math.sin(light) * 4.5, 2.8, Math.cos(light) * 4.5);
      this.ensureEnvironment();
      const background = foil && !grey ? number(layer, 'foilBackground', 0) : 0, glow = foil ? 0 : number(layer, 'sculptBackdrop', 0);
      if (foil) {
        u.studioFoilBase.value.set(layer.palette[0]);
        u.studioFoilMain.value.set(layer.palette[1]);
        u.studioFoilSecondary.value.set(layer.palette[2]);
        u.studioFoilHighlight.value.set(layer.palette[3]);
        u.studioFoilWarm.value.set(layer.palette[5]);
        u.studioFoilLightAngle.value = light;
        u.studioFoilLightPower.value = power;
        u.studioFoilFilm.value = this.sculptureMaterial.iridescence;
      }
      this.renderer.setRenderTarget(this.source);
      if (background > 0) {
        const backdrop = this.foilBackground.uniforms;
        const angle = number(layer, 'foilBackgroundAngle', .7);
        backdrop.uStart.value.set(layer.palette[4]);
        backdrop.uEnd.value.set(layer.palette[5]);
        backdrop.uRose.value.set(layer.palette[2]);
        backdrop.uAqua.value.set(layer.palette[1]);
        backdrop.uDirection.value.set(Math.cos(angle), Math.sin(angle));
        backdrop.uOpacity.value = background;
        backdrop.uBody.value = inflated ? 1 : 0;
        backdrop.uPhase.value = localPhase;
        backdrop.uColourTravel.value = u.studioFoilColourTravel.value;
        this.draw(this.foilBackground, this.source);
      } else if (glow > 0) {
        const backdrop = this.sculptureBackdrop.uniforms;
        (backdrop.uPalette.value as THREE.Color[]).forEach((colour, i) => colour.set(layer.palette[i]));
        backdrop.uAspect.value = aspect; backdrop.uPhase.value = localPhase; backdrop.uAmount.value = glow;
        this.draw(this.sculptureBackdrop, this.source);
      }
      if (background > 0 || glow > 0) {
        const autoClear = this.renderer.autoClear;
        this.renderer.autoClear = false;
        try { this.renderer.render(this.sculptureScene, this.sculptureCamera); }
        finally { this.renderer.autoClear = autoClear; }
      } else {
        this.renderer.render(this.sculptureScene, this.sculptureCamera);
      }
    }
    return this.source.texture;
  }

  private renderFrame(project: Project, phase: number, width: number, height: number, smokeAudio?: SmokeAudioFrame, signals?: Signals, orbitalClock?: OrbitalClock): void {
    this.assertUsable();
    this.frameLoop = orbitalClock?.loop;
    if (!Number.isFinite(phase)) throw new Error('Frame phase must be finite.');
    if (project.layers.length > 4) throw new Error('This version supports at most four composition layers.');
    this.resize(width, height);
    this.morphogen?.nextFrame();
    this.tiling = project.tileEdges === true && tileBlockers(project).length === 0;
    this.shrinkJpeg();
    this.shrinkSort();
    this.renderer.info.reset();
    this.renderer.setClearColor(0, 0);
    this.renderer.setRenderTarget(this.accumA); this.renderer.clear();
    let below = this.accumA, next = this.accumB;
    let soleSource: THREE.Texture | null = null;
    const wrapped = ((phase % TAU) + TAU) % TAU;
    const duration = frameCount(project) * project.fps.den / project.fps.num;
    const total = frameCount(project);
    this.loopSeconds = duration;
    this.loopFrames = total;
    this.frameSignals = signals;
    this.meridianRuntime.loopFrames = total;
    this.releaseFeedback(project);
    this.releaseTimeTargets(project);
    this.medianPlan = medianFramePlan(project.layers, width, height, this.exporting);
    if (this.meridian) { this.meridian.setQuality(this.exporting ? null : this.meridianGovernor.quality); this.forgetRemovedMeridian(project); }
    for (let i = 0; i < project.layers.length; i++) if (project.layers[i].kind === 'meridian') {
      this.meridian ??= new MeridianRenderer();
      this.meridian.beginComposition(project, wrapped, width, height, duration, this.exporting, this.meridianRuntime);
      break;
    }
    this.releaseBelowCapture(project);
    let hasBelow = false;
    for (const original of project.layers) {
      if (!original.visible) continue;
      // Feedback layers advance in whole loop frames: every frame of the
      // history is a real step of the process, in preview and export alike.
      const feedback = feedbackActive(original);
      const framePhase = feedback ? phaseAtFrame(frameAtPhase(wrapped, total), total) : wrapped;
      const sourcePhase = this.sourcePhase(original, framePhase, duration);
      const layer = (original.kind === 'meridian' ? this.meridian?.evaluatedFor(original) : undefined) ?? evaluateLayer(original, sourcePhase);
      if (layer.opacity <= 0) continue;
      this.source = this.sourceFor(layer);
      this.belowInput = hasBelow && layer.kind === 'kaleidoscope' && kaleidoscopeInput(layer.params) === KALEIDOSCOPE_INPUT.below
        ? this.captureBelow(below.texture) : null;
      const clipClock = finiteEvolving(original) || (original.kind === 'orbital' && original.params.orbitPlayback !== 1 && orbitalClock === undefined);
      const drawPhase = clipClock ? Math.max(0, Math.min(TAU, phase)) : original.kind === 'super8' ? wrapped : sourcePhase;
      const sourceTexture = feedback ? this.feedbackSource(original, framePhase, total, duration)
        : slitActive(original) ? this.slitSource(original, wrapped, total, duration)
        : this.drawSource(layer, drawPhase, original, duration, smokeAudio, signals, orbitalClock);
      const { picture, own, shown, base } = this.arranged(original, layer, sourceTexture, below.texture, wrapped, total, width, height);
      // Exports always use the full compositor; a live untouched Smoke Cloud does not need its cost at 4K.
      // A layer with a tile amount above zero is not untouched, so only the plain source reaches this path.
      if (!this.exporting && !this.fullCompositorOnly && compositesPlainly(layer, this.tiling)) {
        // Alone in the frame, it is already the finished composite: drawing it over nothing changes no pixel.
        if (project.layers.filter(item => item.visible).length === 1) { soleSource = picture; continue; }
        this.plainOver ??= new THREE.ShaderMaterial({ vertexShader: fullscreenVertex, fragmentShader: plainOverFragment, uniforms: { uBelow: { value: null }, uSource: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
        this.plainOver.uniforms.uBelow.value = below.texture; this.plainOver.uniforms.uSource.value = picture;
        this.draw(this.plainOver, next);
        [below, next] = [next, below];
        hasBelow = true;
        continue;
      }
      const gain = original.kind === 'meridian' ? this.meridian?.layerGain(original) ?? 1 : 1;
      this.compose(own, gain === 1 ? shown : { ...shown, opacity: shown.opacity * gain }, picture, below.texture, next, { framed: framesPattern(original), base, wrapped, total, width, height });
      [below, next] = [next, below];
      hasBelow = true;
    }
    this.belowInput = null;
    this.finish.uniforms.uImage.value = soleSource ?? below.texture;
    (this.finish.uniforms.uBackground.value as THREE.Color).set(project.background);
    this.finish.uniforms.uOpaque.value = project.transparent ? 0 : 1;
    this.finish.uniforms.uExactHighlights.value = project.highlights === 'exact' ? 1 : 0;
    this.draw(this.finish, this.linearOutput);
  }

  /** Every effect that draws a pass of its own, in the usual order. */
  private effectPasses(original: Layer, layer: Layer, source: THREE.Texture, below: THREE.Texture, wrapped: number, width: number, height: number, contours = strataActive(original)): THREE.Texture {
    const warped = warpActive(original) ? this.warpSource(original, layer, source, below, wrapped, width, height) : source;
    const strata = contours ? this.strataSource(layer, warped, wrapped, width, height) : warped;
    const lensed = lensActive(original) ? this.lensSource(original, layer, strata, wrapped, width, height) : strata;
    const sorted = sortActive(original) ? this.sortSource(original, layer, lensed, wrapped, width, height) : lensed;
    const deep = depthActive(original) ? this.depthSource(original, layer, sorted, wrapped, width, height) : sorted;
    const extras = activeExtras(original), made = this.extraSource(extras.filter(e => !e.late), layer, deep, wrapped, width, height);
    const celled = tilesActive(original) ? this.tileSource(original, layer, made, wrapped, width, height) : made;
    const finished = this.extraSource(extras.filter(e => e.late), layer, celled, wrapped, width, height);
    return signalActive(original) ? this.signalSource(original, layer, finished, wrapped, width, height) : finished;
  }

  /**
   * The layer's effects in its own order. Usually that is one trip through the passes, and the compositor draws the rest;
   * a rearranged layer takes a trip for each run of its order (see effect-chain), each working on the picture the last one
   * left. Returns that picture, and what is still for the compositor to draw on it.
   */
  private arranged(original: Layer, layer: Layer, source: THREE.Texture, below: THREE.Texture, wrapped: number, total: number, width: number, height: number): { picture: THREE.Texture; own: Layer; shown: Layer; base: boolean } {
    const runs = effectRuns(original);
    if (!runs) return { picture: this.effectPasses(original, layer, source, below, wrapped, width, height), own: original, shown: layer, base: true };
    const [a, b] = this.chainTargets ??= [target(), target()];
    for (const rt of [a, b]) { if (rt.width !== width || rt.height !== height) rt.setSize(width, height); setWrap(rt, this.tiling); }
    let picture = source, base = true;
    for (let i = 0; ; i++) {
      const own = runs[i].only(original), shown = runs[i].only(layer);
      picture = this.effectPasses(own, shown, picture, below, wrapped, width, height, runs[i].strata);
      if (i === runs.length - 1) return { picture, own, shown, base };
      // The passes draw into targets the next run uses again, so what this one made moves to a target of the chain.
      const into = picture === a.texture ? b : a;
      if (runs[i].composited) {
        this.compose(own, { ...shown, opacity: 1, blend: 'normal', mask: { ...shown.mask, kind: 'none' } }, picture, this.nothing, into, { framed: true, base, wrapped, total, width, height });
        base = false;
      } else if (picture !== b.texture && picture !== a.texture) this.copyInto(picture, into);
      else continue;
      picture = into.texture;
    }
  }

  /** Draws one layer over what is below it, with the effects the compositor holds itself. `base`: with the look's own halo and recolouring, which a layer gets once. */
  private compose(original: Layer, layer: Layer, picture: THREE.Texture, below: THREE.Texture, into: THREE.WebGLRenderTarget,
    { framed, base, wrapped, total, width, height }: { framed: boolean; base: boolean; wrapped: number; total: number; width: number; height: number }): void {
    const u = this.composite.uniforms;
    u.uBelow.value = below; u.uSource.value = picture;
    (u.uTranslation.value as THREE.Vector2).set(layer.transform.x, -layer.transform.y);
    (u.uTexel.value as THREE.Vector2).set(1 / width, 1 / height);
    u.uAspect.value = width / height; u.uScale.value = layer.transform.scale;
    u.uRotation.value = layer.transform.rotation; u.uOpacity.value = layer.opacity;
    // A pattern with a finish that reads the frame is already laid into it.
    const tiled = layer.kind === 'graphic' && !framed;
    if (tiled) this.setPattern(u, layer, clocked(layer, 'src', wrapped)); else u.uPatternRepeat.value = 0;
    u.uSourceInView.value = Number(!tiled);
    (u.uSourceViewInverse.value as THREE.Matrix3).copy(sourceViewMatrix(layer.transform,width/height)).invert();
    u.uBlend.value = { normal: 0, screen: 1, multiply: 2, add: 3, source: 4 }[layer.blend];
    // Average palette brightness: Colour from below maps this to the colour underneath.
    const mean = new THREE.Color(); for (let i = 0; i < 5; i++) mean.add(new THREE.Color(layer.palette[i] ?? '#808080')); (u.uTopMean.value as THREE.Vector3).set(mean.r / 5, mean.g / 5, mean.b / 5);
    u.uMaskKind.value = layer.surface?.source==='mask'&&!layer.surface.clipMask?0:{ none: 0, circle: 1, rectangle: 2, image: 3 }[layer.mask.kind];
    u.uMaskSize.value = layer.mask.size; u.uMaskSoftness.value = layer.mask.softness;
    u.uMaskInvert.value = Number(layer.mask.invert);
    u.uGlow.value = base ? number(layer, 'glow', layer.kind === 'sculpture' ? .12 : 0) : 0;
    this.bindGlow(original, layer, picture, width, height);
    this.bindPrint(original, layer, wrapped, total);
    for(const d of FINISH_PARAMETERS)u['u'+d.key[0].toUpperCase()+d.key.slice(1)].value=number(layer,d.key,d.default);
    u.uSaturation.value=number(layer,'saturation',1);u.uHue.value=number(layer,'hue',0);
    // Original Fractal exposure stays in its original source pass; new colour
    // modes expose the recoloured result once, here with the shared grading.
    u.uExposure.value=layer.kind==='fractal'&&(number(layer,'colorMode',0)===0||number(layer,'colorMix',1)===0)?1:number(layer,'exposure',1);
    u.uColorMode.value=base&&layer.kind==='fractal'&&number(layer,'colorMix',1)>0?number(layer,'colorMode',0):0;
    u.uColorSteps.value=number(layer,'colorSteps',6);u.uColorMix.value=number(layer,'colorMix',1);
    u.uColorOffset.value=number(layer,'offset',0)+(layer.kind==='fractal'?Math.round(number(layer,'colorRun',0))*Math.max(1,Math.round(number(layer,'cycles',1)))*clocked(layer,'src',wrapped)/TAU:0);
    u.uLoopPhase.value=clocked(layer,'flat',wrapped);
    const gradeColors=u.uGradePalette.value as THREE.Color[];
    for(let i=0;i<6;i++)gradeColors[i].set(layer.palette[i]??DEFAULT_PALETTE[i]);
    u.uMask.value = this.fallback;
    if (layer.mask.kind === 'image' && layer.mask.dataUrl) {
      const asset = this.assets.get(this.assetKey(layer.mask.dataUrl, true));
      if (!asset?.texture.image) throw new Error('The mask is still loading.');
      u.uMask.value = asset.texture;
    }
    this.draw(this.composite, into);
  }

  private sourceFor(layer: Layer): THREE.WebGLRenderTarget {
    let source = this.flat;
    if (drawsSolid(layer)) {
      if (!this.solid) { this.solid = target(true); this.solid.samples = this.samples; }
      source = this.solid;
    }
    if (source.width !== this.width || source.height !== this.height) source.setSize(this.width, this.height);
    // Tiled sources wrap, so Glow and outlines read across the frame edges.
    setWrap(source, this.tiling);
    return source;
  }

  /** Copies the composite so far, so the Kaleidoscope never samples a target being written. */
  private captureBelow(composite: THREE.Texture): THREE.Texture {
    if (!this.belowCapture) {
      this.belowCapture = target();
      this.belowCapture.texture.generateMipmaps = true;
      this.belowCapture.texture.minFilter = THREE.LinearMipmapLinearFilter;
    }
    if (this.belowCapture.width !== this.width || this.belowCapture.height !== this.height) this.belowCapture.setSize(this.width, this.height);
    this.copy.uniforms.uImage.value = composite;
    this.draw(this.copy, this.belowCapture);
    return this.belowCapture.texture;
  }

  private releaseBelowCapture(project: Project): void {
    if (!this.belowCapture) return;
    if (project.layers.some(l => l.visible && l.kind === 'kaleidoscope' && kaleidoscopeInput(l.params) === KALEIDOSCOPE_INPUT.below)) return;
    this.belowCapture.dispose(); this.belowCapture = null;
  }

  /**
   * Warp finish: moves the layer's pixels after Feedback and Time and before
   * Colour and Lens, in its own target, so it never enters the echo history.
   * `below` is the picture under this layer, read by Luma Warp.
   */
  warpSource(original: Layer, layer: Layer, source: THREE.Texture, below: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    if (!warpActive(original)) return source;
    // A modulated amount can rest at zero, where there is nothing to do.
    const amount = Math.max(0, number(layer, 'bendAmount', 0)), liquid = Math.max(0, number(layer, 'liquidAmount', 0)), luma = Math.max(0, number(layer, 'lumaWarpAmount', 0));
    const polar = Math.min(1, Math.max(0, number(layer, 'polarAmount', 0))), mirror = Math.min(1, Math.max(0, number(layer, 'mirrorAmount', 0)));
    if (amount <= 0 && liquid <= 0 && luma <= 0 && polar <= 0 && mirror <= 0) return source;
    this.warpTarget ??= target();
    const output = this.warpTarget;
    if (output.width !== width || output.height !== height) output.setSize(width, height);
    setWrap(output, this.tiling);
    const u = this.warp.uniforms, angle = number(layer, 'bendAngle', 0) * Math.PI / 180, seed = number(layer, 'seed', 0) % 1000;
    const points = warpPoints(Math.min(8, Math.round(number(layer, 'bendPoints', 3))), seed);
    u.uSource.value = source; u.uAspect.value = width / height; u.uSeed.value = seed;
    (u.uResolution.value as THREE.Vector2).set(width, height);
    u.uBendAmount.value = amount; u.uBendField.value = Math.round(number(layer, 'bendField', 0));
    u.uBendScale.value = number(layer, 'bendScale', 3);
    (u.uBendDirection.value as THREE.Vector2).set(Math.cos(angle), Math.sin(angle));
    // Whole cycles only, so the loop closes.
    u.uBendTurn.value = Math.round(number(layer, 'bendCycles', 1)) * clocked(layer, 'warp', phase);
    u.uBendDetail.value = Math.round(number(layer, 'bendDetail', 3));
    u.uBendFalloff.value = number(layer, 'bendFalloff', .5); u.uBendChroma.value = number(layer, 'bendChroma', 0);
    u.uBendCount.value = points.length;
    points.forEach((point, i) => (u.uBendPoints.value as THREE.Vector3[])[i].set(point.x, point.y, point.polarity));
    const style = Math.round(number(layer, 'liquidStyle', 0)), drift = seed * 2.39996;
    u.uLiquidAmount.value = liquid; u.uLiquidStyle.value = style; u.uLiquidScale.value = number(layer, 'liquidScale', 2);
    u.uLiquidSteps.value = Math.min(16, Math.max(1, Math.round(number(layer, 'liquidSteps', 6))));
    u.uLiquidDetail.value = Math.min(5, Math.max(1, Math.round(number(layer, 'liquidDetail', 3))));
    // Whole cycles only, so the loop closes.
    u.uLiquidTurn.value = Math.round(number(layer, 'liquidCycles', 1)) * clocked(layer, 'liquid', phase);
    // The trail control belongs to Flow, so a value left from Flow never shows on another style.
    u.uLiquidTrail.value = style === 1 ? number(layer, 'liquidTrail', 0) : 0;
    u.uLiquidChroma.value = number(layer, 'liquidChroma', 0);
    (u.uLiquidDrift.value as THREE.Vector2).set(Math.cos(drift), Math.sin(drift));
    const lumaAngle = number(layer, 'lumaWarpAngle', 90) * Math.PI / 180;
    u.uLumaAmount.value = luma;
    u.uLumaSource.value = Math.round(number(layer, 'lumaWarpSource', 0));
    u.uLumaMode.value = Math.round(number(layer, 'lumaWarpMode', 0));
    (u.uLumaDirection.value as THREE.Vector2).set(Math.cos(lumaAngle), Math.sin(lumaAngle));
    u.uLumaSoft.value = number(layer, 'lumaWarpSoft', .35);
    u.uLumaChroma.value = number(layer, 'lumaWarpChroma', 0);
    // Positive Y is down the screen, the same as a layer's position.
    u.uPolarAmount.value = polar; u.uPolarMode.value = Math.round(number(layer, 'polarMode', 0));
    (u.uPolarCentre.value as THREE.Vector2).set(number(layer, 'polarCentreX', 0), -number(layer, 'polarCentreY', 0));
    u.uPolarTwist.value = number(layer, 'polarTwist', 0);
    u.uPolarRepeats.value = Math.max(1, Math.round(number(layer, 'polarRepeats', 1)));
    // The tunnel repeats every two pictures, so whole journeys only and the loop closes.
    u.uPolarTravel.value = Math.round(number(layer, 'polarTravel', 1)) * clocked(layer, 'polar', phase) / Math.PI;
    u.uMirrorAmount.value = mirror; u.uMirrorMode.value = Math.round(number(layer, 'mirrorMode', 0));
    u.uMirrorSegments.value = Math.max(2, Math.round(number(layer, 'mirrorSegments', 6)));
    // Whole turns only, so the loop closes.
    u.uMirrorTurn.value = number(layer, 'mirrorAngle', 0) * Math.PI / 180 + Math.round(number(layer, 'mirrorTurns', 0)) * clocked(layer, 'mirror', phase);
    // Mirror and Polar pivot on the layer, so a moved picture stays in view.
    const pose = layerWarpView(layer.transform, width / height), picture = warpPicture(layer, width, height);
    (u.uLayerView.value as THREE.Matrix3).copy(pose.view); (u.uLayerInverse.value as THREE.Matrix3).copy(pose.inverse);
    // A bounded Image works in its layer's space even unmoved, where that space is the frame's.
    u.uLayerMoved.value = Number(pose.moved || picture.bounded);
    u.uLayerBounded.value = Number(picture.bounded);
    (u.uLayerExtent.value as THREE.Vector2).set(picture.extent[0], picture.extent[1]);
    (u.uPictureInset.value as THREE.Vector2).set(picture.inset[0], picture.inset[1]);
    // A read strays past the frame by Warp's push and Liquid's own travel, half a frame height each at most.
    if (liquid > 0) this.bakeCurrent(width / height, Math.min(1, (amount + liquid) * .5) + .02);
    if (luma > 0) this.softenDriver(layer, Math.round(number(layer, 'lumaWarpSource', 0)) === 1 ? below : source, width, height);
    this.draw(this.warp, output);
    return output.texture;
  }

  private releaseChain(): void { this.chainTargets?.forEach(rt => rt.dispose()); this.chainTargets = null; }

  private releaseWarp(): void {
    for (const rt of [this.warpTarget, this.currentTarget, ...(this.driverTargets ?? [])]) rt?.dispose();
    this.warpTarget = this.currentTarget = this.driverTargets = null;
  }

  /** Draws Liquid's current over the frame and `margin` frame heights past it, from the warp's own settings. */
  private bakeCurrent(aspect: number, margin: number): void {
    const u = this.warp.uniforms, rows = currentRows(u.uLiquidScale.value, u.uLiquidDetail.value);
    // The target holds the widest margin, so animating the amounts only moves the part of it in use.
    const field = this.currentTarget ??= target(), size = (margins: number) => [aspect + 2 * margins, 1 + 2 * margins].map(v => Math.min(this.maxTargetSize, Math.ceil(v * rows)));
    const [fullW, fullH] = size(1.02), [w, h] = size(margin), cover = [aspect / 2 + margin, .5 + margin];
    if (field.width !== fullW || field.height !== fullH) field.setSize(fullW, fullH);
    field.viewport.set(0, 0, w, h);
    (this.current.uniforms.uCover.value as THREE.Vector2).set(cover[0], cover[1]);
    this.draw(this.current, field);
    u.uCurrent.value = field.texture;
    // Reads stop a texel short of the edge, where the filter would reach past what was drawn.
    (u.uCurrentCover.value as THREE.Vector2).set(cover[0] * (1 - 2 / w), cover[1] * (1 - 2 / h));
    (u.uCurrentScale.value as THREE.Vector4).set(w / fullW / (2 * cover[0]), h / fullH / (2 * cover[1]), w / fullW / 2, h / fullH / 2);
  }

  /** Draws the tones that drive Luma Warp, softened over an area, so grain and fine lines push together and never shred. */
  private softenDriver(layer: Layer, from: THREE.Texture, width: number, height: number): void {
    const soft = Math.max(0, number(layer, 'lumaWarpSoft', .35)), rows = driverRows(soft, height), cols = Math.max(1, Math.round(width * rows / height));
    const wide = () => { const rt = target(); rt.texture.wrapS = rt.texture.wrapT = THREE.MirroredRepeatWrapping; return rt; };
    const [a, b] = this.driverTargets ??= [wide(), wide()];
    for (const rt of [a, b]) if (rt.width !== cols || rt.height !== rows) rt.setSize(cols, rows);
    const d = this.driver.uniforms, blur = this.driverBlur.uniforms, step = blur.uStep.value as THREE.Vector2;
    d.uSource.value = from; (d.uPixel.value as THREE.Vector2).set(1 / cols, 1 / rows); d.uTaps.value = Math.min(4, Math.ceil(height / rows / 2 - 1e-6));
    if (rows === height) d.uTaps.value = 1;
    d.uLumaThreshold.value = number(layer, 'lumaWarpThreshold', 0); d.uLumaChannel.value = Math.round(number(layer, 'lumaWarpChannel', 0));
    this.draw(this.driver, a);
    if (soft > 0) {
      const sigma = lumaSigma(soft);
      blur.uSource.value = a.texture; step.set(sigma * height / width, 0); this.draw(this.driverBlur, b);
      blur.uSource.value = b.texture; step.set(0, sigma); this.draw(this.driverBlur, a);
    }
    this.warp.uniforms.uDriver.value = a.texture;
  }

  /**
   * Colour and Lens finish: runs on the layer's source after Feedback and Time
   * displacement and writes to its own target, so it never enters the echo
   * history. Sizes are in pixels of a 1080-line frame.
   */
  lensSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    if (!lensActive(original)) return source;
    const amount = number(layer, 'splitAmount', 0), order = Math.round(number(layer, 'splitOrder', 0));
    // A modulated amount can rest at zero, where there is nothing to do.
    const mix = number(layer, 'gradMix', 0);
    const temperature = number(layer, 'gradeTemperature', 0), tint = number(layer, 'gradeTint', 0);
    const shadow = number(layer, 'gradeShadowTint', 0), highlight = number(layer, 'gradeHighlightTint', 0), key = number(layer, 'keyMix', 0);
    if (amount <= 0 && order === 0 && mix <= 0 && temperature === 0 && tint === 0 && shadow <= 0 && highlight <= 0 && key <= 0) return source;
    this.lensTarget ??= target();
    const output = this.lensTarget;
    if (output.width !== width || output.height !== height) output.setSize(width, height);
    setWrap(output, this.tiling);
    const u = this.lens.uniforms, taps = spectralWeights(Math.min(15, number(layer, 'splitSamples', 3)));
    const angle = number(layer, 'splitAngle', 0) * Math.PI / 180;
    u.uSource.value = source; u.uAspect.value = width / height; u.uHeight.value = height; u.uTile.value = Number(this.tiling);
    u.uPhase.value = phase; u.uSeed.value = number(layer, 'seed', 0) % 1000;
    u.uSplitOn.value = Number(amount > 0); u.uSplitAmount.value = amount;
    u.uSplitShape.value = Math.round(number(layer, 'splitShape', 0));
    u.uSplitThreshold.value = number(layer, 'splitThreshold', .15);
    u.uSplitWaves.value = Math.round(number(layer, 'splitWaves', 4));
    u.uSplitTravel.value = Math.round(number(layer, 'splitTravel', 1));
    u.uSplitOrder.value = order; u.uSplitBlocks.value = Math.round(number(layer, 'splitBlocks', 0));
    u.uSplitChance.value = number(layer, 'splitChance', .5);
    (u.uSplitDirection.value as THREE.Vector2).set(Math.cos(angle), Math.sin(angle));
    u.uSplitCount.value = taps.length;
    taps.forEach((sample, i) => {
      (u.uSplitOffsets.value as number[])[i] = sample.offset;
      (u.uSplitWeights.value as THREE.Vector3[])[i].fromArray(sample.weight);
    });
    // Gradient Map: a whole number of cycles, so the loop closes. The shift is
    // in half periods of the fold (see foldTone), so offset 1 is a full turn.
    u.uGradMix.value = mix; u.uGradMidpoint.value = safeMidpoint(number(layer, 'gradMidpoint', .5));
    u.uGradShift.value = 2 * (number(layer, 'gradOffset', 0) + Math.round(number(layer, 'gradCycles', 0)) * clocked(layer, 'gradient', phase) / TAU);
    u.uGradKeep.value = number(layer, 'gradKeep', 0);
    const stops = gradientStops(Math.round(number(layer, 'gradPalette', 0)), layer.palette), colours = u.uGradStops.value as THREE.Color[];
    u.uGradRepeat.value = Math.max(1, Math.round(number(layer, 'gradRepeat', 1)));
    u.uGradCount.value = Math.min(8, stops.length);
    for (let i = 0; i < 8; i++) colours[i].set(stops[Math.min(i, stops.length - 1)] ?? '#000000');
    // Grading and Key: neutral values leave the pixel exactly as it was.
    (u.uGradeWb.value as THREE.Vector3).fromArray(whiteBalance(temperature, tint));
    u.uShadowTint.value = shadow; u.uHighlightTint.value = highlight;
    const swatch = (key: string, fallback: number) => { const i = Math.round(number(layer, key, fallback)); return layer.palette[i - 1] ?? DEFAULT_PALETTE[i - 1]; };
    (u.uShadowColour.value as THREE.Color).set(swatch('gradeShadowColour', 1));
    (u.uHighlightColour.value as THREE.Color).set(swatch('gradeHighlightColour', 2));
    u.uKeyMix.value = key; u.uKeyMode.value = Math.round(number(layer, 'keyMode', 0));
    u.uKeyLow.value = number(layer, 'keyLow', .25); u.uKeyHigh.value = number(layer, 'keyHigh', 1); u.uKeySoft.value = number(layer, 'keySoftness', .1);
    u.uKeyHue.value = number(layer, 'keyHue', 120); u.uKeyHueRange.value = number(layer, 'keyHueRange', 40);
    u.uKeyInvert.value = Math.round(number(layer, 'keyInvert', 0));
    this.draw(this.lens, output);
    return output.texture;
  }

  /**
   * Strata, after Warp and before Colour and Lens, so Warp bends the picture the lines are read from and Colour and Lens
   * recolours the lines. Stateless: the flow is a function of the wrapped phase, capped by the loop's real length.
   */
  private strataSource(layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    const loop = this.liveLoop ?? this.loopSeconds;
    let hold: StrataHold | undefined;
    if (this.liveLoop !== undefined && !(hold = this.strataHolds.get(layer.id))) this.strataHolds.set(layer.id, hold = new StrataHold());
    const settings = strataSettings(layer.params, layer.palette, phase, loop, hold?.at(layer.params, phase, loop));
    if (ownsStrata(layer)) settings.amount = 1;
    // An animated amount can rest at zero, where there is nothing to do.
    if (settings.amount <= 0) return source;
    return (this.strata ??= new StrataPass()).render(source, settings, width, height, this.maxTargetSize, (m, t) => this.draw(m, t));
  }

  /** The effects of ./extras, in their own order. An animated amount can rest at zero, where there is nothing to do. */
  private extraSource(extras: ReturnType<typeof activeExtras>, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    for (const e of extras) if ((layer.params[e.keys[0]] ?? 0) > 0)
      source = this.extra(e.id).render({ source, p: layer.params, palette: layer.palette, phase: clocked(layer, e.id, phase), width, height, draw: (m, t) => this.draw(m, t) });
    return source;
  }

  /** Depth, Raster lines, Point cloud, Neon trails, then Light rays: on the layer's own colours, before anything rebuilds it from cells or damages its signal. */
  private depthSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    const pass = this.depth ??= new DepthPass(), draw = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => this.draw(m, t);
    if (popActive(original)) source = pass.renderPop(source, layer.params, clocked(layer, 'pop', phase), width, height, draw);
    if (rasterActive(original)) source = pass.renderRaster(source, layer.params, layer.palette, clocked(layer, 'raster', phase), width, height, this.renderer, draw);
    if (pointsActive(original)) source = this.spill('cloud', pass.renderCloud(source, layer.params, layer.palette, clocked(layer, 'cloud', phase), width, height, this.renderer, draw), Math.min(1, layer.params.pointsAmount ?? 0) * (layer.params.pointsGlow ?? .4), .4, width, height);
    if (neonActive(original)) source = this.spill('neon', (this.neon ??= new NeonPass()).render(source, layer.params, layer.palette, clocked(layer, 'neon', phase), width, height, draw), Math.min(1, layer.params.neonAmount ?? 0) * (layer.params.neonGlow ?? .45), .4, width, height);
    return raysActive(original) ? pass.renderRays(source, layer.params, clocked(layer, 'rays', phase), width, height, draw) : source;
  }

  /**
   * Pixel sort, after Colour and Lens and before the tile pass: maps the layer into a buffer of sort lines, finds runs,
   * sorts each line with a bitonic network on (run start, value, index) keys in RG32F, then maps each frame pixel back
   * to the nearest sample's gathered colour. Pixels move whole, so over-range light and alpha travel intact. Stateless:
   * every frame sorts from scratch, and Spin and Range swing are functions of the wrapped phase. Max run is in pixels of
   * a 1080-line frame.
   */
  sortSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    phase = clocked(layer, 'sort', phase);
    if (!sortActive(original)) return source;
    // A modulated amount can rest at zero, where there is nothing to do.
    const amount = Math.min(1, Math.max(0, number(layer, 'sortAmount', 0)));
    if (amount <= 0) return source;
    const shape = Math.min(2, Math.max(0, Math.round(number(layer, 'sortShape', 0)))), spin = Math.round(number(layer, 'sortSpin', 0)), turn = spin * phase;
    // Lines and samples keep within the GPU's largest target, as the tile cells do.
    const most = this.maxTargetSize;
    const polar = shape ? sortPolar(width, height, shape, number(layer, 'sortCentreX', 0), number(layer, 'sortCentreY', 0), most) : null;
    const across = polar ? null : sortAcross(width, height, number(layer, 'sortAngle', 90) + turn * 180 / Math.PI, most);
    const g = polar ?? across!, w = g.samples, h = g.lines;
    // The shape's largest buffer at this frame size: Across at any angle (the span and the lines across never pass the
    // diagonal), Rays and Rings from a corner (the largest radius). Turning Across (Spin or a modulated angle) holds it
    // from the start; otherwise any growth past the first allocation jumps straight to it, so a live Angle or Centre
    // drag reallocates at most once.
    const diagonal = Math.min(most, Math.ceil(Math.hypot(width, height) / sortPixel(width, height) - 1e-6)), turning = !polar && (spin !== 0 || !!original.modulations.sortAngle);
    const corner = polar && sortPolar(width, height, shape, .5, .5, most);
    const [holdW, holdH] = corner ? [corner.samples, corner.lines] : [Math.min(4096, 2 ** Math.floor(Math.log2(most)), diagonal), diagonal];
    const [needW, needH] = turning ? [holdW, holdH] : [w, h];
    const buffer = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const fresh = !this.sortTargets;
    if (!this.sortTargets) {
      const colour = target();
      colour.texture.minFilter = colour.texture.magFilter = THREE.NearestFilter;
      this.sortTargets = { colour, keys: [buffer(), buffer()], output: target() };
    }
    const { colour, keys, output } = this.sortTargets;
    // Grow at once and note the need; shrinking waits for the next frame (see shrinkSort).
    if (colour.width < needW || colour.height < needH) {
      const [toW, toH] = fresh ? [needW, needH] : [Math.max(needW, holdW), Math.max(needH, holdH)];
      for (const rt of [colour, ...keys]) rt.setSize(Math.max(rt.width, toW), Math.max(rt.height, toH));
      this.sortReallocations++;
    }
    for (const rt of [colour, ...keys]) rt.viewport.set(0, 0, w, h);
    this.sortNeed = [Math.max(this.sortNeed[0], needW), Math.max(this.sortNeed[1], needH)];
    this.sortHold = [Math.max(this.sortHold[0], holdW), Math.max(this.sortHold[1], holdH)];
    if (output.width !== width || output.height !== height) output.setSize(width, height);
    setWrap(output, this.tiling);
    const geo = this.sortGeometry;
    (geo.uSize.value as THREE.Vector2).set(width, height); geo.uTurn.value = turn;
    if (polar) { (geo.uCentre.value as THREE.Vector2).fromArray(polar.centre); (geo.uSpan.value as THREE.Vector2).set(polar.radius, polar.lines); }
    else { (geo.uDir.value as THREE.Vector2).fromArray(across!.dir); (geo.uSpan.value as THREE.Vector2).set(across!.span, across!.across); }
    (geo.uStep.value as THREE.Vector2).set(g.spacing, g.lineSpacing); geo.uSamples.value = w;
    if (!this.sortRanges || this.sortRanges.image.height < h) {
      this.sortRanges?.dispose();
      const rows = Math.max(h, holdH);
      this.sortRanges = new THREE.DataTexture(new Float32Array(2 * rows), 1, rows, THREE.RGFormat, THREE.FloatType);
    }
    const ranges = this.sortRanges.image.data as Float32Array;
    if (polar) sortPolarRanges(width, height, polar, turn, ranges); else sortLineRanges(width, height, across!, ranges);
    this.sortRanges.needsUpdate = true; geo.uRange.value = this.sortRanges;
    const map = this.sortMap[shape], runs = this.sortRun[shape], backs = this.sortBack[shape];
    map.uniforms.uSource.value = source;
    this.draw(map, colour);
    const run = runs.uniforms, within = (key: string, fallback: number) => Math.min(1, Math.max(0, number(layer, key, fallback)));
    run.uColour.value = colour.texture; geo.uBy.value = Math.min(2, Math.max(0, Math.round(number(layer, 'sortBy', 0))));
    // Not clamped after the swing: a range swung past 0 or 1 still holds what lies inside it.
    // A reversed pair still sorts the range between them.
    const low = number(layer, 'sortLow', .08), high = number(layer, 'sortHigh', 1);
    [geo.uLow.value, geo.uHigh.value] = swingRange(Math.min(low, high), Math.max(low, high), number(layer, 'sortSwingDepth', .15), Math.round(number(layer, 'sortSwing', 0)), phase);
    geo.uUneven.value = Math.min(1, Math.max(0, number(layer, 'sortUneven', 0)));
    geo.uInvert.value = Math.round(number(layer, 'sortInvert', 0)); run.uReverse.value = Math.round(number(layer, 'sortReverse', 0));
    const runLength = Math.min(2048, Math.max(2, number(layer, 'sortLength', 400)));
    run.uMaxRun.value = sortMaxRun(runLength, height, g.spacing); run.uRunPixels.value = runLength * height / 1080;
    run.uChance.value = within('sortChance', 1);
    // Wrapped to 0..1000: a negative seed would make the shader's unsigned hash input undefined.
    run.uSeed.value = ((number(layer, 'seed', 0) % 1000) + 1000) % 1000;
    let next = 0;
    let latest: THREE.Texture | null = null;
    const pass = (program: THREE.ShaderMaterial) => { program.uniforms.uKeys.value = latest; this.draw(program, keys[next]); latest = keys[next].texture; next = 1 - next; };
    run.uMode.value = 0; pass(runs);
    run.uMode.value = 1;
    for (let reach = 1; reach < w; reach *= 8) pass(runs);
    run.uMode.value = 2; pass(runs);
    for (const masks of sortPasses(g.length)) {
      const program = this.sortSteps[masks.length - 1], into = program.uniforms.uMasks.value as number[];
      masks.forEach((mask, i) => { into[i] = mask; });
      pass(program);
    }
    const back = backs.uniforms;
    back.uSource.value = source; back.uColour.value = colour.texture; back.uKeys.value = latest; back.uAmount.value = amount;
    this.draw(backs, output);
    return output.texture;
  }

  /** At the start of a frame: sort buffers more than twice what the last frame needed shrink to that need. */
  private shrinkSort(): void {
    const [w, h] = this.sortNeed, [holdW, holdH] = this.sortHold, t = this.sortTargets;
    // Judged against the largest the frame's shapes could grow to, so a buffer grown to it for a drag is kept.
    if (t && w > 0 && h > 0 && holdW * holdH < t.colour.width * t.colour.height / 2) {
      for (const rt of [t.colour, ...t.keys]) rt.setSize(w, h);
      this.sortReallocations++;
    }
    this.sortNeed = [0, 0]; this.sortHold = [0, 0];
  }

  private releaseSort(): void {
    if (this.sortTargets) { for (const rt of [this.sortTargets.colour, ...this.sortTargets.keys, this.sortTargets.output]) rt.dispose(); this.sortTargets = null; }
    this.sortRanges?.dispose(); this.sortRanges = null; this.sortGeometry.uRange.value = null;
    for (const program of [...this.sortMap, ...this.sortRun, ...this.sortSteps, ...this.sortBack]) {
      for (const key of ['uSource', 'uColour', 'uKeys']) if (program.uniforms[key]) program.uniforms[key].value = null;
    }
  }

  /**
   * Material tiles: rebuilds the layer from a grid of cells after Warp and
   * Colour and Lens and before Glow, so LED light can glow. Its targets are its
   * own, so it never enters the echo history. Cells are sized in pixels of a
   * 1080-line frame and fixed to the frame, so previews and 4K exports match.
   */
  tileSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    phase = clocked(layer, 'chars', phase);
    if (!tilesActive(original)) return source;
    // A modulated amount can rest at zero, where there is nothing to do.
    const amount = (key: string) => Math.min(1, Math.max(0, number(layer, key, 0)));
    const led = amount('ledAmount'), chars = amount('charAmount'), tiles = amount('tileAmount');
    if (led <= 0 && chars <= 0 && tiles <= 0) return source;
    // The grids sit side by side in one target, so each keeps to its share of the widest target the GPU allows.
    const share = Math.floor(this.maxTargetSize / ((led > 0 ? 1 : 0) + (chars > 0 ? 1 : 0) + (tiles > 0 ? 1 : 0))), most = this.maxTargetSize;
    const ledGrid = fitCellGrid(width, height, number(layer, 'ledSize', 10), share, most), charGrid = fitCellGrid(width, height, number(layer, 'charSize', 16), share, most);
    const tileGrid = fitCellGrid(width, height, number(layer, 'tileSize', 18), share - 1, most), style = Math.min(TILE_STYLES.length - 1, Math.max(0, Math.round(number(layer, 'tileStyle', 0))));
    // Hexagon rows sit .866 of a width apart, so its cells are wider than they are tall.
    if (style === 3) { tileGrid.cellUv[0] *= 2 / Math.sqrt(3); tileGrid.cols = Math.ceil(1 / tileGrid.cellUv[0] - 1e-6); }
    // LED cells sit at the target's left edge, character cells to their right and tile cells after those. Tiles keep
    // a spare column, so Brick's offset rows have a cell for the part brick at each end.
    const ledCols = led > 0 ? ledGrid.cols : 0, charCols = chars > 0 ? charGrid.cols : 0, tileCols = tiles > 0 ? tileGrid.cols + 1 : 0;
    const rows = Math.max(led > 0 ? ledGrid.rows : 0, chars > 0 ? charGrid.rows : 0, tiles > 0 ? tileGrid.rows : 0);
    if (!this.tileCells) {
      this.tileCells = target();
      this.tileCells.texture.minFilter = this.tileCells.texture.magFilter = THREE.NearestFilter;
    }
    const cells = this.tileCells;
    // Grow only: layers at different sizes share the target, each drawing into its corner of it.
    const cols = ledCols + charCols + tileCols;
    if (cells.width < cols || cells.height < rows) cells.setSize(Math.max(cells.width, cols), Math.max(cells.height, rows));
    const c = this.cellColour.uniforms;
    c.uSource.value = source; (c.uSourceSize.value as THREE.Vector2).set(width, height);
    const average = (grid: ReturnType<typeof fitCellGrid>, origin: number, columns = grid.cols, oddShift = 0) => {
      cells.viewport.set(origin, 0, columns, grid.rows);
      (c.uCellUv.value as THREE.Vector2).set(grid.cellUv[0], grid.cellUv[1]); c.uRows.value = grid.rows;
      (c.uOrigin.value as THREE.Vector2).set(origin, 0); c.uOddShift.value = oddShift;
      // A clear empties the whole target, so the second grid must not clear the first.
      if (origin > 0) this.drawOnto(this.cellColour, cells); else this.draw(this.cellColour, cells);
    };
    if (led > 0) average(ledGrid, 0);
    if (chars > 0) average(charGrid, ledCols);
    // Offset rows average the half-cell-offset footprint of each brick, so its colour is the brick's own.
    if (tiles > 0) average(tileGrid, ledCols + charCols, tileCols, TILE_ODD_ROWS.includes(style) ? .5 : 0);
    this.tileTarget ??= target();
    const output = this.tileTarget;
    if (output.width !== width || output.height !== height) output.setSize(width, height);
    setWrap(output, this.tiling);
    const u = this.tile.uniforms;
    u.uSource.value = source; u.uCells.value = cells.texture;
    (u.uCellsSize.value as THREE.Vector2).set(cells.width, cells.height);
    // Wrapped to 0..1000: a negative seed would make the shader's unsigned hash input undefined.
    u.uSeed.value = ((number(layer, 'seed', 0) % 1000) + 1000) % 1000; u.uPhase.value = phase;
    // Background fill: 0 Transparent, 1 Black, then the layer's palette swatches.
    const fill = (key: string, on: { value: unknown }, colour: { value: unknown }) => {
      const gaps = Math.round(number(layer, key, 1));
      on.value = Number(gaps >= 1);
      (colour.value as THREE.Color).set(gaps >= 2 ? layer.palette[gaps - 2] ?? DEFAULT_PALETTE[gaps - 2] : '#000000');
    };
    u.uLedAmount.value = led;
    if (led > 0) {
      (u.uGrid.value as THREE.Vector2).set(ledGrid.cols, ledGrid.rows);
      (u.uCellUv.value as THREE.Vector2).set(ledGrid.cellUv[0], ledGrid.cellUv[1]);
      (u.uCellPx.value as THREE.Vector2).set(ledGrid.cellUv[0] * width, ledGrid.cellUv[1] * height);
      u.uLedDot.value = number(layer, 'ledDot', .75);
      u.uLedShape.value = Math.round(number(layer, 'ledShape', 0)); u.uLedBrightness.value = Math.max(0, number(layer, 'ledBrightness', 1.5));
      u.uLedDead.value = number(layer, 'ledDead', 0); u.uLedScan.value = number(layer, 'ledScan', 0);
      u.uLedFlicker.value = number(layer, 'ledFlicker', 0);
      // About one shimmer a second, as whole cycles per loop.
      u.uLedCycles.value = Math.max(1, Math.round(this.loopSeconds));
      fill('ledGaps', u.uLedGapOn, u.uLedGap);
    }
    u.uCharAmount.value = chars;
    if (chars > 0) {
      const set = CHAR_SETS[Math.min(CHAR_SETS.length - 1, Math.max(0, Math.round(number(layer, 'charSet', 0))))], glyphs = this.glyphTexture(set.glyphs);
      u.uCharPick.value = Math.max(0, CHAR_PICKS.indexOf(set.pick ?? 'tone')); u.uCharWeight.value = amount('charWeight'); u.uCharFill.value = amount('charFill');
      u.uGlyphs.value = glyphs.texture; u.uCharCount.value = glyphs.count; u.uCharColumns.value = glyphs.columns;
      (u.uCharGrid.value as THREE.Vector2).set(charGrid.cols, charGrid.rows); u.uCharOrigin.value = ledCols;
      (u.uCharCellUv.value as THREE.Vector2).set(charGrid.cellUv[0], charGrid.cellUv[1]);
      (u.uCharCellPx.value as THREE.Vector2).set(charGrid.cellUv[0] * width, charGrid.cellUv[1] * height);
      u.uCharContrast.value = number(layer, 'charContrast', 1); u.uCharBrightness.value = Math.max(1, number(layer, 'charBrightness', 2.5));
      // 0 Layer colour, 1 Palette ink: swatch 1..6 of the layer's palette.
      const inkOn = Math.round(number(layer, 'charColour', 0)) === 1, ink = Math.min(6, Math.max(1, Math.round(number(layer, 'charInk', 1)))) - 1;
      u.uCharInkOn.value = Number(inkOn); (u.uCharInk.value as THREE.Color).set(layer.palette[ink] ?? DEFAULT_PALETTE[ink]);
      fill('charGaps', u.uCharGapOn, u.uCharGap);
      u.uCharSwaps.value = Math.max(0, Math.round(number(layer, 'charSwaps', 0))); u.uCharSwapChance.value = Math.min(1, Math.max(0, number(layer, 'charSwapChance', .05)));
    }
    u.uTileAmount.value = tiles;
    if (tiles > 0) {
      (u.uTileGrid.value as THREE.Vector2).set(tileCols, tileGrid.rows); u.uTileOrigin.value = ledCols + charCols; u.uTileStyle.value = style;
      (u.uTileCellUv.value as THREE.Vector2).set(tileGrid.cellUv[0], tileGrid.cellUv[1]);
      (u.uTileCellPx.value as THREE.Vector2).set(tileGrid.cellUv[0] * width, tileGrid.cellUv[1] * height);
      u.uTileGrout.value = Math.min(1, Math.max(0, number(layer, 'tileGrout', .12)));
      // A 4K pixel is a quarter of a 1080-line one, so it needs a quarter of the samples.
      u.uTileTaps.value = height > 1440 ? 2 : 4;
      u.uTileRelief.value = Math.min(1, Math.max(0, number(layer, 'tileRelief', .5)));
      u.uTileJitter.value = Math.min(1, Math.max(0, number(layer, 'tileJitter', .3))); u.uTileShine.value = amount('tileShine');
      // Light angle in degrees on screen: 0 from the right, counter-clockwise, 90 from the top. The shader's y runs down.
      const angle = number(layer, 'tileLight', 135) * Math.PI / 180;
      (u.uTileLight.value as THREE.Vector2).set(Math.cos(angle), -Math.sin(angle));
      fill('tileGaps', u.uTileGapOn, u.uTileGap);
    }
    this.draw(this.tile, output);
    // Each stage covers the one before as far as it is up, and its glow goes the same way.
    const glow = (led * amount('ledGlow') * (1 - chars) + chars * amount('charGlow')) * (1 - tiles);
    return this.spill('tiles', output.texture, glow * .8, .3, width, height);
  }

  /**
   * Signal path: damages the finished layer like a worn broadcast after the tile pass and before Glow, so CRT light
   * can glow. Each active stage runs in pass order, ping-ponging between two targets of its own, so it never enters
   * the echo history, and is mixed with its input by that effect's amount. Sizes are in pixels of a 1080-line frame;
   * per-frame randomness hashes the loop frame, so seeks and the loop seam repeat.
   */
  signalSource(original: Layer, layer: Layer, source: THREE.Texture, phase: number, width: number, height: number): THREE.Texture {
    if (!signalActive(original)) return source;
    const amount = (key: string) => Math.min(1, Math.max(0, number(layer, key, 0)));
    const frames = Math.max(1, this.loopFrames), frame = loopFrame(phase, frames);
    // Wrapped to 0..1000: a negative seed would make the shader's unsigned hash input undefined.
    const seed = ((number(layer, 'seed', 0) % 1000) + 1000) % 1000;
    let input = source, next = 0;
    for (const stage of signalStages(original)) {
      const program = { vhs: this.vhs, drop: this.drop, crt: this.crt, jpeg: this.jpegRowsInverse, databend: this.databend }[stage];
      // A modulated amount can rest at zero, where there is nothing to do.
      const mix = amount(`${stage}Amount`);
      if (!program || mix <= 0) continue;
      this.signalTargets ??= [target(), target()];
      const output = this.signalTargets[next];
      if (output.width !== width || output.height !== height) output.setSize(width, height);
      setWrap(output, this.tiling);
      if (stage === 'jpeg') {
        this.jpegStage(layer, input, output, { width, height, seed, frame, frames, mix });
        input = output.texture; next = 1 - next;
        continue;
      }
      const u = program.uniforms;
      u.uSource.value = input; (u.uSize.value as THREE.Vector2).set(width, height); u.uLines.value = 1080 / height;
      u.uSeed.value = seed; u.uFrame.value = frame; u.uAmount.value = mix;
      const within = (key: string, low: number, high: number, fallback: number) => Math.min(high, Math.max(low, number(layer, key, fallback)));
      if (stage === 'databend') {
        u.uPhase.value = clocked(layer, 'databend', phase); u.uFrame.value = loopFrame(u.uPhase.value, frames); u.uFrames.value = frames;
        u.uMode.value = Math.round(within('databendMode', 0, 5, 0)); u.uAxis.value = Math.round(within('databendAxis', 0, 2, 2));
        u.uDistance.value = within('databendDistance', 1, 960, 120); u.uRepeats.value = Math.round(within('databendRepeats', 1, 8, 4));
        u.uFeedback.value = within('databendFeedback', 0, .95, .55); u.uSplit.value = amount('databendSplit'); u.uDepth.value = amount('databendDepth');
        u.uRows.value = Math.round(within('databendRows', 1, 120, 1));
        // Whole cycles only, so the loop closes.
        u.uCycles.value = Math.round(within('databendCycles', 0, 16, 1));
      } else if (stage === 'vhs') {
        u.uPhase.value = clocked(layer, 'vhs', phase); u.uFrames.value = frames;
        u.uTracking.value = amount('vhsTracking'); u.uBleed.value = amount('vhsBleed'); u.uNoise.value = amount('vhsNoise');
        u.uHead.value = amount('vhsHeadSwitch'); u.uAge.value = amount('vhsAge');
        // Whole passes only, so the loop closes.
        u.uRoll.value = Math.max(0, Math.round(number(layer, 'vhsRoll', 0)));
      } else if (stage === 'crt') {
        u.uCurve.value = within('crtCurve', 0, .5, .15); u.uScanLines.value = within('crtLines', 120, 1080, 480);
        u.uDepth.value = amount('crtLineDepth'); u.uCorners.value = amount('crtCorners');
        u.uMask.value = Math.min(3, Math.max(0, Math.round(number(layer, 'crtMask', 1))));
        u.uMaskSize.value = within('crtMaskSize', 1, 12, 5);
        u.uBezel.value = Math.min(1, Math.max(0, Math.round(number(layer, 'crtBezel', 1))));
        u.uBright.value = within('crtBrightness', .5, 3, 1.3);
        const phosphor = Math.round(within('crtPhosphor', 0, CRT_TINTS.length - 1, 0));
        u.uMono.value = Number(phosphor > 0); (u.uTint.value as THREE.Vector3).fromArray(CRT_TINTS[phosphor]);
      } else {
        u.uFrames.value = frames; u.uChance.value = amount('dropChance');
        u.uBands.value = Math.min(20, Math.max(1, Math.round(number(layer, 'dropBands', 8))));
        u.uFill.value = Math.round(within('dropFill', 0, 5, 0)); u.uVary.value = amount('dropVary');
        u.uBurst.value = Math.min(8, Math.max(1, Math.round(number(layer, 'dropBurst', 3))));
      }
      this.draw(program, output);
      input = output.texture; next = 1 - next;
      // The CRT is the last stage, so its light may land in the halo's own target.
      if (stage === 'crt') input = this.spill('crt', input, mix * amount('crtGlow') * .6, .35, width, height);
    }
    return input;
  }

  /**
   * JPEG damage in four passes (see jpeg-blocks.ts): rows forward and columns forward with quantising into the grid,
   * columns inverse into a grid-wide, frame-tall target, then rows inverse into this stage's output with broken blocks
   * and the mix. Broken blocks change on `jpegGlitchSwaps` slots of the loop: the loop frame (nearest, with the closing
   * frame mapped back to 0) picks its slot, so seeks repeat and the seam closes.
   */
  private jpegStage(layer: Layer, input: THREE.Texture, output: THREE.WebGLRenderTarget, at: { width: number; height: number; seed: number; frame: number; frames: number; mix: number }): void {
    const { width, height } = at;
    const within = (key: string, low: number, high: number, fallback: number) => Math.min(high, Math.max(low, number(layer, key, fallback)));
    // Changes come in pairs: a closing loop cannot change exactly once.
    const block = within('jpegBlock', 4, 64, 24), chroma = within('jpegChroma', 0, 1, .8), swaps = 2 * Math.round(within('jpegGlitchSwaps', 0, 32, 4) / 2);
    const { cols, rows } = blockGrid(width, height, block), { n, nc } = jpegSamples(block, height);
    // Brightness blocks n x n texels each from the left, then colour blocks (2x2 brightness blocks each) nc x nc each.
    const chromaX = cols * n, gridW = chromaX + Math.ceil(cols / 2) * nc, gridH = Math.max(rows * n, Math.ceil(rows / 2) * nc);
    // Grow to fit at once and note the need; shrinking waits for the next frame (see shrinkJpeg), so layers of
    // different sizes in one frame share the targets without reallocating them.
    const need = this.jpegNeed;
    const fit = (rt: THREE.WebGLRenderTarget, w: number, h: number, i: number) => {
      if (rt.width < w || rt.height < h) { rt.setSize(Math.max(rt.width, w), Math.max(rt.height, h)); this.jpegReallocations++; }
      need[i] = [Math.max(need[i][0], w), Math.max(need[i][1], h)];
      rt.viewport.set(0, 0, w, h);
    };
    // Two channels are enough: a brightness term, or two colour terms.
    const pair = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.jpegTargets ??= { grid: [pair(), pair()], columns: pair() };
    const [rowTerms, terms] = this.jpegTargets.grid, columns = this.jpegTargets.columns;
    fit(rowTerms, gridW, gridH, 0); fit(terms, gridW, gridH, 1); fit(columns, gridW, height, 2);
    for (const program of [this.jpegRows, this.jpegColumns, this.jpegColumnsInverse, this.jpegRowsInverse]) {
      const u = program.uniforms;
      u.uSource.value = input; (u.uSize.value as THREE.Vector2).set(width, height); u.uLines.value = 1080 / height;
      u.uSeed.value = at.seed; u.uFrame.value = at.frame; u.uAmount.value = at.mix; u.uBlock.value = block; u.uChromaX.value = chromaX; u.uN.value = n; u.uNc.value = nc;
    }
    this.draw(this.jpegRows, rowTerms);
    this.jpegColumns.uniforms.uGrid.value = rowTerms.texture;
    jpegSteps(within('jpegQuality', 0, 1, .05), chroma, this.jpegStepTable);
    this.draw(this.jpegColumns, terms);
    this.jpegColumnsInverse.uniforms.uTerms.value = terms.texture;
    this.draw(this.jpegColumnsInverse, columns);
    const u = this.jpegRowsInverse.uniforms;
    u.uTerms.value = terms.texture; u.uColumns.value = columns.texture; (u.uBlocks.value as THREE.Vector2).set(cols, rows);
    u.uChroma.value = chroma; u.uGlitch.value = within('jpegGlitch', 0, 1, .12); u.uSlips.value = within('jpegSlips', 0, 1, 0);
    u.uSlot.value = swaps > 0 ? Math.floor(at.frame * swaps / at.frames) : 0;
    this.draw(this.jpegRowsInverse, output);
  }

  /**
   * At the start of a frame: a JPEG target more than twice what the last frame needed of it shrinks to that need.
   * The new frame grows it again only if it needs more.
   */
  private shrinkJpeg(): void {
    const targets = this.jpegTargets;
    if (targets) [...targets.grid, targets.columns].forEach((rt, i) => {
      const [w, h] = this.jpegNeed[i];
      if (w > 0 && h > 0 && w * h < rt.width * rt.height / 2) { rt.setSize(w, h); this.jpegReallocations++; }
    });
    this.jpegNeed = [[0, 0], [0, 0], [0, 0]];
  }

  private releaseJpeg(): void {
    if (this.jpegTargets) { for (const rt of [...this.jpegTargets.grid, this.jpegTargets.columns]) rt.dispose(); this.jpegTargets = null; }
    for (const program of [this.jpegRows, this.jpegColumns, this.jpegColumnsInverse, this.jpegRowsInverse]) {
      for (const key of ['uSource', 'uGrid', 'uTerms', 'uColumns']) if (program.uniforms[key]) program.uniforms[key].value = null;
    }
  }

  /** Light spilling off a lit screen, onto a target each screen keeps. */
  private spill(of: 'crt' | 'tiles' | 'cloud' | 'neon', source: THREE.Texture, amount: number, size: number, width: number, height: number): THREE.Texture {
    if (amount <= 0) return source;
    return (this.halos[of] ??= new HaloPass()).render(source, amount, size, width, height, (program, output) => this.draw(program, output), this.tiling);
  }

  /** A character set's glyphs as edge distances, one channel, built once and kept until the tile targets go. */
  private glyphTexture(glyphs: string): { texture: THREE.DataTexture; count: number; columns: number } {
    let entry = this.glyphTextures.get(glyphs);
    if (!entry) {
      const atlas = buildGlyphAtlas(glyphs, GLYPH_PX);
      // Half floats, which every WebGL2 device filters; the distances need far less precision than they give.
      const texture = new THREE.DataTexture(Uint16Array.from(atlas.field, v => THREE.DataUtils.toHalfFloat(v)), atlas.width, atlas.height, THREE.RedFormat, THREE.HalfFloatType);
      texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = false;
      texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping; texture.needsUpdate = true;
      entry = { texture, count: Array.from(glyphs).length, columns: atlas.columns };
      this.glyphTextures.set(glyphs, entry);
    }
    return entry;
  }

  private releaseGlyphs(): void {
    for (const entry of this.glyphTextures.values()) entry.texture.dispose();
    this.glyphTextures.clear(); this.tile.uniforms.uGlyphs.value = null;
  }

  private glowPasses() { return this.glow ??= { bright: lightTarget(true), pyramid: new BloomPyramid(), streak: new StreakBlur() }; }

  /**
   * Glow finish: blurs the bright light of the layer's finished source for the
   * composite pass. It reads the source after Feedback and Time displacement
   * and writes only to its own targets, so it never enters the echo history.
   */
  private bindGlow(original: Layer, layer: Layer, source: THREE.Texture, width: number, height: number): void {
    const u = this.composite.uniforms, amount = number(layer, 'glowMix', 0);
    const on = glowActive(original) && amount > 0;
    u.uGlowOn.value = Number(on);
    if (!on) { BLOOM_HEIGHTS.forEach((_, i) => { u[`uGlowLevel${i}`].value = this.fallback; }); u.uGlowStreakMap.value = this.fallback; return; }
    const { bright, pyramid, streak } = this.glowPasses(), w = Math.ceil(width / 2), h = Math.ceil(height / 2);
    if (bright.width !== w || bright.height !== h) bright.setSize(w, h);
    setWrap(bright, this.tiling);
    this.glowBright.uniforms.uSource.value = source;
    this.glowBright.uniforms.uThreshold.value = number(layer, 'glowThreshold', .5);
    this.draw(this.glowBright, bright);
    pyramid.render(bright.texture, width, height, (m, t) => this.draw(m, t), this.tiling).forEach((level, i) => { u[`uGlowLevel${i}`].value = level; });
    bloomChannelWeights(amount, number(layer, 'glowSize', .5), number(layer, 'glowSpread', 0)).forEach((c, i) => (u.uGlowChannels.value[i] as THREE.Vector3).set(c[0], c[1], c[2]));
    // Streaks stretch the same bright light; Cross also runs across, at right angles.
    if (number(layer, 'glowStreak', 0) > 0) {
      const cross = Math.round(number(layer, 'glowStreakShape', 0)) >= 1;
      u.uGlowStreakMap.value = streak.render(bright.texture, width, height, number(layer, 'glowStreakAngle', 0), cross, (m, t) => this.draw(m, t), this.tiling);
    } else u.uGlowStreakMap.value = this.fallback;
    const tint = Math.round(number(layer, 'glowTint', 0));
    if (tint >= 1) (u.uGlowColour.value as THREE.Color).set(layer.palette[tint - 1] ?? DEFAULT_PALETTE[tint - 1]);
  }

  /**
   * Print screen finish: the screen is drawn inside the composite pass, so it
   * needs no targets of its own and never enters the echo history. Its
   * geometry is in frame units, the same at every render size.
   */
  private bindPrint(original: Layer, layer: Layer, loopPhase: number, frames: number): void {
    const u = this.composite.uniforms, on = printActive(original) && number(layer, 'printMix', 0) > 0;
    u.uPrintOn.value = Number(on);
    if (!on) return;
    loopPhase = clocked(layer, 'print', loopPhase);
    const screen = printUniforms(layer, loopPhase);
    u.uPrintCells.value = screen.cells; u.uPrintAngles.value = screen.angles; u.uPrintOffset.value = screen.scroll;
    // Shimmer moves the threshold pattern by whole cells once per loop frame.
    (u.uPrintShift.value as THREE.Vector2).fromArray(printShimmerShift(layer, loopPhase, frames));
    // Retro palettes are sRGB hex, dark to light; Color.set converts them to the linear light the composite works in.
    const colours = retroColours(number(layer, 'printRetro', 0));
    const slots = u.uPrintRetroColours.value as THREE.Color[];
    for (let i = 0; i < slots.length; i++) slots[i].set(colours[Math.min(i, colours.length - 1)]);
    u.uPrintRetroCount.value = colours.length;
  }

  private sourcePhase(original: Layer, wrapped: number, duration: number): number {
    return original.kind === 'super8' ? super8Clock(wrapped, duration, original.params.filmFps).phase : wrapped;
  }

  /** The layer's own source at a loop phase, with its animation evaluated there. */
  private plainSource(original: Layer, phase: number, duration: number): THREE.Texture {
    const sourcePhase = this.sourcePhase(original, phase, duration);
    // Drawn at many phases a frame, so not on the clock's one instant: the clock's real loop only (Rings' cap).
    return this.drawSource(evaluateLayer(original, sourcePhase), original.kind === 'super8' ? phase : sourcePhase, original, duration, undefined, this.frameSignals, undefined, { loop: this.frameLoop });
  }

  /**
   * Time displacement: the source at evenly spaced earlier phases, stitched by
   * the delay map. Each slice is a fresh evaluation of the looping source, so
   * there is no history to keep and the loop closes exactly.
   */
  private slitSource(original: Layer, phase: number, total: number, duration: number): THREE.Texture {
    // Time displacement draws the layer once per slice, twelve times a frame by
    // default, and the cost is almost all pixels. The live preview therefore
    // draws the slices smaller and lets the compositor scale the result up:
    // half size for a few slices, down to a quarter for many, so all the
    // slices together cost about as much as one and a half full frames.
    // Exports draw every slice at full size.
    if (this.exporting) return this.slices(original, phase, total, duration);
    const width = this.width, height = this.height, source = this.source;
    const scale = previewSliceScale(sliceSourceRenders(evaluateLayer(original, phase)));
    // Solid geometry keeps its edge smoothing; shaders smooth their own edges.
    const solid = original.kind === 'sculpture' || original.kind === 'relief', depth = SOLID_KINDS.has(original.kind);
    let stand = solid ? this.sliceSourceSmooth : this.sliceSource;
    if (!stand || depth && !stand.depthBuffer) {
      stand?.dispose(); stand = target(depth);
      if (solid) { stand.samples = this.samples; this.sliceSourceSmooth = stand; } else this.sliceSource = stand;
    }
    this.width = Math.max(1, Math.round(width * scale)); this.height = Math.max(1, Math.round(height * scale));
    if (stand.width !== this.width || stand.height !== this.height) stand.setSize(this.width, this.height);
    this.source = stand;
    try { return this.slices(original, phase, total, duration); }
    finally { this.width = width; this.height = height; this.source = source; }
  }

  private slices(original: Layer, phase: number, total: number, duration: number): THREE.Texture {
    const layer = evaluateLayer(original, phase), p = layer.params;
    if (!this.slitTargets) this.slitTargets = [target(), target()];
    for (const rt of this.slitTargets) if (rt.width !== this.width || rt.height !== this.height) rt.setSize(this.width, this.height);
    if (timeMode(p.slitMode) > 0) {
      // These modes keep single pixels from any slice, so a stray edge line would persist.
      this.image.uniforms.uExactEdge.value = 1;
      try { return this.statSlices(original, phase, total, duration); }
      finally { this.image.uniforms.uExactEdge.value = 0; }
    }
    let [accum, next] = this.slitTargets;
    this.clearTarget(accum);
    const delays = sliceDelays(layer), u = this.slit.uniforms;
    u.uCount.value = delays.length; u.uSmooth.value = p.slitSmooth ?? 0;
    u.uShape.value = p.slitShape ?? 0; u.uBlocks.value = p.slitBlocks ?? 8;
    u.uScroll.value = (((p.slitScroll ?? 0) * phase / TAU) % 1 + 1) % 1;
    u.uAspect.value = this.width / this.height; u.uReverse.value = Number((p.slitShift ?? 0) < 0);
    u.uSeed.value = (p.seed ?? 0) % 1000;
    const warp = sliceWarpScale(p.slitShift ?? 0);
    u.uTwist.value = (p.slitTwist ?? 0) * warp; u.uZoom.value = (p.slitZoom ?? 0) * warp;
    const chroma = Math.max(0, p.slitChroma ?? 0);
    u.uChroma.value = chroma;
    const shape = p.slitShape ?? 0;
    if (shape >= 4.5 && shape < 5.5) u.uDriver.value = this.slitDriver(original, phase, duration);
    let lagTargets: { bound: THREE.WebGLRenderTarget; lag: THREE.WebGLRenderTarget } | null = null;
    if (chroma > 0) {
      lagTargets = { bound: this.slitBoundTarget ??= target(), lag: this.slitLagTarget ??= target() };
      for (const rt of [lagTargets.bound, lagTargets.lag]) {
        if (rt.width !== this.width || rt.height !== this.height) rt.setSize(this.width, this.height);
        this.clearTarget(rt);
      }
      u.uBound.value = lagTargets.bound.texture; u.uLag.value = lagTargets.lag.texture;
    }
    const direction = p.slitDirection ?? 0;
    delays.forEach((delay, index) => {
      u.uSource.value = this.plainSource(original, slicePhase(phase, delay, total, direction), duration);
      u.uAccum.value = accum.texture; u.uIndex.value = index;
      if (lagTargets) {
        this.drawOnto(this.slitBound, lagTargets.bound);
        this.drawOnto(this.slitLag, lagTargets.lag);
      }
      this.draw(this.slit, next);
      [accum, next] = [next, accum];
    });
    this.slitTargets = [accum, next];
    return accum.texture;
  }

  /**
   * Echo, Median, Darkest and Brightest: the slices combined per channel. These
   * modes ignore the delay map, Twist, Zoom and Colour lag.
   */
  private statSlices(original: Layer, phase: number, total: number, duration: number): THREE.Texture {
    const evaluated = evaluateLayer(original, phase), mode = timeMode(evaluated.params.slitMode);
    const p: Record<string, number> = { ...evaluated.params, slitMode: mode };
    const delays = sliceDelays({ params: p }), count = delays.length, direction = p.slitDirection ?? 0;
    const channels = channelSliceCounts(count, p.slitReach ?? 1);
    const bounded = channels[0] !== count || channels[1] !== count;
    const sliceAt = (delay: number) => this.plainSource(original, slicePhase(phase, delay, total, direction), duration);
    if (mode === TIME_MEDIAN) {
      const size = this.medianPlan;
      if (!size) throw new Error('Median has no size for this frame.');
      let layers = this.medianTarget;
      if (!layers) {
        layers = new THREE.WebGLArrayRenderTarget(size.width, size.height, size.depth, {
          type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
          minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
        });
        layers.texture.colorSpace = THREE.LinearSRGBColorSpace;
        this.medianTarget = layers;
      } else if (layers.width !== size.width || layers.height !== size.height || layers.depth !== size.depth) layers.setSize(size.width, size.height, size.depth);
      setWrap(layers, this.tiling);
      // A shorter layer fills a corner pixel for pixel; one above the budget fills it all, scaled.
      const fillWidth = Math.min(this.width, layers.width), fillHeight = Math.min(this.height, layers.height);
      layers.viewport.set(0, 0, fillWidth, fillHeight);
      delays.forEach((delay, index) => {
        this.copy.uniforms.uImage.value = sliceAt(delay);
        this.quad.material = this.copy;
        this.renderer.setRenderTarget(layers, index);
        this.renderer.render(this.quadScene, this.quadCamera);
      });
      const u = this.timeMedian.uniforms;
      u.uLayers.value = layers.texture; u.uCount.value = count; u.uBounded.value = Number(bounded);
      (u.uFill.value as THREE.Vector2).set(fillWidth / layers.width, fillHeight / layers.height);
      (u.uChannels.value as THREE.Vector3).fromArray(channels);
      const output = this.slitTargets![0];
      this.draw(this.timeMedian, output);
      return output.texture;
    }
    let [accum, next] = this.slitTargets!;
    this.clearTarget(accum);
    const u = this.timeGather.uniforms, decay = p.slitDecay ?? .7;
    const alphaWeights = echoWeights(count, decay), weights = channels.map(n => echoWeights(n, decay));
    u.uMode.value = mode; u.uBounded.value = Number(bounded);
    let extra: { bound: THREE.WebGLRenderTarget; light: THREE.WebGLRenderTarget } | null = null;
    if (bounded) {
      extra = { bound: this.statBoundTarget ??= target(), light: this.statLightTarget ??= target() };
      for (const rt of [extra.bound, extra.light]) {
        if (rt.width !== this.width || rt.height !== this.height) rt.setSize(this.width, this.height);
        this.clearTarget(rt);
      }
      u.uBoundMap.value = extra.bound.texture; u.uLightMap.value = extra.light.texture;
      this.timeLight.blendEquation = mode === TIME_ECHO ? THREE.AddEquation : THREE.MaxEquation;
    }
    delays.forEach((delay, index) => {
      u.uSource.value = sliceAt(delay); u.uAccum.value = accum.texture;
      u.uFirst.value = Number(index === 0); u.uLast.value = Number(index === count - 1);
      u.uAlphaWeight.value = alphaWeights[index];
      (u.uKeep.value as THREE.Vector3).set(Number(index < channels[0]), Number(index < channels[1]), Number(index < channels[2]));
      (u.uWeights.value as THREE.Vector3).set(weights[0][index] ?? 0, weights[1][index] ?? 0, weights[2][index] ?? 0);
      if (extra) {
        this.drawOnto(this.timeBound, extra.bound);
        this.drawOnto(this.timeLight, extra.light);
      }
      this.draw(this.timeGather, next);
      [accum, next] = [next, accum];
    });
    this.slitTargets = [accum, next];
    return accum.texture;
  }

  /** The current frame at half the slice size, which the Brightness map reads its delay from. */
  private slitDriver(original: Layer, phase: number, duration: number): THREE.Texture {
    const driver = this.slitDriverTarget ??= target();
    const width = Math.max(1, Math.round(this.width / 2)), height = Math.max(1, Math.round(this.height / 2));
    if (driver.width !== width || driver.height !== height) driver.setSize(width, height);
    // plainSource reuses its target for every slice, so the frame is copied out.
    this.copy.uniforms.uImage.value = this.plainSource(original, phase, duration);
    this.draw(this.copy, driver);
    return driver.texture;
  }

  /** One feedback step: the source at `phase` over the faded, transformed echo in `from`. */
  private feedbackStep(original: Layer, phase: number, total: number, duration: number, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void {
    const layer = evaluateLayer(original, this.sourcePhase(original, phase, duration));
    this.feedbackHistory = from.texture;
    let source: THREE.Texture;
    try { source = slitActive(original) ? this.slitSource(original, phase, total, duration) : this.plainSource(original, phase, duration); }
    finally { this.feedbackHistory = null; }
    const p = echoSettings(layer, phase), u = this.feedback.uniforms;
    u.uSource.value = source; u.uPrevious.value = from.texture;
    u.uAspect.value = this.width / this.height;
    u.uZoom.value = p.echoZoom ?? 1;
    u.uRotate.value = (p.echoRotate ?? 0) * Math.PI / 180;
    (u.uDrift.value as THREE.Vector2).set(p.echoDriftX ?? 0, p.echoDriftY ?? 0);
    // A source that folded its own echo already holds the previous frame.
    u.uFade.value = echoAppliedInSource(layer) ? 0 : echoFade(p);
    u.uHue.value = (p.echoHue ?? 0) * Math.PI / 180;
    u.uWarp.value = p.echoMelt ?? 0;
    u.uMode.value = p.echoBlend ?? 0;
    u.uHole.value = p.echoFrame ?? 0;
    u.uWindow.value = p.echoWindow ?? 0; u.uCut.value = Math.min(1, (p.echo ?? 0) * 10);
    (u.uCentre.value as THREE.Vector2).set(p.echoCentreX ?? 0, p.echoCentreY ?? 0);
    (u.uTilt.value as THREE.Vector2).set(p.echoTiltX ?? 0, p.echoTiltY ?? 0);
    u.uLens.value = p.echoLens ?? 0; u.uRound.value = p.echoRound ?? 0; u.uSquare.value = p.echoSquare ?? 0;
    u.uStreak.value = p.echoStreak ?? 0; u.uStreakAxis.value = p.echoStreakAxis ?? 0;
    u.uBlock.value = p.echoBlock ?? 0; u.uSlip.value = p.echoSlip ?? 0; u.uCrush.value = p.echoCrush ?? 0; u.uEdge.value = p.echoEdge ?? 0;
    u.uKeep.value = p.echoKeep ?? 0; u.uEvents.value = p.echoEvents ?? 0; u.uColourDrift.value = p.echoColourDrift ?? 0;
    u.uPunch.value = p.echoPunch ?? 0; u.uPixel.value = p.echoPixel ?? 0;
    (u.uTexels.value as THREE.Vector2).set(this.width, this.height);
    // Hashes key on the loop frame, so warm-ups replay identical glitches.
    u.uFrame.value = frameAtPhase(phase, total);
    this.draw(this.feedback, to);
    if (!moshActive(original)) return;
    const frame = frameAtPhase(phase, total), at = { frame, total, ...moshKey(frame, total, number(layer, 'moshKeys', 4)) }, jump = number(layer, 'moshJump', 0) % 1;
    // A run can start from another moment of the loop: that moment's plain picture, drawn once here.
    (this.mosh ??= new DatamoshPass()).step(from, to, layer.params, at, (mat, out) => this.draw(mat, out), this.copyInto,
      () => jump ? this.plainSource(original, phaseAtFrame(Math.round(frame + jump * total) % total, total), duration) : to.texture);
  }

  private readonly copyInto = (source: THREE.Texture, to: THREE.WebGLRenderTarget): void => {
    this.copy.uniforms.uImage.value = source;
    this.draw(this.copy, to);
    this.copy.uniforms.uImage.value = null;
  };

  private clearTarget(rt: THREE.WebGLRenderTarget): void {
    this.mosh?.forget(rt);
    this.renderer.setRenderTarget(rt); this.renderer.setClearColor(0, 0); this.renderer.clear();
  }

  /** Advances `current` through loop frames first..last, one step each. */
  private feedbackRun(original: Layer, state: FeedbackState, first: number, last: number, total: number, duration: number): void {
    for (let k = first; k <= last; k++) {
      this.feedbackStep(original, phaseAtFrame(((k % total) + total) % total, total), total, duration, state.current, state.next);
      [state.current, state.next] = [state.next, state.current];
      state.previousValid = true; state.depth++;
    }
  }

  /**
   * The layer's feedback output at loop frame `phase`.
   *
   * Exports: consecutive frames cost one step; anything else, or a history not
   * built in full with these settings, warms up from black until the missing
   * history is below half-float precision.
   *
   * Preview: edits work like a live feedback rig. They apply from the next
   * step and older echoes age out, so a slider drag costs one step per frame.
   * A new size while playing keeps the trail, resampled.
   * While paused, the current frame is recomputed in one step from the stored
   * previous frame, and the exact history is rebuilt a few steps per frame in
   * the background (see needsRefresh), then swapped in.
   */
  private feedbackSource(original: Layer, phase: number, total: number, duration: number): THREE.Texture {
    const frame = frameAtPhase(phase, total);
    const key = layerKey(original);
    let state = this.feedbackStates.get(original.id);
    if (!state) {
      state = { total, key, frame: -1, current: target(), next: target(), previousValid: false, depth: 0, exact: false, settle: null, spare: null };
      this.feedbackStates.set(original.id, state);
    }
    const paused = !this.previewPlaying, resized = state.current.width !== this.width || state.current.height !== this.height;
    if (state.total !== total || resized && (paused || this.exactFeedback || state.frame < 0)) {
      state.total = total; state.frame = -1; state.previousValid = false; state.exact = false; state.settle = null;
      for (const rt of [state.current, state.next]) rt.setSize(this.width, this.height);
    } else if (resized) this.carryFeedback(state);
    // Animated feedback needs the longest memory it reaches during the loop.
    let full = 0;
    for (let k = 0; k < 16; k++) full = Math.max(full, historyFrames(echoSettings(evaluateLayer(original, k * TAU / 16), k * TAU / 16)));
    // Playing, a mosh simply starts from the picture it finds: only a trail needs a run-up.
    const previewWarmup = Math.min(full, PREVIEW_WARMUP), moshed = moshActive(original);
    // A moshed frame is all that has happened since its whole picture, which itself needs the echo behind it.
    if (moshed) full += moshKey(frame, total, number(original, 'moshKeys', 4)).since;
    const shown = () => moshed ? this.mosh!.texture(state.current) : state.current.texture;
    let warmed = false;
    const changed = key !== state.key;
    const distance = state.frame < 0 ? Infinity : (frame - state.frame + total) % total;
    const warmUp = (frames: number) => {
      this.clearTarget(state.current); state.depth = 0;
      this.feedbackRun(original, state, frame - frames, frame, total, duration);
      state.exact = frames >= full;
    };

    if (this.exactFeedback) {
      state.settle = null;
      if (!changed && state.exact && distance === 0) return shown();
      if (!changed && state.exact && distance === 1) this.feedbackRun(original, state, frame, frame, total, duration);
      else warmUp(full);
    } else if (distance === 0 && !changed) {
      // Pausing rebuilds any inexact history, even a long edited trail. A held live source keeps its long trail.
      if (!state.exact && (paused || (this.phaseHeld && state.depth < full)) && !state.settle) this.startSettle(state, key, frame, full);
    } else if (distance === 0) {
      if (state.previousValid) {
        this.feedbackStep(original, phaseAtFrame(frame, total), total, duration, state.next, state.current);
        state.exact = false;
      } else warmUp(previewWarmup);
      state.settle = null;
      if (paused) this.startSettle(state, key, frame, full);
    } else if (distance <= PREVIEW_STEP_LIMIT) {
      this.feedbackRun(original, state, frame - distance + 1, frame, total, duration);
      if (changed) state.exact = false;
      state.settle = null;
    } else if (!paused && this.liveLoop !== undefined && state.frame >= 0) {
      // On the wall the clock itself takes long strides (a loop locked to one beat) or steps back a little (a detected beat):
      // the trail goes on, with the newest frames of a stride or the one frame stepped back to. A restart says so (restartFeedback).
      this.feedbackRun(original, state, distance > total / 2 ? frame : frame - Math.max(1, previewWarmup) + 1, frame, total, duration);
      state.exact = false; state.settle = null;
    } else {
      warmUp(previewWarmup);
      if (paused && !state.exact) this.startSettle(state, key, frame, full);
      warmed = true;
    }
    state.key = key; state.frame = frame;
    // The frame that warmed up has done enough: the settle starts on the next, so a jump never costs both at once.
    if (!warmed) this.advanceSettle(original, state, key, frame, total, duration);
    return shown();
  }

  /** The composition starts again from the top: its next frame does not continue the trail it had. */
  restartFeedback(): void { for (const state of this.feedbackStates.values()) state.frame = -1; }

  /** Moves the history to targets of the new size. */
  private carryFeedback(state: FeedbackState): void {
    for (const which of ['current', 'next'] as const) {
      const old = state[which], moved = state[which] = target();
      moved.setSize(this.width, this.height);
      this.copy.uniforms.uImage.value = old.texture;
      this.draw(this.copy, moved);
      this.mosh?.carry(old, moved, this.copyInto);
      old.dispose();
    }
    this.copy.uniforms.uImage.value = null;
    state.exact = false; state.settle = null;
  }

  private startSettle(state: FeedbackState, key: string, frame: number, full: number): void {
    if (!state.spare) state.spare = [target(), target()];
    const [a, b] = state.spare;
    for (const rt of [a, b]) if (rt.width !== this.width || rt.height !== this.height) rt.setSize(this.width, this.height);
    this.clearTarget(a);
    state.settle = { key, frame, step: frame - full, a, b };
  }

  private advanceSettle(original: Layer, state: FeedbackState, key: string, frame: number, total: number, duration: number): void {
    const settle = state.settle;
    if (!settle) return;
    if (settle.key !== key || settle.frame !== frame) { state.settle = null; return; }
    const chunk = Math.max(1, Math.floor(SETTLE_CHUNK / stepCost(original)));
    for (let i = 0; i < chunk && settle.step <= frame; i++, settle.step++) {
      this.feedbackStep(original, phaseAtFrame(((settle.step % total) + total) % total, total), total, duration, settle.a, settle.b);
      [settle.a, settle.b] = [settle.b, settle.a];
    }
    if (settle.step <= frame) return;
    // Settled: `a` holds this frame and `b` the one before. Swap them in and
    // keep the old history's targets for the next settle.
    state.spare = [state.current, state.next];
    state.current = settle.a; state.next = settle.b;
    state.previousValid = true; state.depth = Infinity; state.exact = true; state.settle = null;
  }

  private beginFoldFrame(project: Project, now: number, signals?: Signals): void {
    if (this.foldProject !== project.id) {
      this.foldTransitions.clear();
      this.foldProject = project.id;
    }
    const beat = signals?.['tempo.beat'], phase = signals?.['tempo.phase'];
    const tempo = beat === undefined || phase === undefined ? null : beat + phase;
    for (const layer of project.layers) {
      if (!layer.visible || layer.opacity <= 0 || layer.kind !== 'surface' || layer.params.style !== SURFACE_FOLD) continue;
      const p = layer.params, shape = p.foldShape ?? 0;
      let transition = this.foldTransitions.get(layer.id);
      if (!transition) {
        transition = new FoldTransition(shape);
        this.foldTransitions.set(layer.id, transition);
      }
      this.foldFrames.set(layer.id, transition.update({
        shape, duration: p.foldMorphTime ?? .75, hold: p.foldMorphHold ?? 0,
        angle: p.foldMorphAngle ?? 0, nextBeat: !!p.foldMorphBeat,
      }, now, tempo));
    }
    for (const id of this.foldTransitions.keys()) if (!this.foldFrames.has(id)) this.foldTransitions.delete(id);
  }

  /** Keep a paused preview drawing while a morph or effect history is settling. */
  needsRefresh(): boolean {
    for (const transition of this.foldTransitions.values()) if (transition.pending) return true;
    for (const state of this.feedbackStates.values()) if (state.settle) return true;
    return (this.scope?.needsRefresh() ?? false) || (this.smokeClouds?.needsRefresh() ?? false);
  }

  private disposeFeedback(state: FeedbackState): void {
    for (const rt of [state.current, state.next, ...(state.spare ?? [])]) { this.mosh?.free(rt); rt.dispose(); }
  }

  /**
   * Frees what an effect holds once it has been idle for REST_MS. By the clock, as a paused preview draws no more frames.
   * Call every frame: `idle` is false while the effect is in use or holds nothing.
   */
  private rest(name: string, idle: boolean, release: () => void): void {
    if (!idle) { clearTimeout(this.resting.get(name)); this.resting.delete(name); }
    else if (!this.resting.has(name)) this.resting.set(name, setTimeout(() => { this.resting.delete(name); release(); }, REST_MS));
  }

  private releaseFeedback(project: Project): void {
    for (const [id, state] of this.feedbackStates) {
      const idle = !project.layers.some(layer => layer.id === id && layer.visible && feedbackActive(layer));
      // The trail does not outlive the effect, only its targets do.
      if (idle) { state.frame = -1; state.settle = null; }
      this.rest(`feedback:${id}`, idle, () => { const held = this.feedbackStates.get(id); if (held) this.disposeFeedback(held); this.feedbackStates.delete(id); });
    }
  }

  /** Frees the optional finish targets when no visible layer has used them for a while. */
  private releaseTimeTargets(project: Project): void {
    const needs = timeTargetNeeds(project.layers), slit = this.slit.uniforms, gather = this.timeGather.uniforms;
    const unused = (active: (layer: Layer) => boolean) => !project.layers.some(layer => layer.visible && active(layer));
    this.rest('median', !needs.median && !!this.medianTarget, () => { this.medianTarget?.dispose(); this.medianTarget = null; this.timeMedian.uniforms.uLayers.value = null; });
    this.rest('statBound', !needs.statBound && !!this.statBoundTarget, () => {
      this.statBoundTarget?.dispose(); this.statBoundTarget = null; gather.uBoundMap.value = this.fallback;
      this.statLightTarget?.dispose(); this.statLightTarget = null; gather.uLightMap.value = this.fallback;
    });
    this.rest('colourLag', !needs.colourLag && !!this.slitBoundTarget, () => {
      this.slitBoundTarget?.dispose(); this.slitBoundTarget = null; slit.uBound.value = this.fallback;
      this.slitLagTarget?.dispose(); this.slitLagTarget = null; slit.uLag.value = this.fallback;
    });
    this.rest('driver', !needs.driver && !!this.slitDriverTarget, () => { this.slitDriverTarget?.dispose(); this.slitDriverTarget = null; slit.uDriver.value = this.fallback; });
    this.rest('lens', !!this.lensTarget && unused(lensActive), () => { this.lensTarget?.dispose(); this.lensTarget = null; });
    this.rest('warp', !!this.warpTarget && unused(warpActive), () => this.releaseWarp());
    this.rest('chain', !!this.chainTargets && unused(layer => !!effectRuns(layer)), () => this.releaseChain());
    this.rest('tiles', !!(this.tileTarget || this.tileCells) && unused(tilesActive), () => {
      this.tileTarget?.dispose(); this.tileTarget = null; this.tileCells?.dispose(); this.tileCells = null; this.releaseGlyphs();
      this.halos.tiles?.release();
      this.tile.uniforms.uSource.value = this.tile.uniforms.uCells.value = this.cellColour.uniforms.uSource.value = null;
    });
    this.rest('signal', !!this.signalTargets && unused(signalActive), () => {
      for (const output of this.signalTargets ?? []) output.dispose();
      this.halos.crt?.release();
      this.signalTargets = null; this.vhs.uniforms.uSource.value = this.drop.uniforms.uSource.value = this.crt.uniforms.uSource.value = this.databend.uniforms.uSource.value = null;
      this.releaseJpeg();
    });
    for (const id of this.strataHolds.keys()) if (!project.layers.some(layer => layer.id === id)) this.strataHolds.delete(id);
    this.rest('depth', !!(this.depth || this.neon) && unused(depthActive), () => {
      this.depth?.release(); this.neon?.release();
      this.halos.cloud?.release(); this.halos.neon?.release();
    });
    for (const e of EXTRAS) this.rest(`extra:${e.id}`, !!this.extras[e.id] && unused(layer => extraActive(layer, e.id)), () => this.extras[e.id]?.release());
    this.rest('strata', !!this.strata && unused(strataActive), () => this.strata?.release());
    this.rest('sort', !!this.sortTargets && unused(sortActive), () => this.releaseSort());
    this.rest('solid', !!this.solid && unused(drawsSolid), () => { this.solid?.dispose(); this.solid = null; });
  }

  /**
   * Live output only: the time between the last two drawn frames, in ms, for Meridian's quality governor. Slow frames that last
   * give up bloom, then the tear, then small marks; calm ones bring them back. Exports ignore it.
   */
  paceMeridian(frameMs: number): void { this.meridianGovernor.update(frameMs); }

  /** What the governor allows Meridian now. `reduced` is shown to the operator as Quality reduced. */
  meridianQuality(): Readonly<MeridianQuality> { return this.meridianGovernor.quality; }

  /** A Meridian layer left the composition: its clocks and pictures go too. Allocates only when the layers change. */
  private forgetRemovedMeridian(project: Project): void {
    let n = 0, same = true;
    for (let i = 0; i < project.layers.length; i++) if (project.layers[i].kind === 'meridian') { if (this.meridianIds[n] !== project.layers[i].id) same = false; n++; }
    if (same && n === this.meridianIds.length) return;
    this.meridianIds = project.layers.filter(l => l.kind === 'meridian').map(l => l.id);
    this.meridian?.forgetLayers(new Set(this.meridianIds));
  }

  /** For the scripted checks and the soak: how many per-layer Meridian records this renderer holds. */
  meridianRecords(): number { return this.meridian?.layerRecords() ?? 0; }

  /** For the scripted checks: the Conductor and moves of this renderer's Evolve. */
  meridianReport(): ReturnType<MeridianRenderer['performanceReport']> | null { return this.meridian?.performanceReport() ?? null; }

  /** A project was loaded: linked Meridian moves from the last one end here. */
  resetOrbitalPlayback(): void { this.orbital?.reset(); }

  resetMeridianPerformance(): void { this.meridian?.resetPerformance(); }

  /**
   * What Meridian hears on the next drawn frame, from Map: the same signals and rule as the Studio preview, with the time since
   * this source last drew, which stands still under Freeze, and the wall's Output guard. Allocates nothing, and is not part of the composition.
   */
  setPerformanceSignals(signals: Readonly<Record<string, number>>, dt: number, guard: boolean): void {
    const external = signals['tempo.external'] === 1;
    this.meridianRuntime.signals = external || signals['audio.level'] !== undefined ? signals : undefined;
    this.meridianRuntime.externalTempo = external;
    this.meridianRuntime.dt = dt;
    this.meridianRuntime.guard = guard;
    this.performanceSet = true;
  }

  /** Where a layer's own link has moved this setting on the last frame drawn; undefined when none does. */
  linkedValue(layerId: string, key: string): number | undefined { return this.layerLinks.value(layerId, key); }

  render(project: Project, phase: number, width?: number, height?: number, sound?: StudioSound, playing = true, orbitalClock?: OrbitalClock): void {
    this.drawFrame(true, project, phase, width, height, sound, playing, orbitalClock);
  }
  /** The frame `render` shows, left on the graphics card as linear light with straight alpha: a deck of the mixer, in its `shared` context. */
  picture(project: Project, phase: number, width: number, height: number, sound: StudioSound | undefined, playing: boolean, orbitalClock?: OrbitalClock): THREE.Texture {
    this.drawFrame(false, project, phase, width, height, sound, playing, orbitalClock);
    return this.shownPicture;
  }
  private drawFrame(show: boolean, project: Project, phase: number, width?: number, height?: number, sound?: StudioSound, playing = true, orbitalClock?: OrbitalClock): void {
    if (this.exporting) return;
    this.previewPlaying = playing;
    this.phaseHeld = phase === this.lastPhase; this.lastPhase = phase;
    const audio = sound?.tempoOnly ? undefined : sound;
    // With the tempo source on the detected beat and no sound, the tempo clock is only a default: Meridian stays on its own.
    if (this.performanceSet) this.performanceSet = false;
    else {
      this.meridianRuntime.signals = audio && (audio.externalTempo || audio.signals['audio.level'] !== undefined) ? audio.signals : undefined;
      this.meridianRuntime.externalTempo = audio?.externalTempo === true;
      this.meridianRuntime.dt = undefined;
      this.meridianRuntime.guard = undefined;
    }
    const w = width ?? Math.max(1, Math.round(this.canvas.clientWidth || this.canvas.width || 960));
    const h = height ?? Math.max(1, Math.round(this.canvas.clientHeight || this.canvas.height || 540));
    if (audio && project.layers.some(usesEmberSmokeAudio)) this.emberAudio ??= new EmberSmokeAudio();
    else this.emberAudio = undefined;
    // Kept while paused, so the picture holds instead of falling back to the built-in rhythm.
    if (sound && project.layers.some(usesTunnelAudio)) this.tunnelAudio ??= new TunnelAudio();
    else this.tunnelAudio = undefined;
    const tileSound = playing && audio && project.layers.some(usesTileLightAudio) ? audio : undefined;
    if (tileSound) this.tileLightAudio ??= new TileLightAudio();
    else this.tileLightAudio = undefined;
    this.gate.check();
    const state = this.gate.on ? this.drawState() : null;
    this.turn.gate = this.gate;
    try {
      const smoke = audio ? this.emberAudio?.advance(audio.signals, audio.now) : undefined;
      const driven = this.carry.apply(this.layerLinks.apply(project, sound?.signals, sound?.now ?? performance.now(), phase, !playing), phase, sound?.now ?? performance.now(), playing);
      this.beginFoldFrame(driven, sound?.now ?? performance.now(), sound?.signals);
      const tileSignals = tileSound ? this.tileLightAudio?.advance(tileSound.signals, tileSound.now) : undefined;
      this.instruments.tunnelSound = audio ? this.tunnelAudio?.advance(audio.signals, audio.now) : this.tunnelAudio;
      this.liveLoop = sound?.loop === undefined ? undefined : sound.loop;
      const asked = sound?.asked ?? project, stepped = this.beforeStep(asked, w, h, playing);
      this.renderFrame(this.holdUnbuilt(driven, phase), phase, w, h, smoke, tileSignals, orbitalClock);
      this.afterStep(asked, stepped, sound?.now ?? performance.now(), playing);
      this.liveLoop = undefined;
      if (show) {
        // Resizing a canvas, even to the size it already has, resets it and re-allocates its drawing buffer:
        // only when the size changes.
        const canvasSize = this.renderer.getSize(this.canvasSize);
        if (canvasSize.x !== w || canvasSize.y !== h) this.renderer.setSize(w, h, false);
        this.display.uniforms.uImage.value = this.shownPicture;
        this.draw(this.display, null);
      }
      // The look being replaced can go on drawing while the new one prepares: only the new one's first whole frame ends the hold.
      if (this.holdFor === null || this.preparedRevision >= this.holdFor) { this.gate.close(); this.holdFor = null; }
    } catch (error) {
      if (state && error instanceof ProgramsCompiling) this.abandon(state);
      throw error;
    } finally {
      if (this.shared) this.turn.gate = null;
      this.instruments.tunnelSound = undefined;
      this.foldFrames.clear();
    }
  }

  private shownPicture: THREE.Texture = this.linearOutput.texture;
  /** Called before a frame is drawn over the last one: whether a setting that goes in steps was changed since, with the last picture kept. */
  private beforeStep(project: Project, width: number, height: number, playing: boolean): boolean {
    if (width !== this.width || height !== this.height) { this.stepFrom = null; this.stepAge = Infinity; }
    if (!playing || !this.stepFrom || !steppedBetween(this.stepFrom, project)) return false;
    this.fadePair ??= [target(), target()];
    for (const rt of this.fadePair) if (rt.width !== width || rt.height !== height) rt.setSize(width, height);
    // Mid-fade the picture shown last is the blend.
    if (this.stepAge >= STEP_FADE_MS) this.copyInto(this.linearOutput.texture, this.fadePair[0]); else this.fadePair.reverse();
    return true;
  }
  /** Then, with the frame drawn: `shownPicture` is it, or the last picture shown on its way to it. */
  private afterStep(project: Project, stepped: boolean, now: number, playing: boolean): void {
    // A frame that took long, as the first of a new shape may, does not use the fade up.
    const passed = Math.max(0, Math.min(50, now - this.stepNow));
    this.stepNow = now; this.stepFrom = playing ? project : null;
    if (stepped) this.stepAge = 0; else if (!playing) this.stepAge = Infinity;
    this.shownPicture = this.linearOutput.texture;
    if (this.stepAge >= STEP_FADE_MS || !this.fadePair) return;
    this.stepAge += passed;
    if (this.stepAge >= STEP_FADE_MS) return;
    const [old, shown] = this.fadePair, u = this.stepFade.uniforms;
    u.uFrom.value = old.texture; u.uMix.value = 1 - stepLeft(this.stepAge);
    this.draw(this.stepFade, shown); this.shownPicture = shown.texture;
  }

  /**
   * The effects of `project`'s one layer on a picture made elsewhere, drawn in the `shared` context (Camera). `phase` runs round
   * the project's loop by itself. Null while nothing is raised, or while the first programs build: show the picture as it is.
   * An effect that draws its source at another moment gets this moment's picture instead.
   * `grip`: the mixer's say in how strongly the effects hold the picture, after sound and motion have moved them.
   */
  treat(project: Project, picture: THREE.Texture, phase: number, width: number, height: number, sound: { signals: Signals; now: number }, grip?: (layer: Layer, heard: (link: Link) => number | undefined) => Layer): THREE.Texture | null {
    this.assertUsable();
    const layer = project.layers[0], linked = this.layerLinks.apply(project, sound.signals, sound.now, phase);
    const driven = grip ? { ...linked, layers: [grip(evaluateLayer(linked.layers[0], phase), link => this.layerLinks.heard(layer.id, link))] } : linked;
    if (this.treatState !== 'ready') {
      if (this.treatState === 'cold') {
        this.treatState = 'building';
        void this.compileAhead([this.outsideCopy, this.composite, this.finish]).then(() => { if (this.treatState === 'building') this.treatState = 'ready'; }, () => { this.treatState = 'cold'; });
      }
      return null;
    }
    if (this.warmFor !== project) for (const finish of this.finishes) if (finish.keys.some(key => (layer.params[key] ?? FINISH_DEFAULTS[key] ?? 0) !== (FINISH_DEFAULTS[key] ?? 0))) this.soon.add(finish);
    this.warmFinishes(project);
    // From the first frame an effect waits until it is built, even one that was on when the app opened.
    if (!this.shownFinishes.has(layer.id)) this.shownFinishes.set(layer.id, []);
    const held = this.holdUnbuilt(driven, phase), shown = evaluateLayer(held.layers[0], phase).params;
    if (!COMPOSITE_KEYS.some(key => (shown[key] ?? atRest(key)) !== atRest(key))) {
      this.treating = false; this.stepFrom = null; this.stepAge = Infinity; this.releaseFeedback(held); this.releaseTimeTargets(held);
      return null;
    }
    // Coming back after a rest, an old trail does not come back with it.
    if (!this.treating) { this.treating = true; this.restartFeedback(); }
    const state = this.drawState(), bound = this.renderer.getRenderTarget();
    this.previewPlaying = true; this.phaseHeld = false; this.liveLoop = project.duration;
    this.outside = picture; this.renderer.autoClear = true;
    try {
      const stepped = this.beforeStep(project, width, height, true);
      this.renderFrame(held, phase, width, height, undefined, sound.signals);
      this.afterStep(project, stepped, sound.now, true);
    }
    finally { this.outside = null; this.liveLoop = undefined; this.abandon(state); this.renderer.setRenderTarget(bound); }
    return this.shownPicture;
  }

  /**
   * Renders a finished frame at delivery size. With supersample > 1 the whole
   * composition is rendered at that integer multiple and resolved with a
   * Mitchell filter, which removes shader-edge aliasing and moiré that MSAA
   * cannot reach. Returns the delivery-size, straight-alpha linear target.
   */
  private renderOutput(project: Project, phase: number, width: number, height: number, supersample = 1): THREE.WebGLRenderTarget {
    if (![1, 2, 3].includes(supersample)) throw new Error('Supersampling must be 1×, 2× or 3×.');
    // There is no sound to follow here: linked settings are drawn as they are set.
    project = withoutLayerLinks(project); this.stepFrom = null; this.stepAge = Infinity;
    if (supersample === 1) { this.renderFrame(project, phase, width, height); return this.linearOutput; }
    const sourceWidth = width * supersample, sourceHeight = height * supersample;
    if (sourceWidth > this.maxTargetSize || sourceHeight > this.maxTargetSize) {
      throw new Error(`${supersample}× supersampling needs ${sourceWidth} × ${sourceHeight} pixels; this GPU allows ${this.maxTargetSize}. Choose a lower factor.`);
    }
    this.renderFrame(project, phase, sourceWidth, sourceHeight);
    if (this.resolved.width !== width || this.resolved.height !== height) this.resolved.setSize(width, height);
    const u = this.downsample.uniforms;
    u.uImage.value = this.linearOutput.texture;
    (u.uSourceSize.value as THREE.Vector2).set(sourceWidth, sourceHeight);
    u.uFactor.value = supersample;
    u.uWrap.value = Number(this.tiling);
    this.draw(this.downsample, this.resolved);
    return this.resolved;
  }

  async exportEXR(project: Project, phase: number, width: number, height: number, supersample = 1): Promise<Uint8Array> {
    if (this.exporting) throw new Error('Wait for the current frame export before requesting another.');
    this.exporting = true;
    try {
      await this.prepare(project);
      this.exactFeedback = true;
      const output = this.renderOutput(project, phase, width, height, supersample);
      return await new EXRExporter().parse(this.renderer, output, {
        type: THREE.HalfFloatType, compression: ZIP_COMPRESSION,
      });
    } finally { this.renderer.setRenderTarget(null); this.exporting = false; this.exactFeedback = false; }
  }

  async exportPNG(project: Project, phase: number, width: number, height: number, supersample = 1): Promise<Uint8Array> {
    if (this.exporting) throw new Error('Wait for the current frame export before requesting another.');
    this.exporting = true;
    try {
      await this.prepare(project);
      this.exactFeedback = true;
      const output = this.renderOutput(project, phase, width, height, supersample);
      if (this.byteOutput.width !== width || this.byteOutput.height !== height) this.byteOutput.setSize(width, height);
      this.display.uniforms.uImage.value = output.texture;
      this.draw(this.display, this.byteOutput);
      this.display.uniforms.uImage.value = this.linearOutput.texture;
      const pixels = new Uint8Array(width * height * 4);
      await this.renderer.readRenderTargetPixelsAsync(this.byteOutput, 0, 0, width, height, pixels);
      return await encodePNG(pixels, width, height);
    } finally { this.renderer.setRenderTarget(null); this.exporting = false; this.exactFeedback = false; }
  }

  getStats(): { drawCalls: number; triangles: number; textures: number } {
    return { drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      textures: this.renderer.info.memory.textures };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gate.close();
    for (const timer of this.resting.values()) clearTimeout(timer);
    this.resting.clear();
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    for (const asset of this.assets.values()) asset.texture.dispose();
    this.assets.clear();
    this.solid?.dispose(); this.solid = null;
    for (const rt of [this.flat, this.fractalPreview, this.accumA, this.accumB, this.linearOutput, this.byteOutput, this.resolved, ...(this.fadePair ?? [])]) rt.dispose();
    this.environment?.dispose();
    this.releaseOilTargets();
    this.graphicSource?.dispose(); this.graphicSource = null;
    this.patternFrame?.dispose(); this.patternFrame = null;
    this.super8Source?.dispose(); this.super8Source = null;
    this.belowCapture?.dispose(); this.belowCapture = null;
    for (const state of this.feedbackStates.values()) this.disposeFeedback(state);
    this.slitTargets?.forEach(rt => rt.dispose()); this.slitTargets = null;
    this.slitDriverTarget?.dispose(); this.slitDriverTarget = null;
    this.slitBoundTarget?.dispose(); this.slitBoundTarget = null;
    this.slitLagTarget?.dispose(); this.slitLagTarget = null;
    this.statBoundTarget?.dispose(); this.statBoundTarget = null;
    this.statLightTarget?.dispose(); this.statLightTarget = null;
    this.medianTarget?.dispose(); this.medianTarget = null;
    this.feedbackStates.clear();
    this.glow?.bright.dispose(); this.glow?.pyramid.dispose(); this.glow?.streak.dispose(); this.glow = null; this.glowBright.dispose();
    this.tiledSurface?.dispose(); this.tiledSurface = null;
    this.lensTarget?.dispose(); this.lensTarget = null; this.lens.dispose();
    this.releaseChain(); this.nothing.dispose(); this.releaseWarp(); for (const program of [this.warp, this.current, this.driver, this.driverBlur]) program.dispose();
    this.strata?.dispose(); this.strata = null;
    this.mosh?.dispose(); this.mosh = null;
    this.depth?.dispose(); this.depth = null;
    this.tileTarget?.dispose(); this.tileTarget = null; this.tileCells?.dispose(); this.tileCells = null; this.releaseGlyphs(); this.tile.dispose(); this.cellColour.dispose();
    for (const output of this.signalTargets ?? []) output.dispose();
    for (const halo of Object.values(this.halos)) halo?.dispose();
    this.neon?.dispose(); this.neon = null;
    for (const e of EXTRAS) { this.extras[e.id]?.dispose(); delete this.extras[e.id]; }
    this.signalTargets = null; this.vhs.dispose(); this.drop.dispose(); this.crt.dispose(); this.databend.dispose();
    this.releaseJpeg();
    for (const program of [this.jpegRows, this.jpegColumns, this.jpegColumnsInverse, this.jpegRowsInverse]) program.dispose();
    this.releaseSort();
    for (const program of [...this.sortMap, ...this.sortRun, ...this.sortSteps, ...this.sortBack]) program.dispose();
    this.graphics.dispose(); this.instruments.dispose();
    this.orbital?.dispose(); this.orbital = null;
    for (const mat of [this.super8, this.super8Projector, this.oilFields, this.oilPaint, this.oilLens, this.liquid, this.surface, this.fractal, this.copy, this.image, this.composite, this.finish, this.stepFade, this.display, this.downsample, this.feedback, this.slit, this.slitBound, this.slitLag, this.timeGather, this.timeBound, this.timeLight, this.timeMedian, this.sculptureMaterial, this.sculptureDepthMaterial]) mat.dispose();
    this.oilPattern.dispose();
    this.scope?.dispose(); this.scope = null;
    this.smokeClouds?.dispose(); this.smokeClouds = null;
    this.morphogen?.dispose(); this.morphogen = null; this.morphogenView?.dispose(); this.morphogenView = null;
    this.plainOver?.dispose(); this.plainOver = null;
    this.meridian?.dispose(); this.meridian = null;
    this.kaleidoscope?.dispose(); this.kaleidoscope = null;
    this.sliceSource?.dispose(); this.sliceSource = null;
    this.sliceSourceSmooth?.dispose(); this.sliceSourceSmooth = null;
    for (const texture of this.liquidLayouts.values()) texture.dispose();
    this.liquidLayouts.clear();
    this.sculptureGeometry.dispose(); this.sculptureTorusGeometry.dispose(); this.quadGeometry.dispose(); this.fallback.dispose(); this.printNoise.dispose(); this.filmThickness.dispose();
    this.foilGeometry?.dispose(); this.foilBackground.dispose(); this.sculptureBackdrop.dispose(); this.sculpture.dispose();
    this.keyLight.shadow.dispose();
    this.outsideCopy.dispose();
    if (!this.shared) this.renderer.dispose();
  }
}
