import { TIMING_KEYS, TIMING_PARAMETERS } from './timing';
import { ACID_DRIP, CANDY, HOT_SIGNAL, LIME_VIOLET, NEON_STRATA, POP_PORTAL } from './palettes';
import type { ParameterDefinition } from '../shared/types';

export const GRAPHIC_FAMILIES = ['Pillars', 'Circle blooms', 'Packed tiles', 'Spiral forms', 'Circuit paths', 'Scales', 'Weave', 'Cut shapes', 'Petals'];
export const GRAPHIC_VARIANTS = [
  ['Wave', 'Uneven pillars', 'Lava columns', 'Fine bars', 'Warm curtains', 'Green tide'],
  ['Concentric halo', 'Orbital bloom', 'Counter-rotating fans'],
  ['Mosaic', 'Hollow frames', 'Nested contours', 'Travelling morph', 'Mint / Magenta', 'Cross Current', 'Glass Ripple'],
  ['Beaded spiral', 'Polygon tunnel', 'Woven vortex', 'Web rosette', 'Line interference', 'Coiling ribbon', 'Particle rays', 'Disc mandala', 'Monochrome vortex'],
  ['Circuit worms', 'Directional channels', 'Mirrored carpet', 'Radial core'],
  ['Round scales', 'Feathers', 'Hills'],
  ['Plain weave', 'Twill', 'Basket'],
  ['Quarter circles', 'Half moons', 'Triangles', 'Mixed shapes', 'Arches', 'Leaves'],
  ['Round petals', 'Pointed petals', 'Blades'],
];
/** What the shapes are made of. Original is the picture from before materials, kept for older files. */
export const PATTERN_MADE = ['Original', 'Flat colour', 'Gloss', 'Plaster', 'Gold', 'Stained glass', 'Cut paper', 'Neon'];
export const PATTERN_LAYOUTS = ['Flat', 'Tunnel', 'Two centres', 'Whirl', 'Mandala', 'Horizon'];
/** Families that grow from one centre; the others repeat as a tile. */
export const isRadialPattern = (style: number): boolean => style === 1 || style === 3 || style === 8;
/** Drawn with materials: chosen, or a family that never had the original drawing. */
export const isMadePattern = (p: Readonly<Record<string, number>>): boolean => (p.patMade > 0 || p.style > 4) && !isCellWave(p.style, p.variant);
const p = (key: string, label: string, min: number, max: number, step: number, value: number, section: ParameterDefinition['section'] = 'Shape'): ParameterDefinition =>
  ({ key, label, min, max, step, default: value, section });
export const CELL_WAVE_KEYS = ['cellMinimum', 'cellFrames', 'cellInset', 'cellColourLead', 'cellRim', 'cellGrain',
  'cellMetallic', 'cellIridescence', 'cellRoughness', 'cellLightAngle', 'cellLightTravel',
  'cellAudioAmount', 'cellAudioSource', 'cellLightField', 'cellLightLayout', 'cellLightCycles'];

export function isCellWave(style: number, variant: number): boolean {
  return style === 2 && variant >= 4;
}

export const CELL_LIGHT_LAYOUTS = ['Diagonal sweep', 'Crossing bands', 'Ripples'];
export const CELL_LIGHT_CYCLES = ['Match tile motion', '1 cycle', '2 cycles', '3 cycles', '4 cycles', '5 cycles', '6 cycles', '7 cycles', '8 cycles'];

export const CELL_AUDIO_SOURCES = [
  { label: 'Detected beat', signal: 'beat.pulse' },
  { label: 'Bass', signal: 'audio.bass' },
  { label: 'Midrange', signal: 'audio.mids' },
  { label: 'Highs', signal: 'audio.highs' },
  { label: 'Overall level', signal: 'audio.level' },
];

/** Shape the shared audio envelope. Keep peak response bounded even with over-range input. */
export function cellAudioHighlight(amount: number, source: number, signals?: Readonly<Record<string, number>>): number {
  const level = signals?.[CELL_AUDIO_SOURCES[source]?.signal ?? 'beat.pulse'];
  if (!(amount > 0) || level === undefined || !Number.isFinite(level)) return 0;
  const strength = Math.min(1, Math.max(0, (level - .06) / .94));
  return Math.min(amount, 1) * strength * strength * (3 - 2 * strength);
}

