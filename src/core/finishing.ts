import { EXTRA_PARAMETERS } from './extra-finishing';
import type {ParameterDefinition} from '../shared/types';
/** Neutral, linear-light per-layer finishing. Coverage is never modified. */
/**
 * Flat colour and outlines: posterises the layer's tone into hard palette bands
 * with analytically filtered edges and constant-width contour lines. Neutral by
 * default (Flat colour 0), so existing projects keep their exact appearance.
 * Outline width is in pixels of a 1080-line frame, so 4K and supersampled
 * renders keep the same proportions as the preview.
 */
export const TOON_PARAMETERS:ParameterDefinition[]=[
 {key:'toonMix',label:'Flat colour',min:0,max:1,step:.01,default:0,section:'Material',description:'Replaces shading with hard bands of the layer palette. 0 keeps the original rendering.'},
 {key:'toonBands',label:'Colour bands',min:2,max:12,step:1,default:5,section:'Material',description:'Number of tone bands. The palette repeats beyond six bands.'},
 {key:'toonOffset',label:'Palette rotation',min:0,max:1,step:.01,default:0,section:'Material',description:'Moves the bands through the palette. A full turn returns to the start.'},
 {key:'toonCycles',label:'Palette cycles per loop',min:-8,max:8,step:1,default:0,section:'Motion',description:'Full palette turns per loop; the loop closes exactly. Bands flow smoothly through gradients, but flat areas change colour all at once.'},
 {key:'toonSoftness',label:'Band softness',min:0,max:1,step:.01,default:0,section:'Material',description:'0 gives crisp anti-aliased edges; higher values blend neighbouring bands.'},
 {key:'toonOutline',label:'Outline width',min:0,max:8,step:.05,default:0,section:'Material',description:'Contour lines between bands, in pixels at 1080 lines. Scales with export size.'},
 {key:'toonOutlineColor',label:'Outline colour',min:0,max:6,step:1,default:0,section:'Material',description:'0 is black; 1–6 use the matching palette swatch.'},
];
/**
 * Video feedback: each frame, the layer's previous output is transformed,
 * colour-shifted, faded and drawn behind the new source. Fading makes the
 * process forget its start, so rendering a few hundred frames of warm-up
 * reaches the loop's steady state and the last frame flows into the first.
 * Motion values are per frame. Off by default (Feedback 0).
 */
export const FEEDBACK_PARAMETERS:ParameterDefinition[]=[
 {key:'echo',label:'Feedback',min:0,max:1,step:.01,default:0,section:'Motion',description:'How much of each frame survives into the next. 0 is off; higher values leave longer trails.'},
 {key:'echoZoom',label:'Echo zoom',min:.8,max:1.25,step:.001,default:.96,section:'Motion',description:'Scale applied to the echo every frame. Below 1 recedes into a tunnel; above 1 rushes outward.'},
 {key:'echoRotate',label:'Echo rotation',min:-10,max:10,step:.05,default:0,section:'Motion',description:'Degrees the echo turns every frame.'},
 {key:'echoDriftX',label:'Echo drift X',min:-.02,max:.02,step:.0005,default:0,section:'Motion',description:'Horizontal travel of the echo every frame, as a fraction of the frame height.'},
 {key:'echoDriftY',label:'Echo drift Y',min:-.02,max:.02,step:.0005,default:0,section:'Motion',description:'Vertical travel of the echo every frame, as a fraction of the frame height.'},
 {key:'echoHue',label:'Echo hue shift',min:-30,max:30,step:.5,default:0,section:'Material',description:'Degrees each echo turns around the colour wheel, so trails cycle through colour.'},
 {key:'echoMelt',label:'Echo melt',min:0,max:1,step:.01,default:0,section:'Motion',description:'Pushes each echo along its own brightness slopes, so trails smear and melt.'},
 {key:'echoFrame',label:'Source frame',min:0,max:.95,step:.01,default:0,section:'Shape',description:'Cuts a centred hole in the source so it becomes a frame. With Echo zoom below 1, frames nest inside each other.'},
 {key:'echoWindow',label:'Source window',min:0,max:.95,step:.01,default:0,section:'Shape',description:'Shows the source only inside a centred window this size; 0 shows all of it. With Echo zoom above 1, echoes stream outward around the window.'},
 {key:'echoCentreX',label:'Vanishing point X',min:-.5,max:.5,step:.005,default:0,section:'Shape',description:'Moves the point the echoes zoom towards, and the source frame or window with it, as a fraction of the frame height.'},
 {key:'echoCentreY',label:'Vanishing point Y',min:-.5,max:.5,step:.005,default:0,section:'Shape',description:'Vertical position of the vanishing point.'},
 {key:'echoTiltX',label:'Echo tilt X',min:-.6,max:.6,step:.005,default:0,section:'Motion',description:'Perspective tilt added to every echo, so nested frames step sideways like a staircase.'},
 {key:'echoTiltY',label:'Echo tilt Y',min:-.6,max:.6,step:.005,default:0,section:'Motion',description:'Vertical perspective tilt added to every echo.'},
 {key:'echoLens',label:'Echo lens',min:-.5,max:.5,step:.005,default:0,section:'Shape',description:'Bends every echo through a lens. Positive bulges, so nested frames round off and corners fill with arcs; negative pinches.'},
 {key:'echoRound',label:'Frame rounding',min:0,max:1,step:.01,default:0,section:'Shape',description:'Rounds the corners of the source frame or window.'},
 {key:'echoSquare',label:'Frame squareness',min:0,max:1,step:.01,default:0,section:'Shape',description:'0 shapes the frame or window like the output; 1 makes it square.'},
 {key:'echoEdge',label:'Frame edge',min:0,max:1,step:.01,default:0,section:'Shape',description:'Draws a dark rule around the source frame or window every frame, so the echoes stack as distinct steps.'},
 {key:'echoStreak',label:'Echo streaks',min:0,max:1,step:.01,default:0,section:'Material',description:'Drags each echo outward in thin torn lines, each line by its own amount, so the outer echoes smear into streaks.'},
 {key:'echoStreakAxis',label:'Streak direction',min:0,max:1,step:1,default:0,section:'Material',description:'Radial streaks fan out from the vanishing point; Box streaks run straight to the nearest side of the frame.'},
 {key:'echoBlock',label:'Echo blocks',min:0,max:32,step:1,default:0,section:'Material',description:'Breaks each echo into jittering blocks this many pixels across (at 1080 lines), like a damaged video codec, and reads echoes as hard pixels so they stay crisp. Older echoes break up more.'},
 {key:'echoSlip',label:'Channel slip',min:0,max:1,step:.01,default:0,section:'Material',description:'Shifts red and blue apart sideways on every echo, so colour fringes build up into horizontal bands.'},
 {key:'echoCrush',label:'Colour crush',min:0,max:1,step:.01,default:0,section:'Material',description:'Pushes every echo towards pure primaries and steps its brightness, so older echoes collapse into saturated glitch colour.'},
 {key:'echoKeep',label:'Hold brightness',min:0,max:1,step:1,default:0,section:'Material',description:'With Echo zoom above 1, echoes keep full brightness until they leave the frame instead of fading. Loops still close: everything leaves within a few seconds.'},
 {key:'echoEvents',label:'Glitch events',min:0,max:3,step:.05,default:0,section:'Material',description:'Every few frames some cells tear sideways or up and down, posterise or swap colour channels. The damage is carried outward by later echoes.'},
 {key:'echoColourDrift',label:'Colour drift',min:0,max:.1,step:.001,default:0,section:'Material',description:'Rotates the colour channels of every echo a little, so rings drift through red, green and blue.'},
 {key:'echoPunch',label:'Contrast push',min:0,max:.1,step:.001,default:0,section:'Material',description:'Raises the contrast of every echo, so older echoes burn towards pure colour.'},
 {key:'echoPixel',label:'Echo pixel size',min:0,max:16,step:1,default:0,section:'Material',description:'Carries the echoes as chunky pixels this many pixels across (at 1080 lines). 0 keeps full resolution.'},
 {key:'echoBlend',label:'Echo blend',min:0,max:2,step:1,default:0,section:'Material',description:'Mix blends echoes across the whole source. Behind draws the source over its echoes, which show through transparent areas and frames. Brighter keeps whichever is brighter, for glowing trails.'},
];
/**
 * Time displacement (slit-scan): parts of the frame show the source as it was
 * some frames ago. Stateless and exactly looping. Off by default (Time shift 0).
 */
