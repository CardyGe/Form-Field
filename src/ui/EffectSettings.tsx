/**
 * The settings of one effect, everything except its amount. The effects list (Create's side panel, Map, Camera) opens it in a
 * row; the rack shows the same thing as a device.
 */
import { Fragment } from 'react';
import { moves } from '../react/links';
import { TOON_KEYS, GLOW_KEYS, MOSH_KEYS, POP_KEYS, RASTER_KEYS, POINTS_KEYS, NEON_KEYS, RAY_KEYS } from '../core/finishing';
import { SLIT_MODES, SLIT_SHAPES, slitControlVisible } from '../rendering/slitscan';
import { LiquidSection, LumaWarpSection, MirrorSection, PolarSection, WarpSection } from './WarpSections';
import { CharactersSection, LedSection, TilesSection } from './TileSections';
import { RETRO_PALETTES } from '../rendering/tiles';
import { SortSection } from './SortSection';
import { DepthSection } from './DepthSection';
import { FinishParts } from './FinishParts';
import { StrataSection } from './StrataSection';
import { CrtSection, DatabendSection, DropoutSection, JpegSection, VhsSection } from './SignalSections';
import { ColourSplitSection, GradientMapSection, ColourBalanceSection, KeySection } from './ColourSections';
import { finishAmount, printControlShown, printDisabledOptions, type FinishEffect } from './finish-rack';
import type { ParameterDefinition } from '../shared/types';
import { ChoiceParameter, Parameter } from './LayerControls';
import type { FinishProps } from './FinishControls';

const SLIT_MODE_HELP = ['Each part of the frame lags by its own delay, set by the delay map.', 'Every slice is layered on top, the newest strongest, so motion leaves fading echoes.', 'Median keeps the middle value of the slices, so moving things drop out and still things stay.', 'Keeps the darkest value of the slices, so dark shapes leave trails.', 'Keeps the brightest value of the slices, so bright shapes leave trails.'];

const PRINT_CHOICES: Record<string, string[]> = {
  printType: ['Dots', 'Lines', 'Dither', 'Blue noise'],
  printDot: ['Round', 'Classic', 'Diamond', 'Square'],
  printMatrix: ['2×2', '4×4', '8×8'],
  printColour: ['Layer colour', 'Palette ink', 'RGB light', 'CMYK ink', 'Retro palette'],
  printRetro: RETRO_PALETTES.map(p => p.name),
  printArea: ['Everywhere', 'Edges only', 'Away from edges'],
};
const PRINT_GROUPS: [string, string[]][] = [
  ['Screen', ['printType', 'printSize', 'printAngle', 'printWave', 'printDot', 'printMatrix', 'printScroll', 'printShimmer']],
  ['Tone', ['printFloor', 'printCeiling', 'printMax', 'printGain', 'printSoft', 'printInvert']],
  ['Colour', ['printColour', 'printInk', 'printRetro', 'printPaper']],
  ['Area', ['printArea', 'printEdgeWidth', 'printEdgeSense', 'printEdgeFeather']],
];
function PrintScreenSection({ layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: FinishProps) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const row = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d || !printControlShown(layer, key)) return null;
    // Retro palette draws the Classic dot as Round, so that choice is not offered with it.
    if (PRINT_CHOICES[key]) return <ChoiceParameter key={key} label={d.label} name={d.label} options={PRINT_CHOICES[key]} value={layer.params[key] ?? d.default} disabled={readOnly?.(d) ?? false} disabledOptions={printDisabledOptions(layer, key)} onChange={n => set(key, n)} />;
    return <Parameter key={key} definition={d} value={layer.params[key] ?? d.default} animated={!!layer.modulations[key]} readOnly={readOnly?.(d) ?? false} onChange={n => set(key, n)} onAnimate={animate && d.step !== 1 ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  };
  return <FinishParts name="Print screen" parts={PRINT_GROUPS} row={row} />;
}

/** Feedback has the most settings, so they sit in four short parts under its amount. */
const FEEDBACK_PARTS: [string, string[]][] = [
  ['Move', ['echoZoom', 'echoRotate', 'echoDriftX', 'echoDriftY', 'echoCentreX', 'echoCentreY', 'echoTiltX', 'echoTiltY', 'echoLens']],
  ['Frame', ['echoFrame', 'echoWindow', 'echoRound', 'echoSquare', 'echoEdge']],
  ['Colour', ['echoHue', 'echoColourDrift', 'echoPunch', 'echoCrush', 'echoKeep', 'echoBlend']],
  ['Damage', ['echoMelt', 'echoStreak', 'echoStreakAxis', 'echoBlock', 'echoSlip', 'echoEvents', 'echoPixel']],
];