export const GRAPHIC_PARAMETERS: ParameterDefinition[] = [
  p('style','Family',0,8,1,0), p('variant','Look',0,8,1,0),
  p('size','Pattern size',.25,2,.01,1), p('stretch','Pattern stretch',.4,2.5,.01,1),
  p('centerX','Pattern horizontal',-1,1,.01,0), p('centerY','Pattern vertical',-1,1,.01,0),
  p('orientation','Pattern angle',-Math.PI,Math.PI,.01,0),
  p('motion','Motion depth',0,1,.01,.65,'Motion'), p('cycles','Cycles per loop',1,8,1,1,'Motion'),
  p('turns','Full turns per loop',-4,4,1,0,'Motion'), p('phaseOffset','Motion phase',0,1,.01,0,'Motion'),
  p('colorOffset','Palette position',0,1,.01,0,'Material'), p('colorDensity','Palette repeats',.25,8,.01,1,'Material'),
  p('colorDrift','Palette motion',0,1,.01,0,'Motion'), p('colorBalance','Colour balance',.2,3,.01,1,'Material'),
  p('backgroundOpacity','Pattern background',0,1,.01,1,'Material'),
  p('softness','Edge softness',0,3,.01,.15,'Material'), p('stroke','Outline width',.25,8,.01,1.25,'Material'),
  p('saturation','Saturation',0,2,.01,1,'Material'),p('hue','Hue shift',-Math.PI,Math.PI,.01,0,'Material'),p('exposure','Exposure',.25,2,.01,1,'Material'),
  p('columns','Columns',6,180,1,56), p('widthScatter','Uneven widths',0,.9,.01,.1),
  p('amplitude','Wave height',0,.44,.01,.3), p('waveCount','Waves across',.25,6,.01,2),
  p('gap','Centre opening',.005,.4,.005,.035),p('gutter','Column spacing',0,10,.1,2),p('roundness','Corner roundness',0,1,.01,1),
  p('circleCount','Circle layers',8,96,1,48),p('radius','Outer radius',.12,1.1,.01,.48),
  p('orbit','Orbit spread',0,1.3,.01,.012),p('coil','Layer twist',-6.28,6.28,.01,.18),
  p('coilDepth','Coiling depth',0,2.5,.01,.45,'Motion'),p('breathing','Breathing',0,.3,.01,.035,'Motion'),
  p('tileResolution','Tile density',8,64,1,36),p('tileArea','Largest tile',1,12,1,5),
  p('tileGap','Tile spacing',0,.22,.005,.07),p('fill','Tile finish',0,2,1,0,'Material'),
  p('contourSpacing','Contour spacing',1.5,24,.1,5,'Material'),p('contourDuty','Contour thickness',.15,.85,.01,.45,'Material'),
  p('sweep','Wave layout',0,2,1,1,'Motion'),p('sweepAngle','Wave direction',-Math.PI,Math.PI,.01,.7,'Motion'),
  p('sweepWidth','Wave width',.04,.65,.01,.22,'Motion'),p('sweepSpread','Wave spread',.2,3,.01,1,'Motion'),
  p('shrink','Wave shrink',0,.8,.01,.4,'Motion'),p('rounding','Wave rounding',0,1,.01,1,'Motion'),
  p('cellMinimum','Minimum cell size',0,.65,.01,.16), p('cellFrames','Hollow frames',0,1,.01,1,'Material'),
  p('cellInset','Inset tiles',0,1,.01,.65,'Material'), p('cellRim','Lit edges',0,1,.01,.55,'Material'),
  p('cellGrain','Surface grain',0,1,.01,.4,'Material'), p('cellColourLead','Colour phase lead',-.5,.5,.01,.09,'Motion'),
  p('cellMetallic','Metallic sheen',0,1,.01,0,'Material'),
  p('cellIridescence','Iridescence',0,1,.01,0,'Material'),
  p('cellRoughness','Reflection roughness',0,1,.01,.5,'Material'),
  p('cellLightAngle','Light angle',-Math.PI,Math.PI,.01,.72,'Material'),
  p('cellLightTravel','Light sweep',0,1.5,.01,.46,'Material'),
  p('cellLightField','Light across tiles',0,1,.01,0,'Material'),
  p('cellLightLayout','Reflection pattern',0,CELL_LIGHT_LAYOUTS.length-1,1,0,'Material'),
  p('cellLightCycles','Light cycles per loop',0,CELL_LIGHT_CYCLES.length-1,1,0,'Motion'),
  p('cellAudioAmount','Audio highlight',0,1,.01,0,'Material'),
  p('cellAudioSource','Highlight input',0,CELL_AUDIO_SOURCES.length-1,1,0,'Material'),
  p('glyphCount','Spiral detail',64,900,1,500),p('profile','Shape profile',0,9,1,0),
  p('spacing','Spiral spacing',.001,.012,.0001,.003),p('angularStep','Spiral angle',-Math.PI,Math.PI,.001,1.082),
  p('glyphSize','Shape size',.015,1.5,.005,.1),p('growth','Size falloff',.5,1.5,.01,1),
  p('profileAngle','Shape angle',-Math.PI,Math.PI,.01,0),p('twistDepth','Spiral coiling',0,.8,.001,0,'Motion'),
  p('pathResolution','Path density',12,64,1,40),p('pathLength','Path length',2,160,1,9),
  p('pathWidth','Path thickness',.12,.92,.01,.52,'Material'),p('hollow','Path hollowness',0,.88,.01,.55,'Material'),
  p('direction','Channel direction',-Math.PI,Math.PI,.01,0),p('bias','Direction strength',0,1,.01,.85),
  p('corners','Path corners',0,2,1,1),p('reveal','Draw amount',.05,1,.01,1,'Motion'),p('hold','Hold open',0,.8,.01,.2,'Motion'),
  p('innerRadius','Ring inner radius',.04,.45,.01,.2),p('ringWidth','Ring width',.03,.3,.01,.16),
  p('patMade','Made of',0,PATTERN_MADE.length-1,1,0,'Material'),p('patRelief','Relief',0,1,.01,.5,'Material'),
  p('patLift','Lift',0,1,.01,.4,'Material'),p('patLayers','Layers in each shape',1,8,1,1),
  p('patLayerShift','Layer colour step',0,1,.01,.25,'Material'),p('patRipple','Layer ripple',0,1,.01,.35,'Motion'),
  p('patMix','Colour mix',0,1,.01,0,'Material'),
  p('patLayout','Layout',0,PATTERN_LAYOUTS.length-1,1,0),p('patAround','Repeats round',1,12,1,3),p('patFly','Fly per loop',-4,4,1,1,'Motion'),
  p('patAcross','Shapes across',2,40,1,9),p('patPetals','Petals',3,24,1,10),p('patPetalWidth','Petal width',.2,2,.01,1),
  p('patStep','Petal layer spacing',1.06,2,.01,1.25),p('patOpen','Openings per loop',-6,6,1,2,'Motion'),
  ...TIMING_PARAMETERS.map(d => ({ ...d }))
];
const NOTES: Record<string, string> = {
  patMade: 'What the shapes are made of. A light goes round them once a loop. Original is the plain drawing of older versions.',
  patRelief: 'From flat with a fine edge to fully rounded.', patLift: 'How far the shapes stand off what is behind them, and how long their shadows are.',
  patLayers: 'Smaller copies stacked inside every shape.', patLayerShift: 'How far along the colours each layer steps.', patRipple: 'Layers spread and gather in a wave.',
  patMix: 'From one run of colour over the whole pattern to a colour of its own for every shape.',
  patLayout: 'Bends the pattern round a tunnel, two centres, a spiral, a mirrored wheel, or a floor and ceiling.',
  patAround: 'How many times the pattern goes round.', patFly: 'Whole patterns you travel per loop. Below zero goes backwards.',
  patAcross: 'How many shapes fit across.', patPetals: 'Petals in every layer.', patPetalWidth: 'Narrow or overlapping petals.',
  patStep: 'How much bigger each layer is than the one inside it.', patOpen: 'Whole layers that open per loop. Below zero it closes.',
};
for (const d of GRAPHIC_PARAMETERS) if (NOTES[d.key]) d.description = NOTES[d.key];
/** Settings added with materials and layouts. */
export const PATTERN_KEYS = GRAPHIC_PARAMETERS.map(d => d.key).filter(key => key.startsWith('pat') && !key.startsWith('path'));
const common = [...TIMING_KEYS,'style','variant','size','stretch','centerX','centerY','orientation','motion','cycles','turns','phaseOffset','colorOffset','colorDensity','colorDrift','colorBalance','backgroundOpacity','softness','saturation','hue','exposure'];
const familyKeys = [
  ['columns','widthScatter','amplitude','waveCount','gap','gutter','roundness'],
  ['circleCount','radius','orbit','coil','coilDepth','breathing'],
  ['tileResolution','tileArea','tileGap','roundness','fill','stroke','contourSpacing','contourDuty','sweep','sweepAngle','sweepWidth','sweepSpread','shrink','rounding'],
  ['glyphCount','profile','spacing','angularStep','glyphSize','growth','profileAngle','twistDepth','stroke'],
  ['pathResolution','pathLength','pathWidth','hollow','direction','bias','corners','reveal','hold','innerRadius','ringWidth'],
  ['patAcross','radius','amplitude'],
  ['patAcross','pathWidth','widthScatter'],
  ['patAcross','tileArea','tileGap'],
  ['patPetals','patPetalWidth','patStep','patOpen','coil','breathing'],
];
const madeKeys = ['patRelief','patLift','patLayers','patLayerShift','patRipple','patMix'];
export function graphicVisibleKeys({ style, variant, fill, sweep, patMade = 0, patLayout = 0, profile = 0 }: Readonly<Record<string, number>>): Set<string> {
  const keys = new Set([...common,'patLayout',...(familyKeys[style] ?? [])]);
  if (isCellWave(style, variant)) {
    const cellKeys = ['tileResolution', 'tileGap', 'roundness', 'sweepWidth', 'sweepSpread', ...CELL_WAVE_KEYS];
    if (variant !== 6) cellKeys.push('sweepAngle');
    return new Set([...common, 'patLayout', ...(patLayout > 0 ? ['patAround', 'patFly'] : []), ...cellKeys]);
  }
  keys.add('patMade');
  if (patLayout > 0) { keys.add('patAround');keys.add('patFly'); }
  if (patMade > 0 || style > 4) for (const key of madeKeys) keys.add(key);
  if (patMade < 2) keys.delete('patRelief');
  // Only flat colour and the lead of stained glass draw a spiral's outline.
  if (style === 3 && patMade > 1 && patMade !== 5 && profile !== 1) keys.delete('stroke');
  if (style === 2) {
    if (fill !== 1) keys.delete('stroke');
    if (fill !== 2) { keys.delete('contourSpacing');keys.delete('contourDuty'); }
    if (sweep !== 1) keys.delete('sweepAngle');
  }
  if (style === 4) {
    if (variant !== 1) {keys.delete('direction');keys.delete('bias');}
    // The ring is cut in the flat picture only.
    if (variant !== 3 || patLayout > 0) {keys.delete('innerRadius');keys.delete('ringWidth');}
    keys.delete('turns');
  }
  return keys;
}
export interface GraphicLook { id: string; name: string; description: string; palette: string[]; params: Record<string, number> }
const purple = ['#c844ed','#9a2fe1','#7a25c8','#502099','#341079','#05040b'];
const aqua = ['#9f5cfe','#816cf4','#548de9','#30b7e5','#17ffef','#03040a'];
const green = ['#abff91','#83d781','#54a296','#40528b','#291766','#050809'];
const warm = ['#fff394','#ffd078','#ffa659','#ff6a63','#ed365d','#080305'];
// Each family's elements start at their own time (Delay spread) and hold still
// for part of the cycle (Pause), so the field moves as a wave rather than in unison.
const FAMILY_TIMING: Record<number, Record<string, number>> = {
  0: { delayShape: 0, delaySpread: .25, pause: .4 },
  1: { delayShape: 1, delaySpread: .6, pause: .3 },
  2: { delayShape: 2, delaySpread: .4, pause: .4 },
  3: { delayShape: 1, delaySpread: .5, pause: .3 },
  4: { delayShape: 1, delaySpread: .7, pause: 0 },
  5: { delayShape: 1, delaySpread: .5, pause: .15 },
  6: { delayShape: 0, delaySpread: .2, pause: 0 },
  7: { delayShape: 2, delaySpread: .8, pause: .4 },
  8: { delayShape: 1, delaySpread: .5, pause: .2 },
};
const look = (id: string,name: string,description: string,style: number,variant: number,palette: string[],params: Record<string, number>): GraphicLook => ({id,name,description,palette,params:{style,variant,...FAMILY_TIMING[style],...params}});
const cellWaveDefaults = { tileResolution: 16, tileArea: 1, tileGap: .055, roundness: .16,
  sweepWidth: .27, sweepSpread: 1, motion: 1, delaySpread: 0, pause: 0 };