export const SLIT_PARAMETERS:ParameterDefinition[]=[
 {key:'slitShift',label:'Time shift',min:-1,max:1,step:.01,default:0,section:'Motion',description:'How far back the delay map reaches, as a share of Time span. In Delay map mode, negative values flip the map. Other Time modes use only its size. 0 is off.'},
 {key:'slitSpan',label:'Time span',min:1,max:120,step:1,default:30,section:'Motion',description:'The longest delay in frames, at Time shift 1.'},
 {key:'slitShape',label:'Delay map',min:0,max:6,step:1,default:0,section:'Shape',description:'Which parts of the frame lag: rows, columns, rings, a diagonal, random blocks, by brightness or in bands.'},
 {key:'slitSlices',label:'Time slices',min:2,max:32,step:1,default:12,section:'Shape',description:'Moments of the past sampled each frame. More slices are smoother and slower to render.'},
 {key:'slitSmooth',label:'Slice blend',min:0,max:1,step:.01,default:0,section:'Shape',description:'0 gives hard stepped terraces; 1 blends neighbouring slices into a continuous smear.'},
 {key:'slitBlocks',label:'Block count',min:2,max:40,step:1,default:8,section:'Shape',description:'Blocks per frame height for the Blocks map.'},
 {key:'slitScroll',label:'Map scroll',min:-4,max:4,step:1,default:0,section:'Motion',description:'Times the delay map sweeps across the frame per loop.'},
 {key:'slitMode',label:'Time mode',min:0,max:4,step:1,default:0,section:'Shape',description:'How the slices combine: a delay map, an echo, the median, the darkest or the brightest.'},
 {key:'slitDirection',label:'Direction',min:0,max:1,step:1,default:0,section:'Motion',description:'Slices reach into the past, or into the future of the loop.'},
 {key:'slitDecay',label:'Echo fade',min:.05,max:1,step:.01,default:.7,section:'Material',description:'How quickly older slices fade in Echo. 1 weights every slice equally.'},
 {key:'slitReach',label:'Colour reach',min:.1,max:1,step:.01,default:1,section:'Material',description:'How far back each colour remembers. Red remembers least, blue all of it.'},
 {key:'slitTwist',label:'Twist',min:-4,max:4,step:.01,default:0,section:'Shape',description:'Turns each older slice a little further around the frame centre.'},
 {key:'slitZoom',label:'Time zoom',min:0,max:.9,step:.01,default:0,section:'Shape',description:'Scales each older slice a little further in towards the centre.'},
 {key:'slitChroma',label:'Colour lag',min:0,max:1,step:.01,default:0,section:'Material',description:'Delays red and blue against green, so colours trail apart.'},
];
/**
 * Glow: the bright parts of the layer spill soft light around themselves. The
 * blur runs at fixed heights in lines, so exports match the preview. Stateless
 * and exactly looping; it never enters the Feedback history. Off by default
 * (Glow amount 0).
 */
export const GLOW_PARAMETERS:ParameterDefinition[]=[
 {key:'glowMix',label:'Glow amount',min:0,max:2,step:.01,default:0,section:'Material',description:'Soft light spilling from the bright parts of the layer. 0 is off.'},
 {key:'glowThreshold',label:'Glow threshold',min:0,max:1,step:.01,default:.5,section:'Material',description:'Brightness above which light glows. 0 makes the whole layer glow.'},
 {key:'glowSize',label:'Glow size',min:0,max:1,step:.01,default:.5,section:'Material',description:'Tight halo at 0, wide haze at 1. The width is a share of the frame, so exports match the preview.'},
 {key:'glowTint',label:'Glow colour',min:0,max:6,step:1,default:0,section:'Material',description:'0 keeps the layer\'s own colour; 1–6 use the matching palette swatch.'},
 {key:'glowSpread',label:'Glow colour spread',min:0,max:1,step:.01,default:0,section:'Material',description:'Lets the wide part of the glow fan out into colour. 0 keeps one colour.'},
 {key:'glowStreak',label:'Glow streak',min:0,max:2,step:.01,default:0,section:'Material',description:'Stretches bright points into streaks of light. 0 is off.'},
 {key:'glowStreakAngle',label:'Streak angle',min:-90,max:90,step:1,default:0,section:'Material',description:'Direction of the streaks, in degrees from horizontal.'},
 {key:'glowStreakShape',label:'Streak shape',min:0,max:1,step:1,default:0,section:'Material',description:'Line streaks one way; Cross adds a second streak at right angles.'},
];
/**
 * Print screen: the layer's tone is redrawn as halftone dots, a line screen or
 * an ordered dither. Sizes are in pixels of a 1080-line frame and the screen
 * is fixed to the frame, so 4K and supersampled renders match the preview.
 * Stateless and exactly looping; it never enters the Feedback history. Off by
 * default (Print screen 0).
 */