export type EffectSettingsProps = Omit<FinishProps, 'layerPanels' | 'head' | 'open' | 'onOpen'> & { item: FinishEffect };
export function EffectSettings({ item, layer, definitions, edit, animate, onStart, onEnd, extra, readOnly, hasLayerBelow, loopSeconds }: EffectSettingsProps) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const amount = finishAmount(item);
  // Settings that wait for the amount show at 0% too, so a look can be made ready before it is faded in.
  const shown = amount && !(layer.params[amount.key] ?? 0) && !moves(layer, amount.key) ? { ...layer, params: { ...layer.params, [amount.key]: amount.usual } } : layer;
  const defs = definitions.filter(d => d.key !== amount?.key), p = shown.params;
  /** One slider. Settings that choose among whole steps (step 1) have no wave. */
  const row = (d: ParameterDefinition, steps = false) => <Parameter key={d.key} definition={d} value={p[d.key] ?? d.default} animated={!!layer.modulations[d.key]} readOnly={readOnly?.(d) ?? false}
    onChange={n => set(d.key, n)} onAnimate={animate && !(steps && d.step === 1) ? () => animate(d.key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
  const choice = (label: string, options: string[], key: string) => { const d = defs.find(x => x.key === key); return <ChoiceParameter key={key} label={label} name={label} options={options} value={p[key] ?? 0} disabled={!!d && (readOnly?.(d) ?? false)} onChange={n => set(key, n)} />; };
  const own = (keys: string[], steps = false) => defs.filter(d => keys.includes(d.key)).map(d => row(d, steps));
  const sectionProps = { layer: shown, definitions: defs, edit, animate, onStart, onEnd, extra, readOnly, hasLayerBelow, loopSeconds };
  switch (item.id) {
    case 'colour': case 'tone': return own(item.keys);
    case 'balance': return <ColourBalanceSection {...sectionProps} />;
    case 'gradient': return <GradientMapSection {...sectionProps} />;
    case 'key': return <KeySection {...sectionProps} />;
    case 'split': return <ColourSplitSection {...sectionProps} />;
    case 'warp': return <WarpSection {...sectionProps} />;
    case 'liquid': return <LiquidSection {...sectionProps} />;
    case 'lumaWarp': return <LumaWarpSection {...sectionProps} />;
    case 'polar': return <PolarSection {...sectionProps} />;
    case 'mirror': return <MirrorSection {...sectionProps} />;
    case 'led': return <LedSection {...sectionProps} />;
    case 'chars': return <CharactersSection {...sectionProps} />;
    case 'tiles': return <TilesSection {...sectionProps} />;
    case 'print': return <PrintScreenSection {...sectionProps} />;
    case 'sort': return <SortSection {...sectionProps} />;
    case 'strata': return <StrataSection {...sectionProps} />;
    case 'pop': return <DepthSection {...sectionProps} keys={POP_KEYS} />;
    case 'raster': return <DepthSection {...sectionProps} keys={RASTER_KEYS} />;
    case 'cloud': return <DepthSection {...sectionProps} keys={POINTS_KEYS} />;
    case 'neon': return <DepthSection {...sectionProps} keys={NEON_KEYS} />;
    case 'rays': return <DepthSection {...sectionProps} keys={RAY_KEYS} />;
    case 'mosh': return own(MOSH_KEYS, true);
    case 'vhs': return <VhsSection {...sectionProps} />;
    case 'drop': return <DropoutSection {...sectionProps} />;
    case 'crt': return <CrtSection {...sectionProps} />;
    case 'jpeg': return <JpegSection {...sectionProps} />;
    case 'databend': return <DatabendSection {...sectionProps} />;
    case 'glow': { const streak = (p.glowStreak ?? 0) > 0 || moves(layer, 'glowStreak'); return <>{own(GLOW_KEYS.filter(key => key !== 'glowStreakShape' && (key !== 'glowStreakAngle' || streak)), true)}{streak && choice('Streak shape', ['Line', 'Cross'], 'glowStreakShape')}</>; }
    case 'flat': return own(TOON_KEYS.filter(key => key !== 'toonOutlineColor' || (p.toonOutline ?? 0) > 0), true);
    case 'time': {
      const slitChoice = (key: string, label: string, options: string[]) => slitControlVisible(shown, key) && choice(label, options, key);
      const slitRows = (keys: string[]) => own(keys.filter(key => slitControlVisible(shown, key)), true), mode = Math.round(p.slitMode ?? 0);
      return <>{slitRows(['slitSpan'])}
        {slitChoice('slitMode', 'Time mode', SLIT_MODES)}
        <p className="muted-text">{SLIT_MODE_HELP[mode] ?? SLIT_MODE_HELP[0]}</p>
        {slitChoice('slitDirection', 'Direction', ['Past', 'Future'])}
        {slitChoice('slitShape', 'Delay map', SLIT_SHAPES)}
        {slitRows(['slitSlices'])}
        {mode === 2 && <p className="muted-text">Median uses at most nine slices.</p>}
        {slitRows(['slitSmooth', 'slitBlocks', 'slitScroll', 'slitTwist', 'slitZoom', 'slitChroma', 'slitDecay', 'slitReach'])}</>;
    }
    case 'feedback': {
      const framed = (p.echoFrame ?? 0) > 0 || (p.echoWindow ?? 0) > 0;
      const feedbackRow = (key: string) => {
        if (key === 'echoBlend') return choice('Echo blend', ['Mix', 'Behind source', 'Brighter'], key);
        if (key === 'echoStreakAxis') return (p.echoStreak ?? 0) > 0 ? choice('Streak direction', ['Radial', 'Box'], key) : null;
        return framed || !['echoRound', 'echoSquare', 'echoEdge'].includes(key) ? own([key]) : null;
      };
      return <FinishParts name="Feedback" parts={FEEDBACK_PARTS} row={key => <Fragment key={key}>{feedbackRow(key)}</Fragment>} />;
    }
    default: return <DepthSection {...sectionProps} keys={item.keys} />;
  }
}