export const CELL_WAVE_PALETTES = [
  {name:'Mint / Magenta',colors:['#a5efc8','#c5ecdb','#785399','#df40b9','#ff74d8','#181912']},
  {name:'Cross Current',colors:['#49d7ee','#71e0ff','#ff802b','#7065ff','#aec6ff','#080c20']},
  {name:'Glass Ripple',colors:['#57d8c2','#9af3db','#82965d','#ffaf5d','#ffdf9c','#0a1919']},
  {name:'Brushed Copper',colors:['#ff9e63','#ffd3a5','#a85d41','#c26848','#efb36a','#1c0e0a']},
  {name:'Liquid Chrome',colors:['#7994b0','#cad9e8','#5b708d','#e6f2fb','#a3bacb','#0d1420']},
  {name:'Opal',colors:['#8ee9ec','#c7f8da','#c2afff','#ffbde2','#ffdccb','#151529']},
  {name:'Oil Slick',colors:['#62c89a','#a4ed6b','#f2bf55','#875cf4','#e58fef','#10101d']},
  {name:'Titanium Blue',colors:['#4d68ff','#7dd8ff','#839cc4','#489ab9','#78ffec','#09152a']},
  {name:'Rose Gold',colors:['#fa835f','#ffd0b4','#a4707c','#e98fa6','#ffd4bd','#241323']},
  {name:'Jade & Gold',colors:['#40c699','#80efd2','#bdb56f','#ffc052','#ffec9b','#071a15']},
  {name:'Ultraviolet & Lime',colors:['#bff656','#e7ff9d','#5856ba','#a284ff','#c2a3ff','#141029']},
  {name:'Ember & Ice',colors:['#ff704d','#ffad6b','#77558d','#68c8ff','#b3ecff','#12152b']},
  {name:'Midnight Fuchsia',colors:['#646bff','#8fb2ff','#7347ab','#ff53b5','#ff9cdb','#120a24']},
  {name:'Pearl & Ink',colors:['#b8b3a9','#eee6d8','#8d8c9c','#a3b9d0','#e0eafa','#171922']},
  {name:'Coral & Petrol',colors:['#e9a285','#ffcbb0','#356f94','#399ed0','#7fe1dd','#0c1821']},
];
export const GRAPHIC_LOOKS: GraphicLook[] = [
  look('lava-columns','Lava Columns','Fat glossy tubes slide past each other like graphic lava.',0,2,HOT_SIGNAL,{columns:10,widthScatter:.45,amplitude:.28,gap:.05,gutter:3,waveCount:1,patMade:2,patRelief:.85,patLift:.7}),
  look('pillar-wave','Organ Pipes','Golden pipes rise and fall in one long wave.',0,0,['#ffb02e','#ff7a3d','#ffd87a','#c8452a','#ffe9b8','#0a0405'],{columns:26,widthScatter:.5,amplitude:.34,gap:.03,gutter:2,waveCount:1,patMade:4,patRelief:1,patLift:.8,patMix:.4}),
  look('uneven-pillars','Uneven Pillars','Candy stripes inside candy stripes, closing like a zip.',0,1,CANDY,{columns:14,widthScatter:.8,waveCount:1.3,gutter:1,patMade:6,patLayers:4,patLayerShift:.25,patRipple:.7,patLift:.8,patMix:1}),
  look('fine-bars','Laser Harp','Thin neon tubes tuned to three waves.',0,3,NEON_STRATA,{columns:34,widthScatter:.2,amplitude:.3,gap:.06,gutter:8,waveCount:2,patMade:7,patRelief:.4,patMix:.3}),
  look('warm-curtains','Warm Curtains','Soft plaster folds part round a flowing dark channel.',0,4,warm,{columns:34,widthScatter:.35,amplitude:.09,gap:.16,gutter:0,waveCount:2,patMade:3,patRelief:1,patLift:.9}),
  look('green-tide','Green Tide','Glass pillars carry a green tide through deep blue.',0,5,green,{columns:30,widthScatter:.3,amplitude:.38,waveCount:1.5,gutter:1,patMade:5,patLayers:2,patLayerShift:.4,patRelief:.7}),
  look('pillar-tunnel','Candy Shaft','Fly down a shaft lined with glossy sweets.',0,2,CANDY,{columns:8,widthScatter:.5,amplitude:.2,gap:.06,gutter:4,waveCount:1,patMade:2,patRelief:.9,patLift:.6,patMix:1,patLayout:1,patAround:4,patFly:2}),
  look('circle-fans','Circle Fans','Paper discs fan out into a warm propeller.',1,2,warm,{circleCount:30,orbit:.7,coil:2.75,coilDepth:.55,radius:.95,turns:1,motion:.75,patMade:6,patLayers:3,patLayerShift:.25,patLift:.7}),
  look('concentric-halo','Concentric Halo','Gold rings, one inside the other, breathing out of step.',1,0,['#ffc24a','#e8552d','#ffe3a0','#8a2be2','#ff9d5c','#060208'],{circleCount:16,orbit:.12,coil:.42,coilDepth:.3,radius:.95,breathing:.09,colorDensity:2,patMade:4,patRelief:.45,patLift:1}),
  look('orbital-bloom','Orbital Bloom','Discs swing round one another in glossy pop colours.',1,1,POP_PORTAL,{circleCount:22,orbit:.45,coil:.62,coilDepth:.5,radius:.8,turns:-1,colorDensity:2,patMade:2,patRelief:.5,patLift:.9,patMix:1}),
  look('packed-mosaic','Packed Mosaic','Glossy bricks of every size sink and round off as the wave passes.',2,0,aqua,{fill:0,tileResolution:18,tileArea:6,roundness:.12,sweep:1,shrink:.45,tileGap:.05,patMade:2,patRelief:.35,patLift:.9,patMix:.75}),
  look('hollow-frames','Hollow Frames','Neon frames hum on a dark wall.',2,1,POP_PORTAL,{fill:1,stroke:7,tileResolution:14,tileArea:6,roundness:.3,sweep:2,shrink:.35,tileGap:.1,patMade:7,patRelief:.2,patMix:1}),
  look('nested-tiles','Nested Tiles','Paper stacked on paper: rectangles that become rings and capsules.',2,2,NEON_STRATA,{fill:0,tileResolution:11,tileArea:5,tileGap:.05,roundness:.38,sweep:1,shrink:.25,patMade:6,patLayers:5,patLayerShift:.25,patRipple:.7,patLift:.8,patMix:1}),
  look('travelling-morph','Stained Window','A leaded window whose panes swell as the light goes by.',2,3,['#1f5bff','#ff3b5c','#ffc531','#0fb58a','#8a3cff','#020206'],{fill:0,tileResolution:14,tileArea:7,tileGap:.01,roundness:.05,rounding:.5,shrink:.12,sweep:2,sweepWidth:.4,patMade:5,patLayers:2,patLayerShift:.5,patRelief:.4,patLift:.3,patMix:1}),
  look('mosaic-tunnel','Brick Tunnel','A glossy brick tunnel with no end.',2,0,HOT_SIGNAL,{fill:0,tileResolution:12,tileArea:5,roundness:.2,sweep:1,shrink:.4,tileGap:.05,patMade:2,patRelief:.4,patLift:.9,patMix:1,patLayout:1,patAround:3,patFly:2}),
  look('graphic-mint-magenta','Mint / Magenta','Mint and pink sweep through dots, hollow frames and rounded tiles.',2,4,
    CELL_WAVE_PALETTES[0].colors,
    {...cellWaveDefaults,sweepAngle:-1.15,cellGrain:.62,cellRim:.7,cellMetallic:.22,cellIridescence:.13,cellLightField:.55}),
  look('graphic-cross-current','Cross Current','Crossing waves reveal orange where their blue fronts meet.',2,5,
    CELL_WAVE_PALETTES[1].colors,
    {...cellWaveDefaults,tileResolution:23,sweepAngle:.48,sweepWidth:.31,cellColourLead:.05,cellRim:.43,cellMetallic:.27,cellIridescence:.19,cellLightField:.7,cellLightLayout:1}),
  look('graphic-ripple-glass','Glass Ripple','Expanding rings leave hollow amber and teal cells in their wake.',2,6,
    CELL_WAVE_PALETTES[2].colors,
    {...cellWaveDefaults,tileResolution:26,sweepWidth:.21,cellInset:.88,cellRim:.85,cellGrain:.25,cellMetallic:.19,cellIridescence:.28,cellLightField:.64,cellLightLayout:2}),
  look('beaded-spiral','Beaded Spiral','Glass beads curl into an endless spiral.',3,0,ACID_DRIP,{profile:0,glyphCount:260,spacing:.0044,glyphSize:.09,angularStep:1.082,turns:0,colorDensity:2,twistDepth:.005,patMade:2,patRelief:1,patLift:.5}),
  look('polygon-tunnel','Polygon Tunnel','Seven-sided neon outlines spiral down a deep well.',3,1,green,{profile:6,glyphCount:150,glyphSize:.62,angularStep:.21,spacing:.0075,stroke:.8,colorDensity:3,turns:0,twistDepth:.006,patMade:7,patRelief:.35,patLift:1}),
  look('woven-vortex','Woven Vortex','Paper squares twist into a woven whirlpool.',3,2,CANDY,{profile:3,glyphCount:95,glyphSize:.85,angularStep:.21,spacing:.0115,colorDensity:3,turns:0,twistDepth:.009,patMade:6,patLift:1,patMix:1}),
  look('web-rosette','Web Rosette','Overlapping stained discs reveal a scalloped rosette.',3,3,POP_PORTAL,{profile:0,glyphCount:220,glyphSize:.5,angularStep:.576,spacing:.005,stroke:1.6,colorDensity:4,turns:1,patMade:5,patRelief:.4,patLift:.6}),
  look('line-interference','Light Rods','Crossing neon rods beat into moving stars.',3,4,NEON_STRATA,{profile:1,glyphCount:110,glyphSize:.9,angularStep:.51,spacing:.0095,stroke:8,colorDensity:3,turns:0,twistDepth:.005,patMade:7,patRelief:.2,patLift:.2}),
  look('coiling-ribbon','Coiling Ribbon','Pentagons fan into one broad satin ribbon.',3,5,purple,{profile:4,glyphCount:150,glyphSize:.62,angularStep:.16,twistDepth:.005,spacing:.0077,motion:.8,colorDensity:4,patMade:2,patRelief:.3,patLift:.7}),
  look('particle-rays','Particle Rays','Warm hexagons ride spokes that bend and straighten.',3,6,warm,{profile:5,glyphCount:300,glyphSize:.13,angularStep:.91,twistDepth:.002,spacing:.0042,motion:.8,turns:0,colorDensity:3,patMade:2,patRelief:.6,patLift:.6}),
  look('disc-mandala','Disc Mandala','Layered paper discs open and close like scales.',3,7,LIME_VIOLET,{profile:0,glyphCount:260,glyphSize:.2,angularStep:1.134,twistDepth:.004,spacing:.0045,motion:.65,colorDensity:3,patMade:6,patLayers:3,patLayerShift:.25,patLift:.7}),
  look('mono-vortex','Bone Vortex','A white plaster shell, all shadow and turn.',3,8,['#fff6e6','#e9d8bd','#ffffff','#cdb79a','#f7ead4','#0b0807'],{profile:5,glyphCount:150,glyphSize:.6,angularStep:.33,spacing:.0075,colorDensity:3,turns:0,twistDepth:.008,patMade:3,patRelief:.4,patLift:1}),
  look('circuit-worms','Circuit Worms','Fat glossy worms grow, turn corners and pull back.',4,0,HOT_SIGNAL,{pathResolution:14,pathLength:9,pathWidth:.74,hollow:.3,motion:.75,patMade:2,patRelief:1,patLift:.9,patMix:1}),
  look('circuit-channels','Circuit Channels','Neon tubes run beside each other and light in turn.',4,1,['#ee83f2','#ff4fa3','#36d6ff','#7453ea','#ffc24a','#040309'],{pathResolution:20,pathLength:40,pathWidth:.6,hollow:0,direction:0,bias:.82,motion:.85,corners:2,patMade:7,patRelief:.4,patMix:1}),
  look('maze-carpet','Maze Carpet','A mirrored maze in striped cord.',4,2,ACID_DRIP,{pathResolution:20,pathLength:28,pathWidth:.8,hollow:.5,motion:.7,patMade:6,patLayers:3,patLayerShift:.25,patLift:.9,patMix:1}),
  look('radial-circuit','Radial Circuit','Glossy pipework folded into a six-sided mandala.',4,3,['#ffbe3b','#ff7b2e','#ffe08c','#d2432b','#36c8c0','#050308'],{pathResolution:22,pathLength:18,pathWidth:.76,hollow:0,innerRadius:.12,ringWidth:.03,motion:.7,patLayout:4,patMade:2,patRelief:1,patLift:.9,patMix:.7}),
  look('pipe-tunnel','Pipe Dream','Glossy pipes line a tunnel you never leave.',4,0,CANDY,{pathResolution:12,pathLength:14,pathWidth:.72,hollow:0,motion:.7,patMade:2,patRelief:1,patLift:.9,patMix:1,patLayout:1,patAround:3,patFly:2}),
  look('paper-scales','Paper Scales','Rainbow arches of cut paper rise and settle in rows.',5,0,NEON_STRATA,{patAcross:7,radius:.52,amplitude:.3,patMade:6,patLayers:5,patLayerShift:.25,patRipple:.6,patLift:.8,patMix:1}),
  look('koi','Koi','Orange, red and cream scales catch the light as they breathe.',5,0,['#ff5a1f','#ffb347','#ffe9c9','#d61f2c','#ff8a3a','#0a0204'],{patAcross:9,radius:.56,amplitude:.35,patMade:2,patRelief:.6,patLift:.55,patMix:.6}),
  look('feather','Peacock','Enamel feathers, eye within eye.',5,1,['#0a7d8c','#19d3a2','#2a3bd8','#f3b43f','#7a2bd6','#010409'],{patAcross:7,radius:.58,amplitude:.25,patMade:2,patLayers:4,patLayerShift:.25,patRipple:.8,patRelief:.6,patLift:.9,colorDensity:2}),
  look('paper-hills','Paper Hills','Soft hills of cut paper roll past one another.',5,2,['#ff7a59','#ffc36b','#2f8f9d','#1d3f72','#f7e2b4','#0c1226'],{patAcross:4,radius:.6,amplitude:.35,patMade:6,patLayers:4,patLayerShift:.25,patRipple:.5,patLift:1,patMix:1}),
  look('scale-tunnel','Dragon Throat','Down the throat, scale over scale.',5,0,['#19e08a','#0a8f7a','#b6ff4a','#1a3bd0','#00d0ff','#010604'],{patAcross:6,radius:.56,amplitude:.3,patMade:2,patRelief:.7,patLift:1,patLayers:2,patMix:.6,patLayout:1,patAround:4,patFly:2}),
  look('ribbon-weave','Ribbon Weave','Glossy ribbons over and under, wide ones and narrow ones trading places.',6,0,CANDY,{patAcross:10,pathWidth:.92,widthScatter:.55,patMade:2,patRelief:.6,patLift:.9,patMix:1}),
  look('weave-whirl','Silk Whirl','Satin ribbons woven into a spiral that pulls you in.',6,0,['#ff2f7d','#7a2cff','#ffb11f','#00c2d8','#ff6a3d','#070210'],{patAcross:8,pathWidth:.92,widthScatter:.4,patMade:2,patRelief:.7,patLift:.9,patMix:1,patLayout:3,patAround:4,patFly:1}),
  look('paper-tartan','Paper Tartan','A striped twill that never sits still.',6,1,HOT_SIGNAL,{patAcross:12,pathWidth:.92,widthScatter:.6,patMade:6,patLayers:3,patLayerShift:.25,patRipple:.5,patLift:.9,patMix:1}),
  look('gold-basket','Gold Basket','Beaten metal strips, two over two.',6,2,['#ffc04d','#e88a3a','#fff0c2','#b8522e','#ffd98a','#060302'],{patAcross:12,pathWidth:.9,widthScatter:.35,patMade:4,patRelief:.6,patLift:1,patMix:.6}),
  look('neon-plaid','Neon Plaid','Glowing tape crossing in the dark.',6,0,POP_PORTAL,{patAcross:8,pathWidth:.66,widthScatter:.6,patMade:7,patRelief:.4,patMix:1}),
  look('poster-quarters','Poster Tiles','Giant and tiny quarter circles swing into new pictures.',7,0,NEON_STRATA,{patAcross:12,tileArea:4,tileGap:0,patMade:6,patLayers:4,patLayerShift:.25,patRipple:.4,patLift:.8,patMix:1}),
  look('half-moons','Half Moons','Glossy moons roll from side to side.',7,1,CANDY,{patAcross:9,tileArea:3,tileGap:.02,patMade:2,patLayers:2,patLayerShift:.5,patRelief:.5,patLift:.9,patMix:1}),
  look('triangle-quilt','Triangle Quilt','A plaster quilt of turning triangles.',7,2,['#f2c14e','#f78154','#4d9078','#5b2a86','#f5efe0','#08060a'],{patAcross:10,tileArea:4,tileGap:.02,patMade:3,patLayers:3,patLayerShift:.25,patRelief:.7,patLift:.9,patMix:1}),
  look('bauhaus','Bauhaus','Every shape in the box, in primary colours.',7,3,['#e8332a','#ffc400','#f5ecd7','#1257c9','#15151a','#050506'],{patAcross:10,tileArea:4,tileGap:0,patMade:6,patLayers:2,patLayerShift:.5,patLift:.9,patMix:1}),
  look('rainbow-arches','Rainbow Arches','Arches in arches, turning on their tiles.',7,4,['#ff8a5c','#ffd166','#2ec4b6','#ef476f','#fff1d6','#0a0610'],{patAcross:9,tileArea:3,tileGap:.02,patMade:6,patLayers:5,patLayerShift:.25,patRipple:.5,patLift:.8,patMix:1}),
  look('glass-leaves','Glass Leaves','Leaded leaves turn in a bright window.',7,5,['#0fae72','#ffd23f','#1769ff','#ff4d6d','#8ce99a','#020204'],{patAcross:8,tileArea:3,tileGap:0,patMade:5,patLayers:2,patLayerShift:.25,patRelief:.5,patLift:.4,patMix:1}),
  look('poster-floor','Endless Floor','A bright tiled floor and ceiling rush towards you.',7,0,CANDY,{patAcross:8,tileArea:3,tileGap:.02,patMade:2,patLayers:3,patLayerShift:.25,patRelief:.4,patLift:.8,patMix:1,patLayout:5,patAround:3,patFly:2}),
  look('tile-mandala','Tile Mandala','Poster tiles folded into a turning wheel.',7,3,POP_PORTAL,{patAcross:10,tileArea:4,tileGap:0,turns:0,patMade:6,patLayers:4,patLayerShift:.25,patLift:.8,patMix:1,patLayout:4,patAround:4,patFly:1}),
  look('poster-planet','Two Worlds','Two whirlpools of tiles pull at each other.',7,0,HOT_SIGNAL,{patAcross:8,tileArea:3,tileGap:0,patMade:6,patLayers:3,patLayerShift:.25,patLift:.8,patMix:1,patLayout:2,patAround:3,patFly:1}),
  look('paper-dahlia','Paper Dahlia','A cut-paper flower that never stops opening.',8,0,CANDY,{patPetals:12,patPetalWidth:1.1,patStep:1.26,patOpen:2,coil:.2618,breathing:.05,patMade:6,patLayers:3,patLayerShift:.25,patLift:.9,colorDensity:2}),
  look('gold-lotus','Gold Lotus','Beaten petals unfold for ever.',8,1,['#ffcf5c','#ff8a4a','#fff0c4','#d6483a','#ffb347','#070203'],{patPetals:9,patPetalWidth:1.2,patStep:1.3,patOpen:2,coil:.349,breathing:.05,patMade:4,patRelief:.5,patLift:1,colorDensity:2}),
  look('glass-dahlia','Glass Dahlia','A leaded flower with light behind it.',8,1,LIME_VIOLET,{patPetals:10,patPetalWidth:1.15,patStep:1.3,patOpen:-2,coil:.6,breathing:.06,patMade:5,patLayers:2,patLayerShift:.4,patRelief:.5,patLift:.5,patMix:1}),
  look('blade-turbine','Turbine','Glossy blades spin outwards.',8,2,POP_PORTAL,{patPetals:9,patPetalWidth:.9,patStep:1.22,patOpen:3,coil:.4,breathing:.04,patMade:2,patRelief:.6,patLift:1,colorDensity:2.5}),
  look('neon-lily','Neon Lily','Petals of light in the dark.',8,1,NEON_STRATA,{patPetals:8,patPetalWidth:1,patStep:1.34,patOpen:2,coil:.3927,breathing:.08,patMade:7,patRelief:.5,patLift:.4,colorDensity:2}),
];