export const PRINT_PARAMETERS:ParameterDefinition[]=[
 {key:'printMix',label:'Print screen',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the screened layer. 0 is off.'},
 {key:'printType',label:'Screen type',min:0,max:3,step:1,default:0,section:'Material',description:'Dots, lines, ordered dither or blue noise.'},
 {key:'printSize',label:'Screen size',min:1,max:64,step:.25,default:8,section:'Material',description:'Dot pitch, line pitch or the size of one dither cell, in pixels at 1080 lines.'},
 {key:'printAngle',label:'Screen angle',min:-90,max:90,step:.5,default:45,section:'Material',description:'Turns the whole screen about the frame centre, in degrees.'},
 {key:'printWave',label:'Screen wave',min:0,max:1,step:.01,default:0,section:'Material',description:'Bends the rows of marks into waves, like an engraving.'},
 {key:'printDot',label:'Dot shape',min:0,max:3,step:1,default:0,section:'Material',description:'Round, Classic (round dots that join into a checkerboard at mid tone, then round holes), Diamond or Square.'},
 {key:'printMatrix',label:'Dither pattern',min:0,max:2,step:1,default:2,section:'Material',description:'2×2, 4×4 or 8×8 Bayer pattern.'},
 {key:'printScroll',label:'Screen travel per loop',min:-8,max:8,step:1,default:0,section:'Motion',description:'The screen slides this many whole cells along its angle per loop; the loop closes exactly.'},
 {key:'printFloor',label:'Tone floor',min:0,max:1,step:.01,default:0,section:'Material',description:'Tones below this print nothing.'},
 {key:'printCeiling',label:'Tone ceiling',min:0,max:1,step:.01,default:1,section:'Material',description:'Tones above this print the largest mark.'},
 {key:'printMax',label:'Largest mark',min:.1,max:1,step:.01,default:.8,section:'Material',description:'The most of a cell any mark covers. Below 1, even full-bright areas print as marks with the background between them; 1 lets them print solid.'},
 {key:'printGain',label:'Dot gain',min:-1,max:1,step:.01,default:0,section:'Material',description:'Bends the tone curve: positive fattens the marks, negative thins them.'},
 {key:'printSoft',label:'Mark softness',min:0,max:1,step:.01,default:0,section:'Material',description:'0 is a crisp filtered edge; 1 softens each mark across half a cell.'},
 {key:'printInvert',label:'Invert',min:0,max:1,step:1,default:0,section:'Material',description:'Off: bright tone makes big marks, like light on dark. On: dark tone makes big marks, like ink on paper.'},
 {key:'printColour',label:'Screen colour',min:0,max:4,step:1,default:0,section:'Material',description:'Layer colour, one palette ink, three added RGB light screens, four overprinted CMYK ink screens, or a retro palette.'},
 {key:'printInk',label:'Ink',min:1,max:6,step:1,default:1,section:'Material',description:'Palette swatch used by Palette ink.'},
 {key:'printPaper',label:'Paper',min:0,max:6,step:1,default:0,section:'Material',description:'0 leaves the gaps transparent; 1–6 fill them with that palette swatch, inside the layer\'s own coverage.'},
 {key:'printArea',label:'Print area',min:0,max:2,step:1,default:0,section:'Material',description:'Everywhere, edges only, or away from edges. Outside the area the layer shows as normal.'},
 {key:'printEdgeWidth',label:'Edge width',min:1,max:64,step:.5,default:12,section:'Material',description:'How far the edge band reaches from an edge, in pixels at 1080 lines.'},
 {key:'printEdgeSense',label:'Edge sensitivity',min:0,max:1,step:.01,default:.5,section:'Material',description:'How small a tone step counts as an edge. Higher finds fainter edges.'},
 {key:'printEdgeFeather',label:'Edge feather',min:0,max:1,step:.01,default:.25,section:'Material',description:'Softness of the boundary between screened and plain.'},
 {key:'printRetro',label:'Retro palette',min:0,max:8,step:1,default:0,section:'Material',description:'The colours used when Screen colour is Retro palette.'},
 {key:'printShimmer',label:'Shimmer',min:0,max:1,step:1,default:0,section:'Motion',description:'On: the dither or blue-noise pattern changes each frame, so the screen shimmers. Off: it holds still.'},
];
/**
 * Split: the layer's colour channels are pulled apart along a direction, so
 * edges grow coloured fringes. Distances are in pixels of a 1080-line frame.
 * Stateless and exactly looping; it never enters the Feedback history. Off by
 * default (Split amount 0 and Channel order RGB).
 */
export const SPLIT_PARAMETERS:ParameterDefinition[]=[
 {key:'splitAmount',label:'Split amount',min:0,max:64,step:.25,default:0,section:'Material',description:'How far the colour channels are pulled apart, in pixels at 1080 lines. 0 is off.'},
 {key:'splitShape',label:'Split shape',min:0,max:5,step:1,default:0,section:'Material',description:'Straight pulls one way, Lens pulls from the centre, Edges only where tone changes, Wave in rippling bands, Twist turns about the centre, Bands jumps in strips.'},
 {key:'splitAngle',label:'Split angle',min:-180,max:180,step:1,default:0,section:'Material',description:'Direction of a Straight, Edges, Wave or Bands split, in degrees.'},
 {key:'splitSamples',label:'Colour smoothness',min:3,max:15,step:1,default:3,section:'Material',description:'How many steps the split is drawn in. 3 gives pure red, green and blue; more is a smooth rainbow.'},
 {key:'splitThreshold',label:'Edge threshold',min:0,max:1,step:.01,default:.15,section:'Material',description:'How strong an edge must be before Edges splits it.'},
 {key:'splitWaves',label:'Waves',min:1,max:24,step:1,default:4,section:'Material',description:'Ripples across the frame for Wave, or strips for Bands.'},
 {key:'splitTravel',label:'Wave travel per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'Whole ripples Wave slides per loop, or eight jumps of Bands for each. The loop closes exactly.'},
 {key:'splitOrder',label:'Channel order',min:0,max:5,step:1,default:0,section:'Material',description:'Which colour channel goes where: RGB leaves them alone, the others swap them.'},
 {key:'splitBlocks',label:'Order blocks',min:0,max:64,step:1,default:0,section:'Material',description:'Breaks the frame into blocks, this many per frame height, each of which may swap its channel order. 0 swaps the whole frame.'},
 {key:'splitChance',label:'Block chance',min:0,max:1,step:.01,default:.5,section:'Material',description:'Share of blocks that swap their channel order.'},
];
/**
 * Gradient map: the layer's brightness is mapped onto a gradient of colours,
 * dark to bright. Off by default (Gradient map 0).
 */
export const GRADIENT_PARAMETERS:ParameterDefinition[]=[
 {key:'gradMix',label:'Gradient map',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the layer\'s colour to its brightness mapped onto a gradient. 0 is off.'},
 {key:'gradPalette',label:'Gradient colours',min:0,max:18,step:1,default:0,section:'Material',description:'0 uses the layer palette, sorted dark to bright; the others are ready-made gradients.'},
 {key:'gradMidpoint',label:'Gradient midpoint',min:.05,max:.95,step:.01,default:.5,section:'Material',description:'The brightness that lands halfway along the gradient. Lower brightens the result; higher darkens it.'},
 {key:'gradRepeat',label:'Gradient repeats',min:1,max:8,step:1,default:1,section:'Material',description:'Runs through the gradient this many times from dark to bright, back and forth, for contour bands of colour.'},
 {key:'gradOffset',label:'Gradient offset',min:0,max:1,step:.01,default:0,section:'Material',description:'Slides the gradient round; a full turn returns to the start.'},
 {key:'gradCycles',label:'Gradient cycles per loop',min:-8,max:8,step:1,default:0,section:'Motion',description:'Whole turns the gradient makes per loop; the loop closes exactly.'},
 {key:'gradKeep',label:'Keep brightness',min:0,max:1,step:1,default:0,section:'Material',description:'Off: the gradient sets the brightness. On: the layer keeps its own brightness and takes only the gradient\'s colour.'},
];
/**
 * Grading: white balance, then a tint in the shadows and one in the highlights.
 * Each keeps the pixel's brightness. Off by default (all amounts 0).
 */
export const GRADE_PARAMETERS:ParameterDefinition[]=[
 {key:'gradeTemperature',label:'Temperature',min:-1,max:1,step:.01,default:0,section:'Material',description:'Warms (positive) or cools (negative) the colour without changing brightness. 0 is off.'},
 {key:'gradeTint',label:'Tint',min:-1,max:1,step:.01,default:0,section:'Material',description:'Moves the colour towards magenta (positive) or green (negative) without changing brightness. 0 is off.'},
 {key:'gradeShadowTint',label:'Shadow tint',min:0,max:1,step:.01,default:0,section:'Material',description:'How strongly the darks take the shadow colour. Brightness is kept, except that a black or near-black colour darkens them. 0 is off.'},
 {key:'gradeShadowColour',label:'Shadow colour',min:1,max:6,step:1,default:1,section:'Material',description:'Palette swatch used for the shadow tint.'},
 {key:'gradeHighlightTint',label:'Highlight tint',min:0,max:1,step:.01,default:0,section:'Material',description:'How strongly the brights take the highlight colour. Brightness is kept, except that a black or near-black colour darkens them. 0 is off.'},
 {key:'gradeHighlightColour',label:'Highlight colour',min:1,max:6,step:1,default:2,section:'Material',description:'Palette swatch used for the highlight tint.'},
];
/**
 * Luma Key: makes part of the layer transparent by its brightness or its hue.
 * Colour and coverage fade together, so the edge has no fringe. Off by default.
 */
export const KEY_PARAMETERS:ParameterDefinition[]=[
 {key:'keyMix',label:'Key',min:0,max:1,step:.01,default:0,section:'Material',description:'How much of the layer outside the key range becomes transparent. 0 is off.'},
 {key:'keyMode',label:'Key by',min:0,max:1,step:1,default:0,section:'Material',description:'Brightness keeps a range of tones; hue keeps one colour.'},
 {key:'keyLow',label:'Key low',min:0,max:1,step:.01,default:.25,section:'Material',description:'Darkest tone kept when keying by brightness.'},
 {key:'keyHigh',label:'Key high',min:0,max:1,step:.01,default:1,section:'Material',description:'Brightest tone kept when keying by brightness.'},
 {key:'keySoftness',label:'Key softness',min:0,max:1,step:.01,default:.1,section:'Material',description:'Feathers the edge of the key.'},
 {key:'keyHue',label:'Key hue',min:0,max:360,step:1,default:120,section:'Material',description:'The colour kept when keying by hue, in degrees round the colour wheel.'},
 {key:'keyHueRange',label:'Hue range',min:1,max:180,step:1,default:40,section:'Material',description:'How far either side of the key hue is kept, in degrees.'},
 {key:'keyInvert',label:'Invert key',min:0,max:1,step:1,default:0,section:'Material',description:'Off keeps the range; on removes it instead.'},
];
/**
 * Warp: waves, noise, ripples, magnets or plasma bend the picture. Off by default (Warp amount 0).
 */
export const WARP_PARAMETERS:ParameterDefinition[]=[
 {key:'bendAmount',label:'Warp amount',min:0,max:1,step:0.005,default:0,section:'Material',description:'How far the picture is bent, as a share of the frame height. 0 is off.'},
 {key:'bendField',label:'Warp type',min:0,max:9,step:1,default:0,section:'Shape',description:'Waves, Noise, Ripple, Magnetic, Plasma, Twirl, Lenses, Zigzag, Panels or Ribbed glass.'},
 {key:'bendScale',label:'Warp scale',min:0.25,max:12,step:0.01,default:3,section:'Shape',description:'How many bends fit across the frame.'},
 {key:'bendAngle',label:'Warp angle',min:-180,max:180,step:1,default:0,section:'Shape',description:'Direction of the bends, in degrees.'},
 {key:'bendCycles',label:'Warp cycles per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'Whole cycles the bends travel per loop; the loop closes exactly.'},
 {key:'bendDetail',label:'Warp detail',min:1,max:5,step:1,default:3,section:'Shape',description:'Layers of finer bends added on top.'},
 {key:'bendPoints',label:'Warp points',min:1,max:8,step:1,default:3,section:'Shape',description:'How many magnets, ripples or lenses there are.'},
 {key:'bendFalloff',label:'Warp falloff',min:0,max:1,step:0.01,default:0.5,section:'Shape',description:'How quickly the bend fades with distance.'},
 {key:'bendChroma',label:'Warp colour fringe',min:0,max:1,step:0.01,default:0,section:'Material',description:'Bends red and blue by different amounts, so edges grow colour fringes.'},
];
/**
 * Liquid: the picture is swirled and melted along flowing currents. Off by default (Liquid amount 0).
 */
export const LIQUID_PARAMETERS:ParameterDefinition[]=[
 {key:'liquidAmount',label:'Liquid amount',min:0,max:1,step:0.005,default:0,section:'Material',description:'How far the picture is pushed along the currents. 0 is off.'},
 {key:'liquidStyle',label:'Liquid style',min:0,max:7,step:1,default:0,section:'Shape',description:'Swirl, Flow, Ridge, Vortex, Chaos, Whirlpools, Melt or Marbled.'},
 {key:'liquidScale',label:'Liquid scale',min:0.25,max:8,step:0.01,default:2,section:'Shape',description:'Size of the currents.'},
 {key:'liquidSteps',label:'Flow steps',min:1,max:16,step:1,default:6,section:'Shape',description:'How many steps the picture follows the currents. More is smoother and slower.'},
 {key:'liquidDetail',label:'Liquid detail',min:1,max:5,step:1,default:3,section:'Shape',description:'Layers of finer currents added on top.'},
 {key:'liquidCycles',label:'Liquid cycles per loop',min:-4,max:4,step:1,default:1,section:'Motion',description:'Whole cycles the currents turn per loop; the loop closes exactly.'},
 {key:'liquidTrail',label:'Liquid trail',min:0,max:1,step:0.01,default:0,section:'Material',description:'Leaves a faint smear behind the flow.'},
 {key:'liquidChroma',label:'Liquid colour fringe',min:0,max:1,step:0.01,default:0,section:'Material',description:'Flows red and blue by different amounts, so edges grow colour fringes.'},
];
/**
 * Luma Warp: the picture is pushed along its own light, or the layer below. Off by default (Luma warp amount 0).
 */
export const LUMA_WARP_PARAMETERS:ParameterDefinition[]=[
 {key:'lumaWarpAmount',label:'Luma warp amount',min:0,max:1,step:0.005,default:0,section:'Material',description:'How far the picture is pushed by light and dark. 0 is off.'},
 {key:'lumaWarpSource',label:'Driven by',min:0,max:1,step:1,default:0,section:'Shape',description:'This layer, or the layer below it.'},
 {key:'lumaWarpChannel',label:'Read from',min:0,max:4,step:1,default:0,section:'Shape',description:'Brightness, red, green, blue or saturation.'},
 {key:'lumaWarpMode',label:'Luma direction',min:0,max:2,step:1,default:0,section:'Shape',description:'Push along an angle, along edges or along contours.'},
 {key:'lumaWarpAngle',label:'Luma angle',min:-180,max:180,step:1,default:90,section:'Shape',description:'Direction of the push, in degrees.'},
 {key:'lumaWarpThreshold',label:'Luma threshold',min:0,max:1,step:0.01,default:0,section:'Material',description:'Tones below this are left alone.'},
 {key:'lumaWarpSoft',label:'Luma softness',min:0,max:1,step:0.01,default:0.35,section:'Material',description:'Softens the start of the push.'},
 {key:'lumaWarpChroma',label:'Luma colour fringe',min:0,max:1,step:0.01,default:0,section:'Material',description:'Pushes red and blue by different amounts, so edges grow colour fringes.'},
];
/**
 * Polar: wraps the picture into a circle or unrolls a circle. Off by default (Polar amount 0).
 */
export const POLAR_PARAMETERS:ParameterDefinition[]=[
 {key:'polarAmount',label:'Polar amount',min:0,max:1,step:0.005,default:0,section:'Material',description:'How far the picture is wrapped. 0 is off.'},
 {key:'polarMode',label:'Polar type',min:0,max:3,step:1,default:0,section:'Shape',description:'Wraps the picture into a circle, unrolls a circle into a strip, lines an endless tunnel with it, or winds it into a spiral of itself without end.'},
 {key:'polarRepeats',label:'Polar repeats',min:1,max:12,step:1,default:1,section:'Shape',description:'How many times the picture goes round, each beside its mirror image.'},
 {key:'polarCentreX',label:'Polar centre X',min:-0.5,max:0.5,step:0.005,default:0,section:'Shape',description:'Horizontal position of the centre, as a share of the frame height.'},
 {key:'polarCentreY',label:'Polar centre Y',min:-0.5,max:0.5,step:0.005,default:0,section:'Shape',description:'Vertical position of the centre.'},
 {key:'polarTwist',label:'Polar twist',min:-4,max:4,step:0.01,default:0,section:'Shape',description:'Turns the picture further around the centre the further out it is.'},
 {key:'polarTravel',label:'Tunnel travel per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'How far you fly in per loop, in whole pictures. The loop closes exactly.'},
];
/**
 * Mirror: reflects the picture into halves, quarters or wedges. Off by default (Mirror amount 0).
 */
export const MIRROR_PARAMETERS:ParameterDefinition[]=[
 {key:'mirrorAmount',label:'Mirror amount',min:0,max:1,step:0.01,default:0,section:'Material',description:'How much of the mirrored picture shows. 0 is off.'},
 {key:'mirrorMode',label:'Mirror type',min:0,max:5,step:1,default:0,section:'Shape',description:'Left-right, top-bottom, four-way, kaleidoscope, mirrored tiles or triangles.'},
 {key:'mirrorSegments',label:'Mirror segments',min:2,max:16,step:1,default:6,section:'Shape',description:'Wedges in the kaleidoscope, or how small Tiles and Triangles are.'},
 {key:'mirrorAngle',label:'Mirror angle',min:-180,max:180,step:1,default:0,section:'Shape',description:'Turns the mirror lines, in degrees.'},
 {key:'mirrorTurns',label:'Mirror turns per loop',min:-8,max:8,step:1,default:0,section:'Motion',description:'Whole turns the mirror makes per loop; the loop closes exactly.'},
];
/** LED wall: the picture rebuilt as a grid of glowing LEDs. Off by default (LED wall 0). */
export const LED_PARAMETERS:ParameterDefinition[]=[
 {key:'ledAmount',label:'LED wall',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to a wall of LEDs. 0 is off.'},
 {key:'ledSize',label:'LED pitch',min:2,max:64,step:.25,default:10,section:'Shape',description:'Distance between LEDs, in pixels at 1080 lines.'},
 {key:'ledDot',label:'LED size',min:.2,max:1,step:.01,default:.75,section:'Shape',description:'How much of each cell the LED fills.'},
 {key:'ledShape',label:'LED shape',min:0,max:2,step:1,default:0,section:'Shape',description:'Round, square or stripes.'},
 {key:'ledBrightness',label:'LED brightness',min:.5,max:4,step:.01,default:1.5,section:'Material',description:'How hard the LEDs shine.'},
 {key:'ledGaps',label:'LED background',min:0,max:7,step:1,default:1,section:'Material',description:'What shows between the LEDs: transparent, black or a palette swatch.'},
 {key:'ledDead',label:'Dead LEDs',min:0,max:.2,step:.001,default:0,section:'Material',description:'The share of LEDs that stay dark.'},
 {key:'ledScan',label:'LED scan lines',min:0,max:1,step:.01,default:0,section:'Material',description:'Darkens alternate rows, like a scanned display.'},
 {key:'ledFlicker',label:'LED flicker',min:0,max:1,step:.01,default:0,section:'Motion',description:'Each LED shimmers a little. Loops close exactly.'},
 {key:'ledGlow',label:'LED glow',min:0,max:1,step:.01,default:0,section:'Material',description:'Light spilling from the LEDs onto the wall around them.'},
];
/** Characters: the picture rebuilt from text characters. Off by default (Characters 0). */
export const CHAR_PARAMETERS:ParameterDefinition[]=[
 {key:'charAmount',label:'Characters',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to text characters. 0 is off.'},
 {key:'charSize',label:'Character size',min:4,max:96,step:.25,default:16,section:'Shape',description:'Height of one character cell, in pixels at 1080 lines.'},
 {key:'charSet',label:'Character set',min:0,max:9,step:1,default:0,section:'Shape',description:'The characters used. Edges draws strokes along edges, Arrows point toward the light and Maze is random diagonals.'},
 {key:'charWeight',label:'Weight',min:0,max:1,step:.01,default:0,section:'Shape',description:'Fattens the characters.'},
 {key:'charColour',label:'Character colour',min:0,max:1,step:1,default:0,section:'Material',description:'Layer colour or one palette ink.'},
 {key:'charInk',label:'Character ink',min:1,max:6,step:1,default:1,section:'Material',description:'Palette swatch used by Palette ink.'},
 {key:'charGaps',label:'Character background',min:0,max:7,step:1,default:1,section:'Material',description:'What shows behind the characters: transparent, black or a palette swatch.'},
 {key:'charBrightness',label:'Brightness',min:1,max:8,step:.01,default:3,section:'Material',description:'Lifts dark characters, up to this many times. Colours never wash out.'},
 {key:'charContrast',label:'Character contrast',min:.5,max:3,step:.01,default:1,section:'Material',description:'Stretches the tone that picks each character.'},
 {key:'charSwaps',label:'Character swaps per loop',min:0,max:32,step:1,default:0,section:'Motion',description:'How often characters change to a different one, per loop. Loops close exactly.'},
 {key:'charSwapChance',label:'Swap chance',min:0,max:1,step:.01,default:.05,section:'Material',description:'The share of cells that swap each time.'},
 {key:'charFill',label:'Cell light',min:0,max:1,step:.01,default:0,section:'Material',description:'Lights the space behind each character in its own colour.'},
 {key:'charGlow',label:'Character glow',min:0,max:1,step:.01,default:0,section:'Material',description:'Light spilling from the characters.'},
];
/** Tiles: the picture rebuilt from mosaic tiles, bricks or beads. Off by default (Tiles 0). */
export const TILE_PARAMETERS:ParameterDefinition[]=[
 {key:'tileAmount',label:'Tiles',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to tiles. 0 is off.'},
 {key:'tileStyle',label:'Tile style',min:0,max:6,step:1,default:0,section:'Shape',description:'Mosaic, Brick, Beads, Hexagons, Facets, Glass blocks or Sequins.'},
 {key:'tileSize',label:'Tile size',min:3,max:96,step:.25,default:18,section:'Shape',description:'Height of one tile, in pixels at 1080 lines.'},
 {key:'tileGrout',label:'Grout width',min:0,max:.5,step:.01,default:.12,section:'Shape',description:'The gap between tiles, as a share of a tile.'},
 {key:'tileGaps',label:'Grout colour',min:0,max:7,step:1,default:1,section:'Material',description:'What fills the grout: transparent, black or a palette swatch.'},
 {key:'tileRelief',label:'Tile relief',min:0,max:1,step:.01,default:.5,section:'Material',description:'How much each tile is lit as a raised block.'},
 {key:'tileLight',label:'Light angle',min:-180,max:180,step:1,default:135,section:'Material',description:'The direction the relief light comes from, in degrees.'},
 {key:'tileShine',label:'Shine',min:0,max:1,step:.01,default:0,section:'Material',description:'Highlights where a tile leans toward the light.'},
 {key:'tileJitter',label:'Irregularity',min:0,max:1,step:.01,default:.3,section:'Material',description:'How far each mosaic tile strays from the grid.'},
];
/** VHS: worn videotape with wobbling lines, bleeding colour, noise bands and a torn bottom edge. Off by default (VHS 0). */
export const VHS_PARAMETERS:ParameterDefinition[]=[
 {key:'vhsAmount',label:'VHS',min:0,max:1,step:0.01,default:0,section:'Material',description:'Blends from the plain layer to worn videotape. 0 is off.'},
 {key:'vhsTracking',label:'Tracking wobble',min:0,max:1,step:0.01,default:0.4,section:'Material',description:'How far lines wobble, and how often they tear.'},
 {key:'vhsBleed',label:'Colour bleed',min:0,max:1,step:0.01,default:0.5,section:'Material',description:'How far colour smears sideways from edges.'},
 {key:'vhsNoise',label:'Noise bands',min:0,max:1,step:0.01,default:0.3,section:'Material',description:'Grain, noisy bands and white dropouts.'},
 {key:'vhsHeadSwitch',label:'Head switching',min:0,max:1,step:0.01,default:0.4,section:'Material',description:'How torn and shifted the bottom edge of the picture is.'},
 {key:'vhsAge',label:'Tape age',min:0,max:1,step:0.01,default:0.3,section:'Material',description:'Overall wear: softer, ringing edges and faded, warmer colour.'},
 {key:'vhsRoll',label:'Rolling bar per loop',min:0,max:8,step:1,default:0,section:'Motion',description:'How many times a rolling bar crosses the picture per loop. Loops close exactly.'},
];
/** Dropout: bands of the picture drop out to black, noise or a held line. Off by default (Dropout 0). */
export const DROP_PARAMETERS:ParameterDefinition[]=[
 {key:'dropAmount',label:'Dropout',min:0,max:1,step:0.01,default:0,section:'Material',description:'Blends from the plain layer to dropouts. 0 is off.'},
 {key:'dropChance',label:'Dropout chance',min:0,max:1,step:0.01,default:0.15,section:'Material',description:'The chance, each frame, that a dropout starts.'},
 {key:'dropBands',label:'Dropout bands',min:1,max:20,step:1,default:8,section:'Shape',description:'How many bands the picture is cut into.'},
 {key:'dropFill',label:'Dropout fill',min:0,max:5,step:1,default:0,section:'Material',description:'What a dropout shows: black, noise, a held line, the band slid sideways, smeared across, or in the wrong colours.'},
 {key:'dropVary',label:'Unevenness',min:0,max:1,step:0.01,default:0,section:'Shape',description:'Varies the height of the bands, and cuts some to part of the width.'},
 {key:'dropBurst',label:'Burst length',min:1,max:8,step:1,default:3,section:'Motion',description:'How many frames a dropout lasts. Loops close exactly.'},
];
/** CRT: an old tube screen with curved glass, scan lines, a colour mask and dark corners. Off by default (CRT 0). */
export const CRT_PARAMETERS:ParameterDefinition[]=[
 {key:'crtAmount',label:'CRT',min:0,max:1,step:0.01,default:0,section:'Material',description:'Blends from the plain layer to a tube screen. 0 is off.'},
 {key:'crtCurve',label:'Screen curve',min:0,max:0.5,step:0.01,default:0.15,section:'Shape',description:'How far the glass bulges.'},
 {key:'crtLines',label:'Scan lines',min:120,max:1080,step:1,default:480,section:'Shape',description:'How many scan lines the screen has.'},
 {key:'crtLineDepth',label:'Scan line depth',min:0,max:1,step:0.01,default:0.5,section:'Material',description:'How dark the gaps between scan lines are.'},
 {key:'crtMask',label:'Screen mask',min:0,max:3,step:1,default:1,section:'Shape',description:'None, Stripes, Slots or Dots.'},
 {key:'crtMaskSize',label:'Mask size',min:1,max:12,step:0.25,default:5,section:'Shape',description:'Size of one mask cell, in pixels at 1080 lines.'},
 {key:'crtCorners',label:'Dark corners',min:0,max:1,step:0.01,default:0.4,section:'Material',description:'How much the corners of the screen darken.'},
 {key:'crtBezel',label:'Outside the screen',min:0,max:1,step:1,default:1,section:'Material',description:'What shows beyond the curved glass: transparent or black.'},
 {key:'crtBrightness',label:'CRT brightness',min:0.5,max:3,step:0.01,default:1.3,section:'Material',description:'Makes up for the light the lines and mask take away.'},
 {key:'crtGlow',label:'Glass glow',min:0,max:1,step:0.01,default:0,section:'Material',description:'Light spilling through the glass around bright parts.'},
 {key:'crtPhosphor',label:'Phosphor',min:0,max:4,step:1,default:0,section:'Material',description:'Full colour, or one phosphor: green, amber, white or blue.'},
];
/** JPEG damage: heavy picture compression with blocky detail, smeared colour and broken blocks. Off by default (JPEG damage 0). */
export const JPEG_PARAMETERS:ParameterDefinition[]=[
 {key:'jpegAmount',label:'JPEG damage',min:0,max:1,step:0.01,default:0,section:'Material',description:'Blends from the plain layer to compression damage. 0 is off.'},
 {key:'jpegQuality',label:'Quality',min:0,max:1,step:0.01,default:0.05,section:'Material',description:'How much detail survives. Low is blockier.'},
 {key:'jpegBlock',label:'Block size',min:4,max:64,step:0.25,default:24,section:'Shape',description:'Size of one block, in pixels at 1080 lines.'},
 {key:'jpegChroma',label:'Colour damage',min:0,max:1,step:0.01,default:0.8,section:'Material',description:'How much colour is smeared and lost.'},
 {key:'jpegGlitch',label:'Broken blocks',min:0,max:1,step:0.01,default:0.12,section:'Material',description:'The share of blocks replaced with other blocks.'},
 {key:'jpegSlips',label:'Stream errors',min:0,max:1,step:0.01,default:0,section:'Material',description:'Rows of blocks slide out of place in the wrong colours, as when a file is cut short.'},
 {key:'jpegGlitchSwaps',label:'Block changes per loop',min:0,max:32,step:2,default:4,section:'Motion',description:'How often the damage changes, per loop, in steps of 2 so loops close exactly.'},
];
/** Databend: treats the picture as sound, with echoes, combs, folds, stutters and corruption. Off by default (Databend 0). */
export const DATABEND_PARAMETERS:ParameterDefinition[]=[
 {key:'databendAmount',label:'Databend',min:0,max:1,step:0.01,default:0,section:'Material',description:'Blends from the plain layer to the bent picture. 0 is off.'},
 {key:'databendMode',label:'Databend mode',min:0,max:5,step:1,default:0,section:'Shape',description:'Echo, Comb, Fold, Stutter, Corrupt or Slip.'},
 {key:'databendAxis',label:'Direction',min:0,max:2,step:1,default:2,section:'Shape',description:'Across, Down or Wrap.'},
 {key:'databendDistance',label:'Distance',min:1,max:960,step:0.5,default:120,section:'Shape',description:'How far each echo or fold reaches, in pixels at 1080 lines.'},
 {key:'databendRows',label:'Row height',min:1,max:120,step:1,default:1,section:'Shape',description:'How tall the damaged rows are, in pixels at 1080 lines.'},
 {key:'databendRepeats',label:'Repeats',min:1,max:8,step:1,default:4,section:'Material',description:'How many echoes, or slips.'},
 {key:'databendFeedback',label:'Feedback',min:0,max:0.95,step:0.01,default:0.55,section:'Material',description:'How much of each echo feeds the next.'},
 {key:'databendSplit',label:'Channel split',min:0,max:1,step:0.01,default:0.33,section:'Material',description:'How far the colour channels are pulled apart.'},
 {key:'databendDepth',label:'Depth',min:0,max:1,step:0.01,default:0.25,section:'Material',description:'How deep the damage cuts into the picture.'},
 {key:'databendCycles',label:'Cycles per loop',min:0,max:16,step:1,default:1,section:'Motion',description:'How many times Comb sweeps, or Stutter and Slip jump, per loop. Loops close exactly.'},
];
/** Pixel sort: sorts runs of pixels by brightness, hue or saturation into long streaks. Off by default (Pixel sort 0). */
export const SORT_PARAMETERS:ParameterDefinition[]=[
 {key:'sortAmount',label:'Pixel sort',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the sorted picture. 0 is off.'},
 {key:'sortShape',label:'Shape',min:0,max:2,step:1,default:0,section:'Shape',description:'Sort across, out along rays from a centre or around it in rings.'},
 {key:'sortAngle',label:'Angle',min:-180,max:180,step:.5,default:90,section:'Shape',description:'The direction of the sort lines, in degrees.'},
 {key:'sortCentreX',label:'Centre X',min:-0.5,max:0.5,step:.01,default:0,section:'Shape',description:'Where rays leave or rings circle, across the frame.'},
 {key:'sortCentreY',label:'Centre Y',min:-0.5,max:0.5,step:.01,default:0,section:'Shape',description:'Where rays leave or rings circle, up the frame.'},
 {key:'sortBy',label:'Sort by',min:0,max:2,step:1,default:0,section:'Material',description:'The order within each run: by Brightness, Hue or Saturation. The range always picks pixels by brightness.'},
 {key:'sortLow',label:'Low',min:0,max:1,step:.01,default:0.08,section:'Material',description:'The darkest pixels that get sorted, by brightness.'},
 {key:'sortHigh',label:'High',min:0,max:1,step:.01,default:1,section:'Material',description:'The brightest pixels that get sorted, by brightness.'},
 {key:'sortInvert',label:'Invert range',min:0,max:1,step:1,default:0,section:'Material',description:'Sorts the pixels whose brightness is outside the range instead.'},
 {key:'sortReverse',label:'Reverse',min:0,max:1,step:1,default:0,section:'Material',description:'Sorts from high to low instead of low to high.'},
 {key:'sortLength',label:'Max run',min:2,max:2048,step:1,default:400,section:'Shape',description:'The longest streak, in pixels at 1080 lines.'},
 {key:'sortUneven',label:'Uneven runs',min:0,max:1,step:.01,default:0,section:'Shape',description:'Lets streaks end at different places from line to line.'},
 {key:'sortChance',label:'Chance',min:0,max:1,step:.01,default:1,section:'Material',description:'The share of runs that get sorted.'},
 {key:'sortSwing',label:'Range swing per loop',min:0,max:8,step:1,default:0,section:'Motion',description:'How many times the range swings up and down per loop. Loops close exactly.'},
 {key:'sortSwingDepth',label:'Swing depth',min:0,max:0.5,step:.01,default:0.15,section:'Material',description:'How far the range swings.'},
 {key:'sortSpin',label:'Spin per loop',min:-8,max:8,step:1,default:0,section:'Motion',description:'Whole turns of the sort lines per loop. Loops close exactly.'},
];
/** Datamosh: the picture dragged along by its own motion, as in a broken video stream. Off by default (Datamosh 0). */
export const MOSH_PARAMETERS:ParameterDefinition[]=[
 {key:'moshAmount',label:'Datamosh',min:0,max:1,step:.01,default:0,section:'Material',description:'How much of the picture breaks. Low amounts break patches of it; 0 is off.'},
 {key:'moshPush',label:'Push',min:0,max:8,step:.05,default:2,section:'Motion',description:'How far motion drags the old picture. 1 follows the movement; more overshoots and smears.'},
 {key:'moshBlock',label:'Block size',min:8,max:120,step:.5,default:24,section:'Shape',description:'The size of the blocks that move together, in pixels at 1080 lines.'},
 {key:'moshSmooth',label:'Melt',min:0,max:1,step:.01,default:0,section:'Shape',description:'Blends the motion between blocks, from hard torn squares to a liquid drag.'},
 {key:'moshWrong',label:'Errors',min:0,max:1,step:.01,default:.06,section:'Material',description:'The share of blocks that follow the wrong motion.'},
 {key:'moshDetail',label:'Ghost edges',min:0,max:1,step:.01,default:.3,section:'Material',description:'How much of the live picture shows through as edges.'},
 {key:'moshJump',label:'Cut to',min:0,max:1,step:.01,default:0,section:'Motion',description:'Starts each run from another moment of the loop, so one picture melts under the motion of another. 0 and 1 are this moment.'},
 {key:'moshHold',label:'Repeat motion',min:1,max:24,step:1,default:1,section:'Motion',description:'Frames each movement is repeated for, so it keeps pushing the same way.'},
 {key:'moshKeys',label:'Resets per loop',min:1,max:16,step:1,default:4,section:'Motion',description:'How often the whole picture comes back. Loops close exactly.'},
 {key:'moshHeal',label:'Heal',min:0,max:1,step:.01,default:.2,section:'Motion',description:'The last part of each run, over which blocks return to the live picture one by one.'},
];
/** Depth: reads a height out of the picture's own light and looks at it from an angle. Off by default (Depth 0). */
export const POP_PARAMETERS:ParameterDefinition[]=[
 {key:'popAmount',label:'Depth',min:0,max:1,step:.01,default:0,section:'Shape',description:'How far the picture stands out of the screen. 0 is off.'},
 {key:'popFrom',label:'Near',min:0,max:2,step:1,default:0,section:'Shape',description:'What stands nearest: bright parts, dark parts or warm colours.'},
 {key:'popSoft',label:'Smooth',min:0,max:1,step:.01,default:.35,section:'Shape',description:'Rounds the shapes. Low keeps every fine edge as a ridge.'},
 {key:'popSteps',label:'Paper layers',min:0,max:16,step:1,default:0,section:'Shape',description:'Cuts the depth into flat stacked sheets. 0 is smooth.'},
 {key:'popBulge',label:'Perspective',min:0,max:1,step:.01,default:.3,section:'Shape',description:'Near parts swell out from the middle of the frame.'},
 {key:'popTiltX',label:'Look sideways',min:-1,max:1,step:.01,default:0,section:'Shape',description:'Leans the view left or right.'},
 {key:'popTiltY',label:'Look up / down',min:-1,max:1,step:.01,default:.15,section:'Shape',description:'Leans the view up or down.'},
 {key:'popSway',label:'Sway',min:0,max:1,step:.01,default:.3,section:'Motion',description:'The view circles slowly, so the depth shows.'},
 {key:'popTurns',label:'Sways per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'Whole circles per loop; the loop closes exactly.'},
 {key:'popLight',label:'Light',min:0,max:1,step:.01,default:.6,section:'Material',description:'Lights the slopes from one side.'},
 {key:'popShadow',label:'Shadow',min:0,max:1,step:.01,default:.5,section:'Material',description:'Near parts cast shadows on what is behind them.'},
 {key:'popLightAngle',label:'Light from',min:-180,max:180,step:.5,default:120,section:'Material',description:'Where the light comes from, in degrees. 90 is above.'},
 {key:'popFog',label:'Fade to black',min:0,max:1,step:.01,default:.2,section:'Material',description:'Far parts sink into the dark.'},
 {key:'popShow',label:'Show',min:0,max:1,step:1,default:0,section:'Material',description:'The picture, or the depth map itself: white is near.'},
];
/** Raster lines: the picture redrawn as a tilted sheet of scan lines that its light pushes up. Off by default (Raster lines 0). */
export const RASTER_PARAMETERS:ParameterDefinition[]=[
 {key:'rasterAmount',label:'Raster lines',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the lines. 0 is off.'},
 {key:'rasterHeight',label:'Height',min:-1,max:1,step:.01,default:.4,section:'Shape',description:'How far bright parts rise. Below 0 they sink.'},
 {key:'rasterLines',label:'Lines',min:8,max:200,step:1,default:96,section:'Shape',description:'How many lines draw the picture.'},
 {key:'rasterWidth',label:'Line width',min:.5,max:8,step:.05,default:2,section:'Shape',description:'In pixels at 1080 lines.'},
 {key:'rasterTilt',label:'Lean back',min:0,max:80,step:.5,default:48,section:'Shape',description:'How far the sheet lies back, in degrees.'},
 {key:'rasterTurn',label:'Turn',min:-45,max:45,step:.5,default:0,section:'Shape',description:'Turns the sheet sideways, in degrees.'},
 {key:'rasterSoft',label:'Smooth',min:0,max:1,step:.01,default:.35,section:'Shape',description:'Rounds the hills. Low is jagged.'},
 {key:'rasterSurface',label:'Surface',min:0,max:1,step:.01,default:.06,section:'Material',description:'The picture between the lines. 0 is black.'},
 {key:'rasterColour',label:'Line colour',min:0,max:2,step:1,default:0,section:'Material',description:'The picture, white, or the layer palette by height.'},
 {key:'rasterScroll',label:'Scroll',min:-120,max:120,step:1,default:0,section:'Motion',description:'Lines passing any point per loop, over the still hills. Loops close exactly.'},
 {key:'rasterSway',label:'Sway',min:0,max:30,step:.5,default:8,section:'Motion',description:'The sheet turns from side to side by this many degrees.'},
 {key:'rasterTurns',label:'Sways per loop',min:1,max:8,step:1,default:1,section:'Motion',description:'Whole sways per loop; the loop closes exactly.'},
];
/** Point cloud: the picture as thousands of glowing dots hung in space. Off by default (Point cloud 0). */
export const POINTS_PARAMETERS:ParameterDefinition[]=[
 {key:'pointsAmount',label:'Point cloud',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the dots. 0 is off.'},
 {key:'pointsForm',label:'Form',min:0,max:2,step:1,default:0,section:'Shape',description:'The dots hang on a flat sheet, a ball or the walls of a tunnel.'},
 {key:'pointsDots',label:'Dots',min:30,max:330,step:1,default:190,section:'Shape',description:'Rows of dots. More is finer.'},
 {key:'pointsSize',label:'Dot size',min:.5,max:16,step:.1,default:3,section:'Shape',description:'In pixels at 1080 lines. Bright dots are larger.'},
 {key:'pointsHeight',label:'Height',min:-1.5,max:1.5,step:.01,default:.6,section:'Shape',description:'How far bright parts come forward. Below 0 they sink.'},
 {key:'pointsSoft',label:'Smooth',min:0,max:1,step:.01,default:.25,section:'Shape',description:'Rounds the hills. Low follows every fine edge.'},
 {key:'pointsScatter',label:'Scatter',min:0,max:1.5,step:.01,default:.06,section:'Shape',description:'Loosens the dots into a drifting swarm.'},
 {key:'pointsTilt',label:'Lean',min:-90,max:90,step:.5,default:-22,section:'Shape',description:'Leans the cloud forward or back, in degrees. Steers the far end of a tunnel.'},
 {key:'pointsTurn',label:'Turn',min:-90,max:90,step:.5,default:0,section:'Shape',description:'Turns the cloud sideways, in degrees.'},
 {key:'pointsBlur',label:'Lens blur',min:0,max:1,step:.01,default:.25,section:'Material',description:'Dots out of focus open into soft discs.'},
 {key:'pointsFocus',label:'Focus',min:-1,max:1,step:.01,default:.1,section:'Material',description:'Which depth is sharp: far, middle or near.'},
 {key:'pointsFog',label:'Fade to black',min:0,max:1,step:.01,default:.5,section:'Material',description:'Far dots sink into the dark.'},
 {key:'pointsGlow',label:'Glow',min:0,max:1.5,step:.01,default:.4,section:'Material',description:'Light spills from the dots.'},
 {key:'pointsColour',label:'Dot colour',min:0,max:2,step:1,default:0,section:'Material',description:'The picture, white, or the layer palette by height.'},
 {key:'pointsSway',label:'Sway',min:0,max:60,step:.5,default:14,section:'Motion',description:'The cloud turns from side to side by this many degrees.'},
 {key:'pointsTurns',label:'Sways per loop',min:1,max:8,step:1,default:1,section:'Motion',description:'Whole sways per loop; the loop closes exactly.'},
 {key:'pointsSpins',label:'Spins per loop',min:-4,max:4,step:1,default:0,section:'Motion',description:'Whole turns per loop; the loop closes exactly.'},
 {key:'pointsTravel',label:'Tunnel travel per loop',min:-6,max:6,step:1,default:1,section:'Motion',description:'How many tunnel lengths you fly per loop; the loop closes exactly.'},
];
/** Neon trails: the picture's edges as glowing lines with hairs of light combed out of them. Off by default (Neon trails 0). */
export const NEON_PARAMETERS:ParameterDefinition[]=[
 {key:'neonAmount',label:'Neon trails',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the lines. 0 is off.'},
 {key:'neonDetail',label:'Detail',min:0,max:1,step:.01,default:.3,section:'Shape',description:'Low draws only the big outlines, high every fine edge.'},
 {key:'neonWidth',label:'Line width',min:1,max:8,step:.1,default:2.5,section:'Shape',description:'In pixels at 1080 lines.'},
 {key:'neonLine',label:'Lines',min:0,max:2,step:.01,default:1,section:'Material',description:'How bright the edge lines are.'},
 {key:'neonTrail',label:'Hairs',min:0,max:2,step:.01,default:.8,section:'Material',description:'How bright the hairs are.'},
 {key:'neonLength',label:'Hair length',min:0,max:1,step:.01,default:.35,section:'Shape',description:'How far the hairs reach.'},
 {key:'neonHair',label:'Strands',min:0,max:1,step:.01,default:.8,section:'Shape',description:'From one soft smear to separate hairs.'},
 {key:'neonFlow',label:'Flow',min:0,max:3,step:1,default:0,section:'Shape',description:'Which way the hairs lie: swirls, a wind, outward or a spiral.'},
 {key:'neonAngle',label:'Wind direction',min:-180,max:180,step:.5,default:90,section:'Shape',description:'In degrees. 90 is up.'},
 {key:'neonCurl',label:'Curl',min:0,max:2,step:.01,default:.6,section:'Shape',description:'How much the hairs wander off their way.'},
 {key:'neonScale',label:'Swirl size',min:.5,max:10,step:.1,default:2.5,section:'Shape',description:'Low is wide sweeps, high is tight curls.'},
 {key:'neonGlow',label:'Glow',min:0,max:1.5,step:.01,default:.45,section:'Material',description:'Light spills from the lines.'},
 {key:'neonPicture',label:'Picture',min:0,max:1,step:.01,default:.05,section:'Material',description:'How much of the picture stays behind the lines.'},
 {key:'neonColour',label:'Line colour',min:0,max:3,step:1,default:0,section:'Material',description:'The picture, white, the layer palette or a moving spectrum.'},
 {key:'neonCycles',label:'Sways per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'The hairs wave as if under water. Whole sways per loop; the loop closes exactly.'},
 {key:'neonPulses',label:'Pulses per loop',min:-16,max:16,step:1,default:3,section:'Motion',description:'Pulses of light running out along the hairs. 0 is steady.'},
];
/** Light rays: shafts of light from the bright parts, away from a point. Off by default (Light rays 0). */
export const RAY_PARAMETERS:ParameterDefinition[]=[
 {key:'rayAmount',label:'Light rays',min:0,max:2,step:.01,default:0,section:'Material',description:'How strong the shafts are. 0 is off.'},
 {key:'rayLength',label:'Length',min:.05,max:1,step:.01,default:.7,section:'Shape',description:'How far the light reaches.'},
 {key:'rayFrom',label:'Threshold',min:0,max:.95,step:.01,default:.4,section:'Material',description:'Only parts brighter than this throw light.'},
 {key:'rayStreaks',label:'Shafts',min:0,max:1,step:.01,default:.5,section:'Shape',description:'Splits the light into separate beams.'},
 {key:'rayX',label:'Centre X',min:-1,max:1,step:.005,default:0,section:'Shape',description:'Where the light comes from, across the frame. Past 0.5 is outside it.'},
 {key:'rayY',label:'Centre Y',min:-1,max:1,step:.005,default:0,section:'Shape',description:'Where the light comes from, up the frame. Past 0.5 is outside it.'},
 {key:'rayWhite',label:'White light',min:0,max:1,step:.01,default:0,section:'Material',description:'From the colours of the picture to plain white.'},
 {key:'rayDim',label:'Dim picture',min:0,max:1,step:.01,default:.2,section:'Material',description:'Darkens the picture, so the light carries it.'},
 {key:'raySway',label:'Sway',min:0,max:1,step:.01,default:.2,section:'Motion',description:'The light circles round its centre.'},
 {key:'rayTurns',label:'Turns per loop',min:-8,max:8,step:1,default:1,section:'Motion',description:'Whole turns of the light and its shafts per loop; the loop closes exactly.'},
];
/** Strata: adds up brightness along rays and draws the total as glowing contour lines. Off by default (Strata 0). */
export const STRATA_PARAMETERS:ParameterDefinition[]=[
 {key:'strataAmount',label:'Strata',min:0,max:1,step:.01,default:0,section:'Material',description:'Blends from the plain layer to the lines. 0 is off.'},
 {key:'strataShape',label:'Shape',min:0,max:1,step:1,default:0,section:'Shape',description:'Lines build up along parallel rays, or along a fan from a centre.'},
 {key:'strataAngle',label:'Angle',min:-180,max:180,step:.5,default:90,section:'Shape',description:'The direction lines build up in, in degrees.'},
 {key:'strataCentreX',label:'Centre X',min:-1,max:1,step:.005,default:0,section:'Shape',description:'Where the fan starts, across the frame. Past 0.5 is outside it.'},
 {key:'strataCentreY',label:'Centre Y',min:-1,max:1,step:.005,default:-.5,section:'Shape',description:'Where the fan starts, up the frame. Past 0.5 is outside it.'},
 {key:'strataPivot',label:'Pivot',min:-1,max:1,step:.005,default:0,section:'Shape',description:'Slides the calm line that everything flows away from.'},
 {key:'strataDensity',label:'Density',min:0,max:1,step:.005,default:.5,section:'Shape',description:'How many lines the same brightness makes.'},
 {key:'strataWidth',label:'Line width',min:.5,max:6,step:.05,default:1.5,section:'Shape',description:'In pixels at 1080 lines.'},
 {key:'strataCarry',label:'Carry',min:0,max:1,step:.01,default:.2,section:'Shape',description:'0 runs lines straight on past the subject; higher repeats them outward.'},
 {key:'strataBlack',label:'Black level',min:0,max:.9,step:.005,default:.03,section:'Material',description:'Anything darker adds nothing. Raise it to clear a grey background.'},
 {key:'strataFill',label:'Fill',min:0,max:1,step:.01,default:.15,section:'Material',description:'Colour between the lines.'},
 {key:'strataShade',label:'Shade',min:0,max:1,step:.01,default:0,section:'Material',description:'Lets the light and shadow of the layer show through, so a face or a form reads under the lines.'},
 {key:'strataGround',label:'Ground',min:0,max:1,step:.01,default:1,section:'Material',description:'Black behind the lines where the layer was. 0 floats the lines over the layers below.'},
 {key:'strataDots',label:'Dots',min:0,max:1,step:.01,default:0,section:'Material',description:'Breaks the most crowded lines into sparkle.'},
 {key:'strataColours',label:'Colours',min:0,max:19,step:1,default:0,section:'Material',description:'The layer palette, or a ready-made set.'},
 {key:'strataSpread',label:'Colour spread',min:0,max:4,step:.01,default:1,section:'Material',description:'How quickly the colours change from line to line.'},
 {key:'strataFlow',label:'Flow',min:-240,max:240,step:1,default:20,section:'Motion',description:'Lines passing any point per loop, away from the pivot or towards it. Loops close exactly.'},
 {key:'strataColourFlow',label:'Colour flow',min:-16,max:16,step:1,default:1,section:'Motion',description:'Whole turns of the colours per loop. Loops close exactly.'},
 {key:'strataPush',label:'Push',min:0,max:4,step:.01,default:0,section:'Motion',description:'Shoves every line outward by this many lines. Made for sound and MIDI.'},
 {key:'strataSafety',label:'Safety',min:0,max:2,step:1,default:1,section:'Motion',description:'Caps the two flows: Gentle 3 lines a second, Show 8, Open no cap. It does not cover Push, animated controls or a fast source, and no setting is a certified photosensitivity test.'},
];
export const FINISH_PARAMETERS:ParameterDefinition[]=[
 {key:'toneContrast',label:'Tonal contrast',min:.5,max:2,step:.01,default:1,section:'Material',description:'Luminance contrast around the pivot, preserving colour ratios.'},
 {key:'tonePivot',label:'Contrast pivot',min:.05,max:.75,step:.01,default:.18,section:'Material',description:'Anchor for Tonal contrast. Neutral contrast leaves the pivot inactive.'},
 {key:'toneGamma',label:'Midtone gamma',min:.5,max:2,step:.01,default:1,section:'Material',description:'Raises or lowers midtones before highlight compression.'},
 {key:'shadowLift',label:'Shadow lift',min:-.25,max:.25,step:.005,default:0,section:'Material',description:'Opens or deepens the shadows without changing alpha.'},
 {key:'highlightRoll',label:'Highlight compression',min:0,max:1,step:.01,default:0,section:'Material',description:'A smooth shoulder that retains bright colour detail.'},
 {key:'vibrance',label:'Vibrance',min:-1,max:1,step:.01,default:0,section:'Material',description:'Adjusts colour intensity with more emphasis on restrained colours.'},
 ...TOON_PARAMETERS,
 ...FEEDBACK_PARAMETERS,
 ...SLIT_PARAMETERS,
 ...GLOW_PARAMETERS,
 ...PRINT_PARAMETERS,
 ...LED_PARAMETERS,
 ...CHAR_PARAMETERS,
 ...TILE_PARAMETERS,
 ...VHS_PARAMETERS,
 ...DROP_PARAMETERS,
 ...CRT_PARAMETERS,
 ...JPEG_PARAMETERS,
 ...DATABEND_PARAMETERS,
 ...SPLIT_PARAMETERS,
 ...GRADIENT_PARAMETERS,
 ...GRADE_PARAMETERS,
 ...KEY_PARAMETERS,
 ...WARP_PARAMETERS,
 ...LIQUID_PARAMETERS,
 ...LUMA_WARP_PARAMETERS,
 ...POLAR_PARAMETERS,
 ...MIRROR_PARAMETERS,
 ...SORT_PARAMETERS,
 ...STRATA_PARAMETERS,
 ...MOSH_PARAMETERS,
 ...POP_PARAMETERS,
 ...RASTER_PARAMETERS,
 ...POINTS_PARAMETERS,
 ...NEON_PARAMETERS,
 ...RAY_PARAMETERS,
 ...EXTRA_PARAMETERS,
];
export const FINISH_KEYS=FINISH_PARAMETERS.map(p=>p.key);
export const TOON_KEYS=TOON_PARAMETERS.map(p=>p.key);
export const FEEDBACK_KEYS=FEEDBACK_PARAMETERS.map(p=>p.key);
export const SLIT_KEYS=SLIT_PARAMETERS.map(p=>p.key);
export const GLOW_KEYS=GLOW_PARAMETERS.map(p=>p.key);
export const PRINT_KEYS=PRINT_PARAMETERS.map(p=>p.key);
export const LED_KEYS=LED_PARAMETERS.map(p=>p.key);
export const CHAR_KEYS=CHAR_PARAMETERS.map(p=>p.key);
export const TILE_KEYS=TILE_PARAMETERS.map(p=>p.key);
export const VHS_KEYS=VHS_PARAMETERS.map(p=>p.key);
export const DROP_KEYS=DROP_PARAMETERS.map(p=>p.key);
export const CRT_KEYS=CRT_PARAMETERS.map(p=>p.key);
export const JPEG_KEYS=JPEG_PARAMETERS.map(p=>p.key);
export const SORT_KEYS=SORT_PARAMETERS.map(p=>p.key);
export const STRATA_KEYS=STRATA_PARAMETERS.map(p=>p.key);
export const POP_KEYS=POP_PARAMETERS.map(p=>p.key);
export const RASTER_KEYS=RASTER_PARAMETERS.map(p=>p.key);
export const POINTS_KEYS=POINTS_PARAMETERS.map(p=>p.key);
export const NEON_KEYS=NEON_PARAMETERS.map(p=>p.key);
export const RAY_KEYS=RAY_PARAMETERS.map(p=>p.key);
/** Every Depth finish: Depth, Raster lines, Point cloud, Neon trails and Light rays. */
export const DEPTH_ALL_KEYS=[...POP_KEYS,...RASTER_KEYS,...POINTS_KEYS,...NEON_KEYS,...RAY_KEYS];
export const MOSH_KEYS=MOSH_PARAMETERS.map(p=>p.key);
export const DATABEND_KEYS=DATABEND_PARAMETERS.map(p=>p.key);
export const SPLIT_KEYS=SPLIT_PARAMETERS.map(p=>p.key);
export const GRADIENT_KEYS=GRADIENT_PARAMETERS.map(p=>p.key);
export const GRADE_KEYS=GRADE_PARAMETERS.map(p=>p.key);
export const KEY_KEYS=KEY_PARAMETERS.map(p=>p.key);
export const WARP_KEYS=WARP_PARAMETERS.map(p=>p.key);
export const LIQUID_KEYS=LIQUID_PARAMETERS.map(p=>p.key);
export const LUMA_WARP_KEYS=LUMA_WARP_PARAMETERS.map(p=>p.key);
export const POLAR_KEYS=POLAR_PARAMETERS.map(p=>p.key);
export const MIRROR_KEYS=MIRROR_PARAMETERS.map(p=>p.key);
