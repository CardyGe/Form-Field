import { ELECTRIC, HOT_SIGNAL, LIME_VIOLET, SOLAR, CANDY, CYAN_YELLOW, FLAT_FINISH } from './palettes';
import { TIMING_PARAMETERS } from './timing';
import { RING_TIERS } from './rings';
import { FLUTE_TIERS } from './flutes';
import { MOIRE_TIERS } from './moire';
import type { Layer, ParameterDefinition } from '../shared/types';

export const INSTRUMENT_KINDS = ['livingink','relief','resonance','texturecuts','glitchtunnel','rings','fluted','soundtunnel','louvre','strands','lantern','agate','dotlattice','chromablocks','strata','moire','solidlight','cathedral','fracture','iris','eventhorizon'] as const;
export type InstrumentKind = typeof INSTRUMENT_KINDS[number];
const p=(key:string,label:string,min:number,max:number,step:number,value:number,section:ParameterDefinition['section']='Shape'):ParameterDefinition=>({key,label,min,max,step,default:value,section});
const lighting=()=>[p('lightAngle','Light angle',-Math.PI,Math.PI,.01,-.7,'Material'),p('roughness','Roughness',.08,1,.01,.35,'Material')];
const common=()=>[p('scale','Pattern scale',.3,8,.01,2.4),p('rotation','Direction',-Math.PI,Math.PI,.01,0),p('motion','Motion amount',0,1,.01,.35,'Motion'),p('cycles','Cycles per loop',1,8,1,1,'Motion'),p('backgroundOpacity','Field background',0,1,.01,1,'Material'),p('saturation','Saturation',0,2,.01,1,'Material'),p('hue','Hue shift',-Math.PI,Math.PI,.01,0,'Material'),p('exposure','Exposure',.25,2,.01,1,'Material')];
// Prism Rings: Pattern scale and Motion amount default to 1 here (the clip's own size and full motion).
const q=(key:string,label:string,min:number,max:number,step:number,value:number,section:ParameterDefinition['section'],description:string):ParameterDefinition=>({...p(key,label,min,max,step,value,section),description});
const ringTiers=RING_TIERS.map(t=>`${t.name} ${Number.isFinite(t.edgeHz)?t.edgeHz+' Hz':'no limit'}${Number.isFinite(t.edgeHz)?`, contrast ${t.contrast.toFixed(1)}`:''}, ${t.pixelFloor} px`).join('; ');
const glassTiers=FLUTE_TIERS.map(t=>`${t.name} ${t.contrast<1?'contrast '+t.contrast.toFixed(2):'no contrast cap'}, ${Number.isFinite(t.flowHz)?'flow '+t.flowHz+' cycles per second':'no flow cap'}, ${Number.isFinite(t.edgeHz)?'rib edges '+t.edgeHz+' Hz':'rib edges uncapped'}, ribs under ${t.pixelFloor} px fade into the average tint, ${Number.isFinite(t.driftRate)?'drift '+t.driftRate+' turns/s':'no drift cap'}, ${t.breathFloor>0?'breath swing shrinks so no edge moves faster than this allows':'full breath swing'}`).join('; ');
// Kinds drawn at the frame's own size with full motion, like Prism Rings.
const unitCommon=()=>common().map(d=>d.key==='scale'||d.key==='motion'?{...d,default:1}:d);
export const INSTRUMENT_PARAMETERS:Record<InstrumentKind,ParameterDefinition[]>={
 livingink:[...common(),p('pattern','Growth family',0,3,1,0),{...p('branching','Branching',0,1,.01,.5),preparation:true},p('relief','Pigment relief',0,1,.01,.7,'Material'),p('pigment','Pigment amount',.15,.85,.01,.48,'Material'),p('flow','Flow distortion',0,1,.01,.25),...lighting()],
 relief:[...common(),p('columns','Piece density',3,20,1,8),p('opening','Hinge opening',0,1,.01,.65),p('depth','Relief depth',.05,1,.01,.5),p('bevel','Piece bevel',.02,.35,.01,.12),p('waveCount','Travelling bands',1,6,1,2,'Motion'),p('axis','Hinge axis',0,2,1,0),p('shadow','Shadow strength',0,1,.01,.6,'Material'),...lighting()],
 resonance:[...common(),p('modeA','Horizontal mode',1,12,1,3),p('modeB','Vertical mode',1,12,1,5),p('modalBlend','Modal blend',0,1,.01,.35),p('bandWidth','Nodal width',.015,.3,.005,.09,'Material'),p('grains','Sand texture',0,1,.01,.65,'Material'),p('relief','Membrane relief',0,1,.01,.25,'Material'),...lighting()],
 texturecuts:[...common(),{...p('cuts','Cuts per loop',2,240,1,40,'Motion'),description:'How many hard cuts happen in one loop. Each cut shows a new texture, so more cuts flicker faster; the sequence repeats exactly every loop. Motion amount 0 holds the first texture.'},{...p('textureSet','Texture set',0,2,1,0),description:'All mixes stone and pixel textures; Natural keeps rock and gravel; Digital keeps pixel fields, stripes, zig-zags and blocks.'}],
 glitchtunnel:[...common(),{...p('source','Picture',0,11,1,0,'Shape'),description:'What is stamped into the box: 0 shuffles concrete, stripes, sawtooth and static; 1 shuffles all ten; 2 to 11 hold one: concrete, stripes, sawtooth, static, rock, gravel, pixels, broken stripes, zig-zag or blocks.'},{...p('switches','Picture changes per loop',1,60,1,12,'Motion'),description:'How often the stamped picture changes. Each change leaves its own band in the tunnel.'},{...p('boxSize','Box size',0.1,0.9,0.01,0.4,'Shape'),description:'Size of the fresh picture, as a share of the frame height.'},{...p('boxRound','Box rounding',0,1,0.01,0.2,'Shape'),description:'Rounds the corners of the box, and so of every ring.'},{...p('rim','Static rim',0,1,0.01,1,'Shape'),description:'A thin rim of flickering static around the box, so each frame leaves a bright step.'},{...p('edge','Dark rule',0,1,0.01,0,'Shape'),description:'A dark rule outside the rim, so the steps are separated by black lines.'},{...p('vanishX','Vanishing point X',-0.5,0.5,0.005,0,'Shape'),description:'Moves the box and the point the tunnel streams from.'},{...p('vanishY','Vanishing point Y',-0.5,0.5,0.005,0,'Shape'),description:'Vertical position of the box and vanishing point.'},{...p('tunnelZoom','Tunnel speed',1.015,1.12,0.001,1.036,'Motion'),description:'How much each echo grows every frame. Higher values rush outward with wider rings.'},{...p('wobble','Wobble',0,1,0.01,0.23,'Motion'),description:'Degrees each echo swings one way and back over the loop, so the tunnel sways.'},{...p('tiltX','Tilt X',-0.4,0.4,0.005,0,'Motion'),description:'Perspective tilt on every echo, so the rings step sideways like a staircase.'},{...p('tiltY','Tilt Y',-0.4,0.4,0.005,0,'Motion'),description:'Vertical perspective tilt on every echo.'},{...p('lens','Lens',-0.5,0.5,0.005,0,'Shape'),description:'Bends every echo: positive rounds the rings into a bulge, negative pinches them.'},{...p('fade','Fade',0,1,0.01,0,'Material'),description:'0 keeps every echo at full brightness until it leaves the frame; higher values let old rings sink to black.'},{...p('glitch','Glitch events',0,3,0.05,1,'Material'),description:'How often cells tear sideways or up and down, posterise or swap channels. The damage rides outward with the rings.'},{...p('split','RGB split',0,3,0.01,2,'Material'),description:'Shifts red and blue apart sideways on every echo, so colour fringes build up into horizontal bands.'},{...p('colourDrift','Colour drift',0,0.1,0.001,0.012,'Material'),description:'Rotates the colour channels of every echo a little, so rings cycle through colour.'},{...p('punch','Contrast push',0,0.1,0.001,0.04,'Material'),description:'Raises contrast on every echo, so old rings burn into pure colour.'},{...p('pixelSize','Pixel size',0,16,1,4,'Material'),description:'Carries the echoes as chunky pixels this many pixels across (at 1080 lines).'},{...p('hueShift','Hue shift',-30,30,0.5,0,'Material'),description:'Degrees every echo turns around the colour wheel, for rainbow rings.'},{...p('crush','Colour crush',0,1,0.01,0,'Material'),description:'Pushes every echo towards pure primaries.'},{...p('blocks','Block breakup',0,32,1,0,'Material'),description:'Breaks echoes into jittering blocks this many pixels across.'},{...p('streaks','Streaks',0,1,0.01,0,'Material'),description:'Tears the outer rings into thin lines dragged outward.'},{...p('streakAxis','Streak direction',0,1,1,0,'Material'),description:'0 fans streaks out from the centre; 1 runs them straight to the nearest side.'},{...p('melt','Melt',0,1,0.01,0,'Material'),description:'Pushes every echo along its own brightness slopes, so the rings smear and melt.'}],
 rings:[...common().map(d=>d.key==='scale'||d.key==='motion'?{...d,default:1}:d),
  q('ringSafety','Safety',0,2,1,1,'Shape','Caps edge speed, contrast and ring spacing in pixels: '+ringTiers+'. No setting is a certified photosensitivity test.'),
  q('ringsLow','Sparse',2,40,.5,7,'Shape','Rings per screen height at the calm end of the breath.'),
  q('ringsHigh','Dense',20,260,.5,115,'Shape','Rings per screen height at the fine end; the Safety setting may lower it.'),
  q('ringBreath','Breath',0,1,.01,1,'Motion','How much of the range from Sparse to Dense each breath sweeps.'),
  q('ringFlow','Flow',-6,6,1,2,'Shape','Whole turns of outward (positive) or inward (negative) drift per loop.'),
  q('ringWeight','Line weight',.1,.9,.01,.5,'Shape','Share of ink to paper in each ring.'),
  q('ringWeightDrift','Weight drift',0,1,.01,.6,'Shape','How far the line weight wanders over a slow cycle.'),
  q('ringWobble','Wobble',0,1,.01,.5,'Motion','Noise that bends the rings, up to about three quarters of a ring.'),
  q('prismAmount','Prism',0,3,.01,1,'Material','Size of the colour offsets between the three channels.'),
  q('ringColour','Colour',0,2,1,0,'Material','Prism splits red, green and blue; Palette uses three palette colours as the primaries; Mono sets palette ink on paper.'),
  q('ringSpacing','Spacing',0,1,1,0,'Shape','Even spaces rings equally; Tunnel spaces them on a log scale that streams outward forever.'),
  q('ringPlayback','Playback',0,1,1,0,'Shape','Loop closes exactly and exports. Endless never repeats while playing; exports, Feedback and Slit scan play it as Loop.'),
  q('ringContrast','Contrast',.2,1,.01,1,'Material','Step from ink to paper; the Safety setting may cap it.')],
 fluted:[...common().map(d=>d.key==='scale'||d.key==='motion'?{...d,default:1}:d),
  q('glassSafety','Safety',0,2,1,1,'Shape','Caps rib contrast, flow, edge cycling, thin ribs, colour drift and breath swing: '+glassTiers+'. The caps cover the loop\'s own motion only; live links, MIDI and canvas drags on Flute width, Window, Breath and Pane split, and tempo-sync loops, can move ribs faster until the planned rate guard. No setting is a certified photosensitivity test.'),
  q('marbleSwirl','Swirl',0,1,.01,.6,'Shape','How hard the marble folds over itself.'),
  q('marbleDetail','Detail',0,1,.01,.35,'Shape','Fine veining on top of the broad lobes.'),
  q('marbleSpread','Spread',.4,3,.01,1.4,'Material','How far the field is pushed across the colour ramp; low is calm, high shows every colour.'),
  q('marbleShadow','Shadow',0,1,.01,.35,'Material','How much of the ground colour pools in the dark blobs.'),
  q('marbleDrift','Colour drift',0,1,.01,.5,'Motion','How far the colours slide round the ramp and back each cycle.'),
  q('marbleFlow','Flow',0,1,.01,.5,'Motion','How far the marble travels along Flow direction each cycle, and how much it evolves.'),
  q('fluteWidth','Flute width',0,1,.005,.285,'Shape','From the finest ribs, 60 across the window at its narrowest, to the widest, 12 across the window at its widest.'),
  q('fluteLens','Lens',0,1,.01,.55,'Shape','How much of the field each flute magnifies.'),
  q('fluteRib','Rib',.1,.6,.01,.3,'Shape','Share of each flute taken by its bright rib.'),
  q('fluteTint','Rib tint',0,1,.01,.65,'Material','0 makes clear glass ribs that carry the field\'s colour; 1 makes ribs of the first palette colour.'),
  q('fluteSoft','Softness',0,1,.01,.2,'Material','Softens rib edges; helps on LED walls and cameras.'),
  q('paneOpen','Window',.35,1,.01,.7,'Shape','Width of the glass window at the narrow end of the breath. It also sets the rib size.'),
  q('paneBreath','Breath',0,1,.01,.8,'Motion','How far the window and flutes widen and narrow each cycle.'),
  q('paneSplit','Pane split',0,1,.01,.6,'Shape','How different the three panes are in rib position and colour.'),
  q('paneJag','Seam jag',0,1,.01,.5,'Shape','How ragged the seams between panes are.')],
 soundtunnel:[...common().map(d=>d.key==='scale'?{...d,label:'Wide view',default:1,description:'Higher values show more of the tunnel, smaller.'}:d.key==='rotation'?{...d,label:'Roll'}:d.key==='motion'?{...d,default:1}:d),
  q('soundView','View',0,1,.005,.62,'Shape','Where you stand: 0 looks straight down the hole, 1 sees the discs side-on as a row of blades.'),
  q('soundFly','Fly in',0,1,.005,0,'Shape','Moves the camera from outside the discs to the middle of the tunnel.'),
  q('soundTilt','Tilt',-1,1,.01,.12,'Shape','Raises or lowers the camera.'),
  q('soundRipple','Ripple',0,2,.01,1,'Shape','How far the sound bends the discs.'),
  q('soundFolds','Folds',1,9,1,3,'Shape','How many ripples go round each disc.'),
  q('soundHole','Hole',.05,.8,.005,.4,'Shape','Size of the hole, as a share of the disc.'),
  q('soundSpacing','Spacing',.08,.7,.005,.3,'Shape','Distance between discs.'),
  q('soundLength','Discs',6,48,1,40,'Shape','How many discs stand in the row. A short row shows its two ends.'),
  q('soundFlow','Travel',-24,24,1,5,'Motion','Discs that pass by each loop; negative values run backwards.'),
  q('soundSwing','Swing',0,1,.01,.35,'Motion','Swings the camera round the tunnel and back once a loop.'),
  q('soundJourney','Journey',0,1,.01,0,'Motion','Carries the camera round to the hole, into the tunnel and back out once a loop.'),
  q('soundBeats','Beats per loop',1,32,1,8,'Motion','Speed of the built-in rhythm, which plays when there is no sound and in every export.'),
  q('soundReact','Sound response',0,1,.01,1,'Motion','How much live sound takes over from the built-in rhythm. Low notes sit at the hole, high notes at the rim.'),
  q('soundDots','Dot density',1,5,1,3,'Material','How many dots make up each disc. Lower it if a big wall runs slowly.'),
  q('soundDotSize','Dot size',.4,3,.01,1,'Material','Size of the dots, as a share of the picture.'),
  q('soundLight','Light',.1,3,.01,1,'Material','Brightness of each dot; where dots pile up they burn towards white.')],
 louvre:[...unitCommon(),
  q('totemFigure','Figure',0,4,1,0,'Shape','Cycle melts through all four figures once a loop; the others hold one.'),
  q('totemSize','Figure size',.4,2,.01,1,'Shape','Size of the figure inside the frame; the slats keep their own size.'),
  q('totemCopies','Copies',1,7,1,1,'Shape','Mirrored copies side by side, for wide walls.'),
  q('slatCount','Slats',3,40,.5,15,'Shape','Slats per frame height.'),
  q('slatLens','Slat lens',0,1,.01,.22,'Shape','How far each slat magnifies the figure, so its outline steps from slat to slat.'),
  q('slatBow','Slat bow',0,1,.01,.3,'Shape','Curves the slats across the frame like a stack of bent lenses.'),
  q('slatSlip','Slat slip',0,1,.01,0,'Motion','Slides the slats sideways and back, one after another.'),
  q('slatShift','Slat colour step',0,.5,.005,.05,'Material','Moves each slat a little further round the colours than the one above.'),
  q('totemBands','Colour bands',.2,5,.01,.85,'Material','How many times the colours repeat over the figure and the space around it.'),
  q('totemCycle','Colour cycles',-8,8,1,2,'Motion','Whole trips round the colours per loop. High values pulse the whole frame.'),
  q('totemTurns','Turns',-4,4,1,1,'Motion','Whole turns of the figure per loop.'),
  q('totemSweep','Sweep',0,1,.01,.6,'Motion','Delays each figure change from slat to slat, so it falls through the frame.'),
  q('totemRim','Rim',0,1,.01,.6,'Material','Darkens the outline between shapes.')],
 strands:[...unitCommon(),
  q('strandCount','Strands',6,120,.5,40,'Shape','Strands per frame height.'),
  q('strandRows','Rows',1,24,.25,7.5,'Shape','Bends per frame height.'),
  q('strandBend','Bend',0,1.5,.01,1,'Shape','How far each row bulges; 1 makes half circles.'),
  q('strandCurve','Curve',0,1,.01,1,'Shape','0 bends as a soft wave, 1 as round arcs that pinch between rows.'),
  q('strandSwing','Swing',0,1,.01,.3,'Motion','Rows straighten and bulge again, one after another; past halfway they swing through to the other side.'),
  q('strandClimb','Climb',-6,6,1,0,'Motion','Whole waves the rows climb per loop. The colours then repeat after that many waves.'),
  q('strandTwinkle','Twinkle',0,6,1,2,'Motion','How many times each strand brightens and fades per loop.'),
  q('strandSpark','Contrast',0,1,.01,.68,'Material','Low lights every strand; high leaves a few bright ones on black.'),
  q('strandCarry','Carry',0,1,.01,.45,'Shape','Share of strands that keep their colour from one row into the next.'),
  q('strandMix','Colour spread',0,1,.01,1,'Material','0 colours neighbouring strands alike, 1 scatters the palette.'),
  q('strandRound','Roundness',0,1,.01,.35,'Material','Shades each strand like a rounded band.'),
  q('strandShade','Shadow',0,1,.01,.6,'Material','Slow pools of dark that drift through the weave.'),
  q('strandEdge','Edge light',0,1,.01,.45,'Material','A thin bright line down the outside of every bend.'),
  q('strandWave','Light wave',0,1,.01,.45,'Motion','A wave of light that crosses the strands once a loop.')],
 lantern:[...unitCommon(),
  q('lampShape','Shape',0,3,1,0,'Shape','The glowing shape behind the glass.'),
  q('lampSize','Size',.2,1.6,.01,.84,'Shape','Height of the shape, as a share of the frame.'),
  q('lampCopies','Copies',1,7,1,1,'Shape','Lanterns side by side, for wide walls.'),
  q('lampStagger','Stagger',-3,3,1,0,'Motion','With several lanterns, sends the light along the row, one after another.'),
  q('rodCount','Lenses',2,24,.25,6.5,'Shape','Glass rods per frame height.'),
  q('rodPower','Lens power',0,1,.01,.6,'Shape','How hard each rod bends the light near its edges; high throws thin copies of the lamp far above and below.'),
  q('rodPrism','Prism',0,1,.01,.7,'Material','How far the glass splits red, green and blue.'),
  q('rodBack','Back glass',0,1,.01,.65,'Material','A second sheet of glass behind the first: a cooler, softer copy of the lamp that bends the other way.'),
  q('rodUneven','Uneven glass',0,1,.01,.35,'Shape','Makes some rods thick and some thin.'),
  q('rodRoll','Roll',-6,6,1,1,'Motion','Rods that roll past per loop, up or down.'),
  q('lampBands','Light bands',.1,3,.01,.75,'Shape','How many bands of hot light fit in the lamp.'),
  q('lampRise','Rise',-6,6,1,2,'Motion','Bands of light that climb through the lamp per loop.'),
  q('lampBreath','Breath',0,1,.01,.5,'Motion','Swells the lamp from mostly cool to mostly hot and back each loop.'),
  q('lampHeat','Heat',0,1,.01,.5,'Material','Balance between the cool and hot ends of the palette.'),
  q('lampGlow','Glow',0,1,.01,.25,'Material','Light that spills into the glass around the lamp.')],
 agate:[...unitCommon(),
  q('agateStyle','Finish',0,3,1,0,'Material','Film is painted stone on scratched stock, Neon draws only the outlines, Thermal glows from the edges in, Paper is ink on a pale sheet.'),
  q('agateView','View',0,1,1,0,'Shape','Flat looks straight at the stone; Tunnel dives down a pipe papered with it.'),
  q('agatePetals','Petals',3,14,1,6,'Shape','Rings of agate around the tunnel wall.'),
  q('agateTravel','Travel',-4,4,1,1,'Motion','How far the tunnel rushes past each loop, inward or outward.'),
  q('agateRings','Rings',.8,12,.05,3,'Shape','Rings per frame height.'),
  q('agateWidth','Ring width',.08,.92,.01,.34,'Shape','Share of each ring taken by the second colour.'),
  q('agateEyes','Eyes',1,5,1,1,'Shape','Centres the rings grow from; their rings merge where they meet.'),
  q('agateWobble','Wobble',0,1,.01,.5,'Shape','How far the rings stray from round.'),
  q('agateLobes','Lobes',.5,5,.01,1.7,'Shape','Low makes a few broad bulges, high makes many small ones.'),
  q('agateFlow','Flow',-6,6,1,1,'Motion','Rings born at the centre per loop, or swallowed by it when negative.'),
  q('agateChurn','Churn',0,1,.01,.5,'Motion','How much the outline keeps changing shape.'),
  q('agateRim','Rim glow',0,1,.01,.6,'Material','Light along every edge.'),
  q('agateMottle','Mottle',0,1,.01,.55,'Material','Cloudy patches inside the colours.'),
  q('agateGrain','Grain',0,1,.01,.45,'Material','Grain, dust and scratches on Film; torn edges on Paper; speckle on Neon.')],
 dotlattice:[...unitCommon(),
  q('dotRelief','Relief',0,4,1,0,'Shape','The hidden shape that folds the wall of dots and carries the light.'),
  q('dotGlow','Glow',0,1,.01,.25,'Material','Light that spills from each dot onto the wall behind.'),
  q('dotCount','Dots',8,140,.5,40,'Shape','Dots per frame height.'),
  q('dotSize','Dot size',.3,1.6,.01,1,'Shape','How large a fully lit dot grows; past 1 they merge into solid light.'),
  q('dotFold','Fold',-1.5,1.5,.01,.7,'Shape','How far the relief drags the dots: one side packs into bars, the other spreads into single dots.'),
  q('dotSplit','Colour split',0,1,.01,.5,'Material','Pulls red, green and blue dots apart where the wall folds.'),
  q('dotLag','Colour lag',0,1,.01,.45,'Material','Lets one colour lead the light and one trail it, so its edges run from fire to ice.'),
  q('dotBands','Light bands',.1,4,.01,.85,'Shape','How many waves of light fit over the relief.'),
  q('dotPulse','Pulses',-8,8,1,2,'Motion','Waves of light per loop, outward or inward. High values pulse the whole frame.'),
  q('dotTurn','Turn',-4,4,1,1,'Motion','Turns the relief each loop, in steps that bring its shape back onto itself.'),
  q('dotWander','Wander',0,1,.01,.35,'Motion','Lets the peak of the relief drift around the frame.'),
  q('dotContrast','Contrast',0,1,.01,.7,'Material','Low keeps every dot alight, high opens wide black gaps between waves.')],
 chromablocks:[...unitCommon(),
  q('barShape','Layout',0,7,1,0,'Shape','Bends the wall: flat, rings, diamonds, chevrons or a tunnel you fly down. Morph melts through those five once a loop. Hall runs one wall away from you, and Corner meets two.'),
  q('barFloor','Floor',0,1,.01,0,'Shape','A polished floor that mirrors the wall in ripples.'),
  q('barRows','Rows',1,24,.25,6,'Shape','Rows of blocks per frame height.'),
  q('barWidth','Block width',.1,2.5,.01,.46,'Shape','Average width of a block, as a share of the frame height. At the top, one block fills the row.'),
  q('barUneven','Uneven',0,1,.01,.45,'Shape','How far row heights and block widths stray from an even grid.'),
  q('barMelt','Melt',0,1,.01,0,'Shape','0 cuts blocks hard; higher values melt neighbours into one another until the wall is bands of light.'),
  q('barSolid','Solid',0,1,.01,.55,'Material','Share of blocks in one flat colour.'),
  q('barFade','Light',0,1,.01,0,'Material','Share of blocks filled with bands of light, from broad glowing fields to razor lines.'),
  q('barGlow','Spectrum',0,1,.01,.6,'Material','Share of blocks that glow from one palette colour through white-hot to another.'),
  q('barStripe','Bars',0,1,.01,.35,'Material','Share of blocks cut into thick bars.'),
  q('barLine','Lines',0,1,.01,.4,'Material','Share of blocks drawn as fine lines, lying flat or standing as a barcode.'),
  q('barGap','Gaps',0,1,.01,.2,'Material','Share of blocks left empty.'),
  q('barDetail','Detail',.2,6,.01,1,'Shape','How many bands of light and bars fit in a block.'),
  q('barFine','Line count',3,40,.5,11,'Shape','Fine lines per row.'),
  q('barStand','Standing lines',0,1,.01,.4,'Shape','Share of line blocks whose lines stand up like a barcode.'),
  q('barLoose','Loose lines',0,1,.01,0,'Shape','Thins the flat lines and drops some at random.'),
  q('barFringe','Fringe',0,1,.01,.8,'Material','How far the colour spills over each edge of light, and how deep flat blocks fall into the dark.'),
  q('barOpen','Height',.05,1,.01,1,'Shape','How much of the frame is lit, opening from a thin band across the middle.'),
  q('barFlow','Rows move',0,2,1,0,'Motion','Which way Slide takes the rows. Both ways slides them against each other. One way sends them all along together, some faster. In step keeps them at one speed.'),
  q('barSlide','Slide',-3,3,1,1,'Motion','Slides the rows past each other, each at its own speed; in the tunnel they rush at you. Whole trips per loop.'),
  q('barTravel','Travel',-3,3,1,0,'Motion','Marches the rows across the wall: outward in rings and diamonds, inward when negative. Whole trips per loop.'),
  q('barPulse','Pulse',0,1,.01,0,'Motion','Strikes the blocks with light one after another; each flares and dies away.'),
  q('barHits','Pulses',1,16,1,8,'Motion','How many times Pulse strikes each block per loop.'),
  q('barScroll','Scroll',-4,4,1,1,'Motion','Rolls the light through the blocks, up or down. Whole trips per loop.'),
  q('barSwell','Swell',0,1,.01,0,'Motion','Bands of light breathe wider and thinner, each in its own time.'),
  q('barSteps','Recompose',0,16,1,4,'Motion','How many times per loop the wall deals itself a new layout, block by block. 0 or 1 keeps one.'),
  q('barCycle','Colour trips',-4,4,1,1,'Motion','Whole trips each flat block makes round the palette per loop.')],
 // The kind draws only a lit grey form; the shared Strata pass, always on here, turns it into lines (src/rendering/strata.ts).
 strata:[...common().map(d=>d.key==='scale'?{...d,default:1}:d.key==='motion'?{...d,default:.6}:d),
  q('formKind','Form',0,4,1,2,'Shape','What the lines are drawn from: windblown dunes, drifting bodies, a turning figure, two figures face to face, or a knotted rope.'),
  q('formCount','Count',1,6,1,4,'Shape','How many bodies drift, or how many half twists the knot takes.'),
  q('formBulk','Bulk',0,1,.01,.5,'Shape','How big the bodies are, or how thick the rope is.'),
  q('formSpread','Spread',0,1,.01,.5,'Shape','How far apart the bodies or the two figures sit.'),
  q('formFold','Fold',0,1,.01,.55,'Shape','How far the dunes fold over each other.'),
  q('formTurn','Turn',-1,1,.005,0,'Shape','Turns the form to the left or right. Motion swings it around this.'),
  q('formNod','Nod',-1,1,.005,0,'Shape','Tips the form up or down.'),
  q('formDetail','Detail',0,1,.01,.2,'Shape','Fine relief on the surface, which roughens the lines.'),
  q('formLight','Light',-180,180,.5,140,'Material','Where the light comes from, in degrees. Lines crowd on the lit side.'),
  q('formRim','Rim light',0,1,.01,.45,'Material','Light along the outline, so the shadow side still makes lines.')],
 moire:[...unitCommon(),
  q('moireForm','Grating',0,3,1,1,'Shape','What both gratings are ruled with.'),
  q('moireSafety','Safety',0,2,1,1,'Shape','Caps how fast fringes and colours may pass any point: '+MOIRE_TIERS.map(t=>`${t.name} ${Number.isFinite(t.fringeHz)?t.fringeHz+' per second':'no limit'}`).join('; ')+'. Not a certified photosensitivity test.'),
  q('moireLines','Density',12,160,.5,48,'Shape','Rulings per frame height. Spokes use half as many.'),
  q('moireWeight','Weight',.1,.9,.01,.5,'Shape','Thickness of the rulings. Thin ones leave dark between the fringes, thick ones fill it.'),
  q('moireDetune','Detune',0,.3,.001,.015,'Shape','How much finer the second grating is. More detune, more fringes. Spokes gain whole spokes.'),
  q('moireAngle','Angle',0,.6,.005,.08,'Shape','Turns the second grating against the first. Rings look the same turned.'),
  q('moireOffset','Offset',0,1,.01,.26,'Shape','Moves the second grating off centre, which fans Rings and Spokes into curves.'),
  q('moireSwell','Swell',0,2,.01,0,'Shape','Tightens the second grating toward the edges, so straight rulings beat into curves.'),
  q('moireCrisp','Rulings',0,1,.01,.35,'Shape','0 shows the smooth fringes alone, 1 the rulings that make them.'),
  q('moireSlide','Slide',-6,6,1,1,'Motion','Fringes that pass per loop, either way.'),
  q('moireOrbit','Orbit',0,1,.01,.12,'Motion','Circles the second grating round the first once a cycle.'),
  q('moireSweep','Sweep',0,1,.01,0,'Motion','Swings the second grating\'s angle once a cycle. Does nothing to Rings.'),
  q('moireCycle','Colour cycles',-6,6,1,1,'Motion','Trips round the palette per loop, either way.'),
  q('moireTint','Fringe colour',0,1,.01,1,'Material','0 keeps every fringe in the third colour, 1 runs them through the palette.'),
  q('moireBands','Colour bands',.05,3,.01,.35,'Material','Trips round the palette per fringe. Low gives broad sweeps of colour. Spokes use whole numbers.'),
  q('moireEdge','Edge colour',0,1,.01,.5,'Material','Turns each fringe into the next palette colours as it fades, instead of only darkening it.'),
  q('moireShine','Shine',0,1,.01,.25,'Material','Lights the crest of every fringe, so it reads as a glowing tube.'),
  q('moireGhost','Ghost lines',0,1,.01,.03,'Material','Shows the rulings between the fringes, in the first two colours.')],
 solidlight:[...unitCommon(),
  q('rayForm','Light',0,2,1,0,'Shape','Sheets are flat fans of light, Cones are hollow beams you can look down, Beams are single rays.'),
  q('rayPlace','Lamps',0,4,1,0,'Shape','Where the lamps hang: facing you, above, below, at both sides, or in the corners.'),
  q('rayCount','Count',1,20,.1,7,'Shape','Sheets, cones or beams from each lamp.'),
  q('raySpread','Spread',0,1,.005,.55,'Shape','Opens the light out from each lamp, from a tight bundle to the whole room.'),
  q('rayOpen','Opening',.02,1,.01,.7,'Shape','How much of each sheet or cone is lit.'),
  q('raySlits','Slits',0,24,.1,0,'Shape','Cuts each sheet or cone into this many separate beams.'),
  q('rayThick','Thickness',0,1,.01,.25,'Shape','From laser thin to a broad soft beam.'),
  q('rayTurn','Side view',-1,1,.005,0,'Shape','Walks you round the room, so the light is seen from the side.'),
  q('rayTilt','Height view',-1,1,.005,0,'Shape','Looks at the light from above or below.'),
  q('rayNear','Distance',.3,3,.01,1.2,'Shape','How far you stand from the lamps. Close up, the light passes over your head.'),
  q('raySwing','Swing',0,1,.01,.5,'Motion','Sways the light back and forth, each part a little after the last.'),
  q('raySpin','Spin',-4,4,1,0,'Motion','Whole turns of the light round each lamp per loop.'),
  q('rayChase','Chase',0,1,.01,0,'Motion','Lights the parts one after another instead of all together.'),
  q('rayChases','Chases',-16,16,1,2,'Motion','How many times the chase goes round per loop, either way.'),
  q('rayDrift','Smoke drift',-4,4,1,1,'Motion','How far the smoke blows through the light each loop.'),
  q('raySmoke','Smoke',0,1,.01,.6,'Material','0 is an even haze, 1 is thick curling smoke with clear air between.'),
  q('raySmokeSize','Smoke size',.3,4,.01,1.2,'Material','Size of the curls in the smoke.'),
  q('rayReach','Reach',.05,1,.01,.6,'Material','How far the light carries before the haze swallows it.'),
  q('rayPower','Power',.1,4,.01,1,'Material','Brightness of the light. The hottest parts burn towards white.'),
  q('rayLamp','Lamp flare',0,1,.01,.4,'Material','Glare round each lamp.'),
  q('rayFloor','Floor',0,1,.01,0,'Material','A dark polished floor that catches the light where it lands and mirrors the room.'),
  q('rayHues','Colour spread',0,2,.01,.6,'Material','How many times the palette runs across the light.'),
  q('rayCycle','Colour cycles',-4,4,1,1,'Motion','Whole trips round the palette per loop.')],
 cathedral:[...unitCommon(),
  q('naveForm','Arch',0,4,1,0,'Shape','The shape of every arch in the hall.'),
  q('naveWide','Width',.5,3,.01,1.5,'Shape','How wide the arches are for their height.'),
  q('naveGap','Bay length',.3,3,.01,1.1,'Shape','Distance from one arch to the next.'),
  q('naveRib','Arch depth',.05,.9,.01,.3,'Shape','How thick each arch is, as a share of its bay.'),
  q('naveStep','Recess',.02,.8,.01,.28,'Shape','How far the walls stand back behind the arches. The light hides in here.'),
  q('naveZoom','View',.4,2.5,.01,1,'Shape','From a wide view of the hall to a long lens.'),
  q('naveSide','Sideways',-1,1,.005,0,'Shape','Moves you across the hall.'),
  q('naveHigh','Eye height',-1,1,.005,-.25,'Shape','Raises or lowers you.'),
  q('naveBend','Bend',-1,1,.005,0,'Shape','Curves the hall to one side.'),
  q('naveRise','Climb',-1,1,.005,0,'Shape','Curves the hall uphill or down.'),
  q('naveTwist','Twist',-1,1,.005,0,'Shape','Turns each arch a little further than the last.'),
  q('naveTravel','Travel',-8,8,1,2,'Motion','Arches you pass per loop, forwards or back.'),
  q('naveSway','Sway',0,1,.01,.25,'Motion','Drifts you gently from side to side as you go.'),
  q('navePulse','Light wave',0,1,.01,.6,'Motion','Runs waves of light down the hall. 0 keeps every bay lit.'),
  q('naveWaves','Waves',.02,1,.01,.16,'Motion','How close together the waves of light run.'),
  q('naveRuns','Wave speed',-8,8,1,2,'Motion','Waves that pass you per loop, coming or going.'),
  q('naveLight','Hidden light',0,3,.01,1.2,'Material','Light that hides behind each arch and washes the wall.'),
  q('naveWash','Wash',.05,1,.01,.35,'Material','How far the light spreads along the wall.'),
  q('naveUp','Uplight',0,1,.01,.7,'Material','Stands the lamps on the floor, so the light climbs the walls and fades towards the roof.'),
  q('naveNeon','Neon edge',0,2,.01,.25,'Material','A line of light round the edge of each arch.'),
  q('naveGlass','Stained glass',0,2,.01,0,'Material','Windows of coloured glass in the walls, and the light they throw on the floor.'),
  q('naveMist','Mist',0,1,.01,.35,'Material','Glowing air that fills the far end of the hall.'),
  q('naveFloor','Floor',0,1,.01,.75,'Material','How much the wet floor mirrors. 0 leaves it black.'),
  q('naveRipple','Ripples',0,1,.01,.3,'Material','Water moving on the floor.'),
  q('naveStone','Stone',0,1,.01,.35,'Material','Grain and joints in the walls. 0 is smooth plaster.'),
  q('naveHues','Colour spread',0,2,.01,.5,'Material','How quickly the colours change with distance.'),
  q('naveCycle','Colour cycles',-4,4,1,1,'Motion','Whole trips round the palette per loop.')],
 fracture:[...unitCommon(),
  q('shardCut','Break',0,3,1,0,'Shape','How the wall is cut: struck in one place, evenly crazed, long splinters, or blocks.'),
  q('shardMove','Movement',0,3,1,0,'Motion','Breathe pushes the pieces in and out in waves, Burst blows them apart and pulls them back, Fall drops the wall to show the next one, Orbit lifts them into a slow whirl.'),
  q('shardCount','Pieces',4,40,.5,14,'Shape','Pieces per frame height.'),
  q('shardThick','Thickness',.02,1,.01,.3,'Shape','How thick the wall is.'),
  q('shardAmount','Force',0,2,.01,.8,'Motion','How far the pieces travel.'),
  q('shardTumble','Tumble',0,1,.01,.4,'Motion','How far the pieces turn as they move.'),
  q('shardStagger','Stagger',0,1,.01,.5,'Motion','0 moves the whole wall at once, 1 sends the break travelling across it.'),
  q('shardBeats','Repeats',1,16,1,2,'Motion','How many times the wall moves per loop.'),
  q('shardX','Strike across',-1,1,.005,0,'Shape','Where the wall is struck.'),
  q('shardY','Strike height',-1,1,.005,0,'Shape','Where the wall is struck.'),
  q('shardGap','Cracks',0,1,.01,.15,'Shape','Width of the cracks when the wall is at rest.'),
  q('shardLight','Light behind',0,3,.01,1.3,'Material','Light that pours through the cracks.'),
  q('shardRays','Light rays',0,1,.01,.5,'Material','Shafts of light thrown forward through the gaps.'),
  q('shardFace','Face light',0,2,.01,.8,'Material','How brightly the front of the wall is lit.'),
  q('shardShine','Shine',0,1,.01,.5,'Material','From raw stone to polished glass.'),
  q('shardRim','Edge light',0,1,.01,.5,'Material','Light that catches the broken edges.'),
  q('shardSparks','Sparks',0,2,.01,0,'Material','Sparks thrown out of the break on every beat.'),
  q('shardHues','Colour spread',0,2,.01,.5,'Material','How far the colours vary across the wall.'),
  q('shardCycle','Colour cycles',-4,4,1,1,'Motion','Whole trips round the palette per loop.')],
 iris:[...unitCommon(),
  q('eyeRows','Eyes',1,8,1,1,'Shape','Eyes per frame height. 1 fills the frame with a single eye.'),
  q('eyeSize','Eye size',.3,3,.01,1,'Shape','Size of each eye in its place.'),
  q('eyeLid','Eyelids',0,1,.01,0,'Shape','0 is a bare eye, 1 closes the lids round it.'),
  q('eyePupil','Pupil',.08,.8,.005,.34,'Shape','Size of the pupil. Link this to the bass.'),
  q('eyeSlit','Slit',0,1,.01,0,'Shape','Narrows the pupil from round to a cat\'s slit.'),
  q('eyeFibres','Fibres',12,160,.5,64,'Shape','Strands round the iris.'),
  q('eyeRelief','Relief',0,1,.01,.6,'Material','How deeply the strands are carved.'),
  q('eyeCrown','Crown',0,1,.01,.5,'Shape','The ragged ring round the pupil.'),
  q('eyeCurl','Curl',-1,1,.01,0,'Shape','Twists the strands round the pupil.'),
  q('eyeLook','Look around',0,1,.01,.4,'Motion','How far the eye moves.'),
  q('eyeGlances','Glances',0,12,1,4,'Motion','Quick looks per loop. 0 drifts in a slow circle.'),
  q('eyeTogether','Together',0,1,.01,.7,'Motion','With several eyes, how closely they follow the same thing.'),
  q('eyeBlinks','Blinks',0,8,1,0,'Motion','Blinks per loop.'),
  q('eyePulse','Pulse',0,1,.01,.25,'Motion','How far the pupil opens and closes by itself.'),
  q('eyePulses','Pulses',1,16,1,2,'Motion','Pupil pulses per loop.'),
  q('eyeStream','Stream',-6,6,1,1,'Motion','Light that runs along the strands per loop, out or in.'),
  q('eyeDive','Dive',-6,6,1,0,'Motion','Falls through the pupil into the next eye, this many times per loop. 0 stays outside.'),
  q('eyeGlow','Glow',0,2,.01,.6,'Material','Light inside the iris.'),
  q('eyeShine','Wet shine',0,1,.01,.7,'Material','Reflections on the front of the eye.'),
  q('eyeInside','Galaxy',0,2,.01,0,'Material','A turning galaxy in the dark of the pupil.'),
  q('eyeWhite','Eye white',0,1,.01,.3,'Material','How bright the eyeball is around the iris.'),
  q('eyeVeins','Veins',0,1,.01,.4,'Material','Veins that run in towards the iris.'),
  q('eyeHues','Colour spread',0,2,.01,.5,'Material','How far the colours vary round the iris and from eye to eye.'),
  q('eyeCycle','Colour cycles',-4,4,1,0,'Motion','Whole trips round the palette per loop.')],
 eventhorizon:[...unitCommon(),
  q('holeTilt','Tilt',-1,1,.002,.12,'Shape','0 sees the disc edge on, 1 looks straight down on it.'),
  q('holeRoll','Roll',-1,1,.005,.08,'Shape','Leans the whole picture.'),
  q('holeNear','Distance',4,30,.1,13,'Shape','How far away you are.'),
  q('holeBend','Gravity',0,1.5,.01,1,'Shape','How hard the hole bends light. 0 shows a flat disc.'),
  q('holeInner','Disc hole',1.2,8,.05,2.6,'Shape','Where the disc begins.'),
  q('holeOuter','Disc size',3,20,.1,10,'Shape','Where the disc ends.'),
  q('holeRings','Rings',0,1,.01,.6,'Shape','Fine rings and gaps in the disc.'),
  q('holeStorm','Storm',0,1,.01,.6,'Shape','Torn clouds in the disc, dragged round by its spin.'),
  q('holeSpin','Spin',-6,6,1,2,'Motion','How fast the disc turns, either way.'),
  q('holeOrbit','Orbit',-1,1,1,0,'Motion','Carries you once round the hole per loop.'),
  q('holeRock','Rock',0,1,.01,.25,'Motion','Rocks your view up and down through the disc.'),
  q('holePlunge','Plunge',0,1,.01,0,'Motion','Falls towards the hole and climbs out again once per loop.'),
  q('holePulse','Pulse',0,1,.01,0,'Motion','Rings of light that run out through the disc.'),
  q('holePulses','Pulses',-12,12,1,4,'Motion','Pulses per loop, out or in.'),
  q('holePower','Disc light',.1,4,.01,1.2,'Material','Brightness of the disc.'),
  q('holeBeam','Beaming',0,1,.01,.6,'Material','Makes the side that turns towards you brighter and hotter.'),
  q('holeHalo','Halo',0,1,.01,.5,'Material','The thin ring of trapped light round the hole.'),
  q('holeJets','Jets',0,1,.01,0,'Material','Beams that shoot from both poles.'),
  q('holeStars','Stars',0,1,.01,.5,'Material','Stars behind the hole, dragged into arcs by its pull.'),
  q('holeHues','Colour spread',0,2,.01,.8,'Material','How far the colours run from the inner edge to the outer.'),
  q('holeCycle','Colour cycles',-4,4,1,0,'Motion','Whole trips round the palette per loop.')],
};
// Additive controls preserve saved 0.9 appearances at their neutral defaults.
const a=(key:string,label:string,min:number,max:number,step:number,value:number,section:ParameterDefinition['section']='Shape',description?:string):ParameterDefinition=>({...p(key,label,min,max,step,value,section),advanced:true,description});
const field=[a('stretch','Field stretch',.25,4,.01,1),a('warp','Domain warp',0,1,.01,0),a('warpScale','Warp scale',.25,6,.01,1.2,'Shape','Frequency of the domain deformation; effective when Domain warp is above zero.'),a('twist','Field twist',-2,2,.01,0),a('phaseOffset','Motion phase',0,1,.01,0,'Motion','Offsets the intrinsic cycle without changing loop length.')];
const directed=[
 p('organic','Organic motion',0,1,.01,0,'Motion'),p('flowDirection','Flow direction',-Math.PI,Math.PI,.01,0,'Motion'),
 p('travel','Travel',0,1,.01,.6,'Motion'),a('eddyScale','Eddy frequency',.4,4,.01,1.4,'Motion'),
 p('phrase','Motion phrase',0,2,1,0,'Motion'),
];
const material=[a('lightHeight','Light elevation',.2,2,.01,1,'Material'),a('fillLight','Fill light',0,1,.01,.26,'Material'),a('anisotropy','Directional sheen',0,1,.01,0,'Material'),a('sheenAngle','Sheen direction',-Math.PI,Math.PI,.01,0,'Material','Direction of the stretched highlight when Directional sheen is above zero.'),a('clearcoat','Clear coat',0,1,.01,0,'Material')];
const specific:Record<InstrumentKind,ParameterDefinition[]>={
 livingink:[...TIMING_PARAMETERS.map(d=>({...d})),{...p('ageColour','Colour by age',0,1,.01,0,'Material'),description:'Evolving only: colours ink by how long it has been there, so new growth stands out from old. 0 keeps one colour.'},p('pigmentCarry','Pigment carry',0,1,.01,.6,'Material'),a('edgeSoftness','Pigment softness',0,1,.01,0,'Material'),a('edgeInk','Edge pigment',0,1,.01,.24,'Material'),{...a('seedCoverage','Seed coverage',.3,.85,.01,.62,'Shape','Re-prepares the chemical texture; does not change during playback.'),preparation:true},{...a('development','Development',.65,1.4,.01,1,'Shape','Duration of deterministic chemical preparation, not playback speed.'),preparation:true}],
 relief:[...TIMING_PARAMETERS.map(d=>({...d})),{...p('panelMix','Panel sizes',0,1,.01,0),description:'Mixes large, medium and small panels instead of one uniform grid. Solid relief only.'},a('gap','Joint spacing',.01,.24,.005,.08),a('stagger','Row stagger',0,1,.01,0),a('hingeBias','Hinge position',-1,1,.01,0),a('roundness','Plate rounding',0,1,.01,0),a('phaseSpread','Opening variation',0,1,.01,0,'Motion'),
  q('panelMove','Panel move',0,2,1,0,'Motion','Hinge swings each panel open, Flip turns it over to its other colour, Rise pushes it out of the wall like a piston.'),
  q('panelWave','Wave pattern',0,4,1,0,'Motion','The order the panels move in.'),
  q('panelLight','Palette light',0,1,.01,0,'Material','Lights the panels with the palette, like polished tiles in a coloured room.'),
  q('panelBands','Colour spread',0,3,.01,.6,'Material','How many times the palette runs across the wall.'),
  q('panelCycle','Colour cycles',-4,4,1,1,'Motion','Whole trips round the palette per loop.'),
  q('panelGlow','Light behind',0,1,.01,0,'Material','Moving light behind the wall, which pours out where panels open.'),
  q('panelView','Perspective',0,1,.01,0,'Shape','Stands you close to the wall, so depth shows.')],
 resonance:[{...p('sequence','Mode score',0,3,1,0,'Motion'),description:'Holds one figure, then snaps to the next mode, stepping through this many changes and back to the first each loop. 0 keeps one figure.'},{...p('snap','Snap time',0,1,.01,.5,'Motion'),description:'How long the sand takes to reorganise between figures in a mode score. 0 cuts at once.'},{...p('fill','Plate fill',0,1,.01,0,'Material'),description:'Fills the plate between the sand lines with two palette colours instead of leaving it clear.'},a('radialMix','Circular modes',0,1,.01,0),a('harmonic','Harmonic detail',0,1,.01,0),a('grainSize','Grain density',40,260,1,130,'Material'),a('nodalSoftness','Nodal softness',0,1,.01,0,'Material'),
  a('sandGlow','Lit sand',0,1,.01,0,'Material','Turns the lines into thousands of glowing grains that pile up where the plate is still.'),
  a('sandScatter','Scatter',0,1,.01,.4,'Material','How far grains jump off the lines. Needs Lit sand.'),
  a('plateGlow','Plate light',0,1,.01,.5,'Material','Coloured light in the parts of the plate that vibrate. Needs Lit sand.'),
  a('plateRipple','Ripples',0,12,1,0,'Material','Fine lines of light running through the vibrating parts. Needs Lit sand.'),
  a('sandCycle','Colour travel',-3,3,1,1,'Motion','Whole trips of the palette outward per loop. Needs Lit sand.'),
  a('figureSym','Even figure',0,1,1,0,'Shape','Makes the figure match on all sides, like a rose window.')],
 texturecuts:[],
 glitchtunnel:[],
 rings:[a('prismAngle','Prism angle',-Math.PI,Math.PI,.01,-.55,'Shape','Direction the colour channels are offset along.'),a('prismSpin','Prism spin',-3,3,1,0,'Motion','Whole turns of the colour offset per loop; this changes the colours over time.'),a('prismPatches','Prism patches',0,3,.01,1,'Shape','Patchy noise added to the colour offsets, so fringes vary across the picture.'),a('prismSpread','Prism spread',0,2,.01,1,'Shape','How much ring spacing differs between the three colours, so fringes grow toward the edges.'),a('ringWobbleScale','Wobble size',.5,6,.01,2.2,'Shape','Size of the wobble features; low values make broad swells, high values fine ripples.'),a('ringWobbleSpeed','Wobble speed',0,2,.01,1,'Motion','How fast the wobble evolves over the loop.'),a('ringCentreX','Centre X',-.5,.5,.005,0,'Shape','Horizontal position of the ring centre.'),a('ringCentreY','Centre Y',-.5,.5,.005,0,'Shape','Vertical position of the ring centre.'),a('ringWander','Centre wander',0,1,.01,.4,'Motion','How far the centre drifts over each breath.'),a('ringHold','Breath reach',1,1.35,.01,1.35,'Motion','How far each breath climbs toward Dense: 1.35 reaches the full peak; lower values scale the whole climb down, to about three quarters at 1.'),a('ringFacets','Facets',0,12,1,0,'Shape','0 to 2 keep the rings round; 3 to 12 turn them into polygons with that many sides.'),a('ringEdge','Edge softness',0,1,.01,0,'Shape','Softens the edge of each ring.'),a('ringPaper','Paper level',.3,1,.01,.733,'Material','Brightness of the paper between rings.'),a('ringTear','Tear',0,1,.01,0,'Material','Streak glitch that tears the rings sideways. Off by default.')],
 soundtunnel:[a('soundSpin','Spin',-3,3,1,0,'Motion','Whole turns of the discs per loop.'),a('soundStart','Sound starts',0,1,1,1,'Motion','Where new sound enters the tunnel. From One end, a sound shows late if that end is out of view.'),a('soundDelay','Sound delay',.01,.25,.005,.06,'Motion','Seconds live sound takes to pass from one disc to the next.'),a('soundGrain','Grain',0,1,.01,.45,'Material','Scatters the dots; 0 sets them in exact rings.'),a('soundHaze','Haze',0,1,.01,.3,'Material','Dims the far discs and sinks them into the later palette colours, for more depth.'),a('soundFocus','Lens blur',0,1,.01,.35,'Material','Softens dots close to the camera, like a real lens.')],
 strata:[],
 moire:[a('moireSoft','Softness',0,1,.01,.15,'Material','Softens the edge of every ruling.')],
 fluted:[a('paneSeamA','Seam A',.2,.7,.005,.5,'Shape','Where the first seam sits, measured from the top of the frame.'),a('paneSeamB','Seam B',.6,.95,.005,.86,'Shape','Where the second seam sits, measured from the top of the frame; held at least 0.1 below seam A.'),a('fluteSway','Sway',0,1,.01,.3,'Motion','Slides the glimpse of field inside each flute; rib edges stay still.'),a('fluteStagger','Stagger',0,1,.01,.4,'Shape','A fixed random offset of each flute\'s glimpse.'),a('fluteHighlight','Highlight',0,1,.01,.3,'Material','Brightness of the pale edge on each rib.'),
  a('fluteGlass','Real glass',0,1,.01,0,'Shape','Swaps the painted ribs for clear ones that bend the colour behind them, like a reeded window.'),
  a('fluteBend','Bend',0,1,.01,.55,'Shape','How hard each rib bends what is behind it. Needs Real glass.'),
  a('fluteRainbow','Rainbow edge',0,1,.01,.3,'Material','Splits the bent light into colour at the sides of each rib. Needs Real glass.'),
  a('glassScene','Behind the glass',0,2,1,0,'Shape','What shines through: the flowing marble, soft drifting lamps, or crossing beams.')],
 louvre:[a('totemFuse','Fuse',0,1,.01,.4,'Shape','How softly neighbouring shapes melt together.'),a('totemBob','Bob',0,1,.01,.5,'Motion','How far the front bead travels up and down.'),a('slatSeam','Slat edge',0,1,.01,.35,'Material','Shade under each slat edge.')],
 strands:[a('strandWaveAngle','Light wave angle',-Math.PI,Math.PI,.01,.6,'Motion','Direction the light wave travels.'),a('strandGlint','Glint',0,1,.01,.35,'Material','Pushes the brightest strands toward white.')],
 lantern:[a('lampSoft','Softness',0,1,.01,.25,'Material','Softens the outline of the lamp.'),a('lampStep','Band edge',0,1,.01,.3,'Material','0 blends the colours smoothly, 1 cuts them into bands.')],
 agate:[a('agateSpread','Eye spread',.1,1,.01,.55,'Shape','How far apart the eyes sit when there is more than one.'),a('agateGlow','Rim size',0,1,.01,.35,'Material','How far the rim light reaches.')],
 dotlattice:[a('dotSoft','Dot softness',0,1,.01,.2,'Material','Softens each dot into a glow.'),a('dotBed','Unlit dots',0,1,.01,.12,'Material','Shows the dark bulbs between waves of light.')],
 chromablocks:[],
 solidlight:[],
 cathedral:[],
 fracture:[],
 iris:[],
 eventhorizon:[],
};
export const INSTRUMENT_UPGRADE_KEYS:Record<InstrumentKind,string[]>=Object.fromEntries(INSTRUMENT_KINDS.map(kind=>{
 const mode=kind==='livingink'?[p('inkMode','Pigment motion',0,2,1,0,'Motion'),{...p('simulationQuality','Chemical resolution',0,2,1,1),preparation:true},{...p('loopReturn','Loop return',0,.5,.01,.3,'Motion'),description:'Evolving chemistry: the share of the loop over which grown ink recedes back into its starting seeds, so the last frame flows into the first. At 0 the clip grows once and stops.'}]:kind==='relief'?[p('reliefMode','Relief construction',0,2,1,0)]:[];
 const obstacle=kind==='livingink'?[{...a('surfaceHole','Central obstacle',0,.8,.01,0,'Shape','A source-space circular void that redirects evolving pigment.'),preparation:kind==='livingink'}]:[];
 const added=[...field,...directed.map(d=>({...d,preparation:kind==='livingink'&&['travel','flowDirection','eddyScale'].includes(d.key)||d.preparation})),...mode,...obstacle,...material,...specific[kind]];
 INSTRUMENT_PARAMETERS[kind].push(...added.map(d=>({...d})));
 return [kind,added.map(d=>d.key)];
})) as Record<InstrumentKind,string[]>;
const BAR_FILLS=['barSolid','barFade','barGlow','barStripe','barLine','barGap'],fract=(n:number)=>n-Math.floor(n);
/** The fill barDeal (instrument-shaders.ts) gives the one block of the middle row and the rows beside it. */
function barFills(v:Record<string,number>):string{
 return [47,0,1].map(row=>{
  const q=[1.9,row+1.9,1.9].map(n=>fract(n*.1031+v.seed%1_000_003*.000017)),d=q[0]*(q[1]+33.33)+q[1]*(q[2]+33.33)+q[2]*(q[0]+33.33);
  let r=fract((q[0]+q[1]+2*d)*(q[2]+d))*BAR_FILLS.reduce((sum,key)=>sum+v[key],0);
  return BAR_FILLS.findIndex(key=>(r-=v[key])<0);
 }).join();
}
/** Controls that do nothing with the layer's settings as they are: hidden, but a MIDI knob keeps their place. No rule reads the control it hides, so a slider never vanishes under the hand. */
export function idleControls({kind,params:v,modulations:m}:Pick<Layer,'kind'|'params'|'modulations'>):Set<string>{
 const on=(...keys:string[])=>keys.some(key=>v[key]>0||m[key]),idle=new Set<string>(),hide=(when:boolean,...keys:string[])=>{if(when)for(const key of keys)idle.add(key);};
 if(kind==='louvre'){hide(v.totemFigure>0,'totemSweep');hide(v.totemFigure===1||v.totemFigure===3,'totemTurns');}
 if(kind==='lantern')hide(v.lampCopies<2,'lampStagger');
 if(kind==='agate'){const pipe=v.agateView>0;hide(pipe,'agateEyes','agateSpread','agateLobes');hide(!pipe,'agateTravel','agatePetals');hide(v.agateEyes<2,'agateSpread');hide(v.agateStyle===2,'agateGrain');}
 if(kind==='dotlattice')hide(v.dotRelief===1,'dotTurn');
 if(kind==='relief'){hide(!on('panelLight','panelGlow'),'panelBands','panelCycle');hide(v.panelMove>0,'hingeBias');hide(v.panelMove===2,'axis');}
 if(kind==='super8')hide(v.mode!==0&&v.mode!==2,'fullFrame');
 // The full-frame oil layouts have no pressed pools, and no lens until Dome brings it in.
 if(kind==='oil'&&v.layout>0){
  hide(true,'cellComplexity','drag');hide(!on('dome'),'lensSize','lensAspect','lensDepth','dispersion','lift','refraction');
  hide(v.layout<3&&!on('dome'),'deformation');hide(v.layout===1,'poolSize','filaments');hide(v.layout>2,'shadow');hide(v.layout>2&&!on('dome'),'anisotropy');hide(v.layout===3,'cellSize','softness');
 }
 if(kind==='resonance'){hide(!on('sandGlow'),'sandScatter','plateGlow','plateRipple','sandCycle');hide(v.sandGlow>=1&&!m.sandGlow,'grains','nodalSoftness','fill','relief','roughness','clearcoat','anisotropy','sheenAngle','lightAngle','lightHeight','fillLight');}
 if(kind==='fluted'){const clear=v.fluteGlass>=1&&!m.fluteGlass;hide(!on('fluteGlass'),'fluteBend','fluteRainbow','glassScene');hide(clear,'fluteLens','fluteRib','fluteTint');hide(clear&&!on('paneSplit'),'paneJag','paneSeamA','paneSeamB');hide(clear&&v.glassScene>0&&!m.glassScene,'marbleSwirl','marbleSpread','marbleShadow');}
 if(kind==='scope')hide(v.traces<1&&!m.traces,'traceSpread','traceNest');
 if(kind==='sculpture'){hide(!on('sculptLines'),'sculptLineCount','sculptLineWidth','sculptLineTwist','sculptLineRun');hide(v.sculptCopies<2&&!m.sculptCopies,'sculptGap','sculptLag');}
 if(kind==='moire'){hide(v.moireForm===1,'moireAngle','moireSweep');hide(v.moireForm===2,'moireSwell');hide(!on('moireTint'),'moireCycle','moireEdge');hide(!on('moireCrisp','moireGhost'),'moireSoft');}
 if(kind==='solidlight'){hide(v.rayForm===2,'rayOpen','raySlits');hide(!on('rayChase'),'rayChases');hide(!on('raySmoke'),'raySmokeSize');hide(!on('raySmoke')&&!(v.rayForm===0&&on('raySlits')),'rayDrift');}
 if(kind==='cathedral'){hide(!on('navePulse'),'naveWaves','naveRuns');hide(!on('naveFloor'),'naveRipple');}
 // The pieces are solids seen in perspective, so the flat bends pass them by.
 if(kind==='fracture'){hide(true,'stretch','warp','warpScale','twist');hide(!on('shardLight'),'shardRays');hide(!on('shardFace'),'shardShine');}
 if(kind==='iris'){const dive=v.eyeRows<2&&v.eyeDive!==0;hide(v.eyeRows<2,'eyeTogether');hide(v.eyeRows>1,'eyeDive');hide(dive,'eyeLid','eyeBlinks','eyeShine','eyeInside','eyeWhite','eyeVeins');hide(dive||!on('eyeLook'),'eyeGlances');hide(!on('eyePulse'),'eyePulses');hide(!on('eyeWhite'),'eyeVeins');}
 if(kind==='eventhorizon'){hide(!on('holePulse'),'holePulses');hide(!on('holeBend'),'holeHalo');}
 if(kind==='chromablocks'){
  const whole=v.barWidth>=2.5&&!m.barWidth,single=whole&&v.barRows<=1&&!m.barRows;
  hide(whole,'barSlide','barFlow');hide(single,'barUneven');
  // One still block a row has one fill, so a share matters only if it can change which fill the seed deals it.
  if(single&&v.barSteps<1&&!BAR_FILLS.some(key=>m[key]))for(const key of BAR_FILLS)hide(barFills({...v,[key]:0})===barFills({...v,[key]:1}),key);
  hide(!on('barPulse'),'barHits');hide(!on('barFade'),'barSwell');hide(!on('barLine'),'barFine','barStand','barLoose');
  hide(!on('barSolid','barGlow','barStripe'),'barFringe');hide(!on('barSolid','barStripe','barLine'),'barCycle');
 }
 return idle;
}
const PALETTE_FINISHES=['toonMix','gradMix','gradeShadowTint','gradeHighlightTint','strataAmount','glowMix','printMix','ledAmount','charAmount','tileAmount'];
/** Prism-coloured rings and bare stone bring their own colours, so all six swatches do nothing until a finish takes them up. */
export function paletteIdle({kind,params:v,modulations:m}:Pick<Layer,'kind'|'params'|'modulations'>):boolean{
 // A half-clear stone lets the background swatch through its cracks.
 return (kind==='rings'&&v.ringColour===0||kind==='texturecuts'&&v.textureSet===1&&v.backgroundOpacity===1&&!m.backgroundOpacity)&&!PALETTE_FINISHES.some(key=>v[key]>0||m[key]);
}
// Kinetic Relief as lit solids: the shared start of every wall look.
const WALL={reliefMode:1,scale:1,motion:1,panelLight:1,backgroundOpacity:1,shadow:.75};
// Resonant Sand as glowing grains: the shared start of every look.
const LIT_SAND={sandGlow:1,motion:1,backgroundOpacity:1,grainSize:130,bandWidth:.08};
// Fluted Glass as clear ribs across the whole frame: the shared start of every look.
const CLEAR_GLASS={fluteGlass:1,paneOpen:1,paneBreath:0,paneSplit:0,paneJag:0,fluteStagger:0,fluteHighlight:.7};
const cool=ELECTRIC,pearl=LIME_VIOLET;
// Glitch tunnels: hard cuts streamed outward through the glitch echo controls.
const GLITCH_ECHO={backgroundOpacity:0,echo:1,echoBlend:1,echoEdge:.6,echoWindow:.5,echoSquare:.7,echoRound:.25,motion:.35};
const GLITCH_TUNNELS=[
 {id:'cut-tunnel',name:'Cut Tunnel',palette:ELECTRIC,params:{...GLITCH_ECHO,cuts:200,echoZoom:1.05,echoLens:.15,echoStreak:.4,echoStreakAxis:1,echoBlock:8,echoCrush:.7,echoHue:12,echoSlip:.25}},
 {id:'square-descent',name:'Square Descent',palette:CYAN_YELLOW,params:{...GLITCH_ECHO,cuts:160,echoSquare:1,echoRound:.35,echoZoom:1.06,echoLens:.25,echoStreak:.25,echoStreakAxis:1,echoBlock:6,echoCrush:.85,echoHue:15,echoSlip:.3}},
 {id:'stair-fall',name:'Stair Fall',palette:HOT_SIGNAL,params:{...GLITCH_ECHO,cuts:120,echoWindow:.42,echoZoom:1.045,echoLens:.05,echoStreak:.5,echoCrush:.3,echoHue:6,echoTiltX:.12,echoTiltY:.04,echoCentreX:-.25,echoCentreY:.06}},
];
// Prism Rings: every look is tuned at Show (20 s breath), Pattern scale 1. Palette: [0..2] primaries, [3] ink, [4] paper, [5] field.
const RING={scale:1,motion:1,ringSafety:1};
const RING_LOOKS=[
 {id:'prism-breath',name:'Prism Breath',palette:['#ff0000','#00ff00','#0000ff','#000000','#bdbdbd','#08080c'],params:{...RING}},
 {id:'pulse-rings',name:'Pulse Rings',palette:['#ff0000','#00ff00','#0000ff','#08080c','#f4f0e6','#08080c'],params:{...RING,ringsLow:4,ringsHigh:60,ringFlow:5,ringWobble:0,prismAmount:0,ringColour:2,ringEdge:.1,ringWeight:.45,ringWeightDrift:.2,ringBreath:.8,ringPaper:1}},
 {id:'facet-halo',name:'Facet Halo',palette:['#ff3d7f','#ffd23d','#2ee6d6','#000000','#ffffff','#08080c'],params:{...RING,ringFacets:6,ringColour:1,prismSpin:1,ringsLow:6,ringsHigh:90,ringWobble:.15,prismAmount:1.6,ringWeight:.55,ringFlow:3,ringPaper:.9}},
 {id:'spiral-bloom',name:'Spiral Bloom',palette:['#7a2bff','#ff5e2b','#2bd9ff','#000000','#ffffff','#0a0614'],params:{...RING,ringColour:1,ringsLow:10,ringsHigh:120,ringWobble:.8,ringWobbleScale:1.2,prismAmount:.8,ringFlow:-3,ringWeight:.5,ringPaper:.9,prismSpin:-1,ringFacets:5,twist:1.6,warp:.4}},
 {id:'oil-ripple',name:'Oil Ripple',palette:['#ff8a1f','#c4143c','#ffe08a','#000000','#ffffff','#140305'],params:{...RING,ringWobble:1,ringWobbleScale:1,prismPatches:3,ringColour:1,ringEdge:.5,ringsLow:4,ringsHigh:20,prismAmount:1.2,ringFlow:1,ringWeight:.6,ringWeightDrift:.3,ringPaper:.85,warp:.6,warpScale:4}},
 {id:'infinite-tunnel',name:'Infinite Tunnel',palette:['#00e5ff','#ff2d9a','#ffe600','#000000','#ffffff','#04030f'],params:{...RING,ringSpacing:1,ringPlayback:1,ringsLow:14,ringsHigh:70,ringBreath:.35,ringFlow:3,ringWobble:.25,prismAmount:1.4,ringWeight:.5,ringWeightDrift:.5,ringColour:1,ringPaper:.9,prismSpin:1}},
 {id:'static-fan',name:'Static Fan',palette:['#ff0000','#00ff00','#0000ff','#000000','#ffffff','#000000'],params:{...RING,prismAmount:2.4,ringsLow:30,ringsHigh:200,ringWobble:.25,ringFlow:4,prismSpin:2,ringWeight:.4,ringWeightDrift:.8,prismPatches:2,ringTear:.6}},
];
// Strata: every look carries its own lines (the shared strata settings) and glow.
const STRATA_LOOKS:{id:string;name:string;palette:string[];params:Record<string,number>}[]=[
 {id:'strata-pillar',name:'Pillar',palette:['#ff2a2a','#ffb01e','#19e38a','#2f7bff','#8a35ff','#000000'],params:{formKind:2,formTurn:.12,strataPivot:.3,strataDensity:.45,strataCarry:0,strataFill:.5,strataShade:.75,strataSpread:1.1,strataFlow:24,glowMix:.55,glowThreshold:.35,glowSize:.4}},
 {id:'strata-torch',name:'Torch',palette:['#ffb300','#ff5a00','#ffe45c','#d92500','#ff8a1f','#000000'],params:{formKind:2,formTurn:-.45,formNod:.15,formLight:35,strataShape:1,strataCentreY:-.62,strataPivot:-.45,strataDensity:.56,strataCarry:0,strataFill:.5,strataShade:.9,strataSpread:.6,strataFlow:30,glowMix:.65,glowThreshold:.35,glowSize:.45}},
 {id:'strata-two',name:'Face to Face',palette:['#ff2d9a','#7a2cff','#22d3ff','#3a1bd6','#ff8ad0','#000000'],params:{formKind:3,formSpread:.42,formLight:90,formRim:.7,strataAngle:0,strataPivot:0,strataDensity:.52,strataCarry:0,strataFill:.45,strataShade:.5,strataSpread:.9,strataFlow:24,glowMix:.6,glowThreshold:.35,glowSize:.4}},
 {id:'strata-violet-dunes',name:'Violet Dunes',palette:['#7b2cff','#ff3fc8','#2b1bd6','#39d8ff','#b06bff','#000000'],params:{formKind:0,scale:1.3,strataShape:1,strataCentreX:-.55,strataCentreY:-.6,strataPivot:-1,strataDensity:.42,strataFill:.55,strataShade:.6,strataSpread:.55,strataFlow:20,glowMix:.45,glowThreshold:.4,glowSize:.4}},
 {id:'strata-blue-fall',name:'Blue Fall',palette:['#0a6bff','#35d6ff','#e8fbff','#1430c8','#4b8dff','#000000'],params:{formKind:1,formCount:6,formBulk:.6,formSpread:.9,strataAngle:90,strataPivot:-1,strataDensity:.68,strataCarry:.05,strataFill:.45,strataShade:.5,strataSpread:.5,strataFlow:30,glowMix:.65,glowThreshold:.35,glowSize:.45}},
 {id:'strata-gold-knot',name:'Gold Knot',palette:['#ffc21a','#ff7a00','#fff0a8','#c23b00','#ffd95c','#000000'],params:{formKind:4,formCount:3,formBulk:.5,strataAngle:90,strataPivot:-1,strataDensity:.52,strataCarry:0,strataFill:.45,strataShade:.7,strataSpread:.5,strataFlow:24,glowMix:.55,glowThreshold:.35,glowSize:.4}},
 {id:'strata-halo',name:'Halo',palette:['#d8f6ff','#38a0ff','#ffffff','#1560d8','#9ec8ff','#000000'],params:{formKind:2,formNod:-.3,strataShape:1,strataCentreY:.22,strataPivot:-1,strataDensity:.62,strataWidth:.8,strataCarry:0,strataFill:.25,strataShade:.8,strataDots:1,strataSpread:.5,strataFlow:40,glowMix:.5,glowThreshold:.45,glowSize:.35}},
 {id:'strata-acid-wire',name:'Acid Wire',palette:['#c8ff1a','#19ffb0','#fff95c','#00c26e','#8dff3a','#000000'],params:{formKind:0,scale:.8,formFold:.85,strataAngle:35,strataPivot:0,strataDensity:.38,strataWidth:1.2,strataFill:0,strataCarry:0,strataSpread:.3,strataFlow:-16,glowMix:.45,glowThreshold:.35,glowSize:.3}},
];
export interface InstrumentInfo {kind:InstrumentKind;name:string;description:string;palette:string[];looks:{id:string;name:string;params:Record<string,number>;palette?:string[]}[]}
export const INSTRUMENTS:InstrumentInfo[]=[
 {kind:'livingink',name:'Living Ink',description:'Seeded cellular pigment · embossed lace',palette:pearl,looks:[{id:'ivory-coral',name:'Lime Coral',params:{}}]},
 {kind:'relief',name:'Kinetic Relief',description:'Lit panels · pistons · folding walls',palette:pearl,looks:[
  {id:'porcelain-shutters',name:'Neon Shutters',palette:['#ff1f6b','#ff7a00','#ffd400','#19e3ff','#5a16ff','#05030c'],params:{...WALL,panelWave:1,columns:7,opening:.95,panelGlow:1,panelView:.6,waveCount:2}},
  {id:'basalt-scales',name:'Basalt Scales',palette:['#c6ff00','#19ffa3','#00c8ff','#4a2bff','#d42bff','#020208'],params:{...WALL,panelMove:1,panelWave:1,columns:9,opening:.8,panelView:.5,waveCount:2}},
  {id:'piston-swell',name:'Piston Swell',palette:['#eaf6ff','#38c8ff','#0a4bff','#1a0a8c','#7a3cff','#010208'],params:{...WALL,panelMove:2,panelWave:1,columns:14,opening:1,panelView:1,panelGlow:.6,waveCount:3,roughness:.25}},
  {id:'city-block',name:'City Block',palette:['#ffd23f','#ff8a00','#ff2a1a','#e0006a','#6a00d8','#080106'],params:{...WALL,panelMove:2,panelWave:3,columns:9,opening:1,depth:1,panelView:1,waveCount:2}}]},
 {kind:'resonance',name:'Resonant Sand',description:'Glowing sand · standing waves',palette:pearl,looks:[
  {id:'salt-mandala',name:'Hot Mandala',palette:['#ff1f6b','#ff7a00','#ffd400','#19e3ff','#5a16ff','#05030c'],params:{...LIT_SAND,figureSym:1,modeA:4,modeB:7,modalBlend:0,harmonic:.4,plateGlow:.9,sequence:3,snap:.6,scale:1.4}},
  {id:'midnight-membrane',name:'Midnight Membrane',palette:['#eaf6ff','#38c8ff','#0a4bff','#1a0a8c','#7a3cff','#010208'],params:{...LIT_SAND,figureSym:1,modeA:2,modeB:5,modalBlend:0,plateRipple:4,sandScatter:.8,sequence:2,snap:.5,scale:1.2}},
  {id:'rose-window',name:'Rose Window',palette:['#ffb000','#ff5a00','#ff1a3c','#d4008f','#5b12ff','#050008'],params:{...LIT_SAND,radialMix:1,modeA:8,modeB:3,plateGlow:1,plateRipple:3,sequence:3,snap:.8,scale:1.5}},
  {id:'deep-bloom',name:'Deep Bloom',palette:['#c6ff00','#19ffa3','#00c8ff','#4a2bff','#d42bff','#020208'],params:{...LIT_SAND,figureSym:1,radialMix:.7,modeA:6,modeB:3,plateRipple:6,plateGlow:.7,sandScatter:.6,sequence:2,snap:.7,scale:1.5}}]},
 {kind:'texturecuts',name:'Texture Cuts',description:'Hard cuts between stone, gravel and pixel textures',palette:ELECTRIC,looks:[{id:'rapid-cuts',name:'Rapid Cuts',params:{cuts:40,motion:.35}},{id:'stone-cuts',name:'Stone Cuts',palette:SOLAR,params:{cuts:24,textureSet:1,motion:.5,scale:1.6}},{id:'pixel-cuts',name:'Pixel Cuts',palette:HOT_SIGNAL,params:{cuts:48,textureSet:2,motion:.25,scale:2}},...GLITCH_TUNNELS]},
 {kind:'glitchtunnel',name:'Feedback Glitch',description:'A box of fresh pictures streams outward through corrupting echoes',palette:ELECTRIC,looks:[{id:'feedback-glitch',name:'Feedback Glitch',params:{}},{id:'neon-collapse',name:'Neon Collapse',palette:CANDY,params:{glitch:1.3,colourDrift:.02,crush:.3,hueShift:4,switches:20,pixelSize:6}},{id:'glitch-staircase',name:'Glitch Staircase',palette:HOT_SIGNAL,params:{tiltX:.1,tiltY:.03,vanishX:-.22,streaks:.4,lens:.08,glitch:1.4,boxSize:.32}},{id:'static-bloom',name:'Static Bloom',palette:CYAN_YELLOW,params:{lens:.2,punch:.06,pixelSize:4,edge:.6,tunnelZoom:1.05,boxRound:.5,glitch:.7}},{id:'melted-signal',name:'Melted Signal',palette:LIME_VIOLET,params:{melt:.6,streaks:.3,streakAxis:1,colourDrift:.02,glitch:.6,tunnelZoom:1.025}}]},
 {kind:'rings',name:'Prism Rings',description:'Breathing rings that split into colour',palette:RING_LOOKS[0].palette!,looks:RING_LOOKS},
 {kind:'fluted',name:'Fluted Glass',description:'Colour and lamps through clear ribs',palette:['#f2661a','#e0607f','#8d8aa6','#98a02c','#d4470f','#0a0c05'],looks:[
  {id:'marble-glass',name:'Marble Glass',palette:['#ff2a1f','#ff8a00','#ff2f92','#7a2cff','#3a1fff','#05010c'],params:{...CLEAR_GLASS,fluteWidth:.6,marbleSpread:2,marbleShadow:.4,marbleFlow:.7}},
  {id:'lamp-glass',name:'Lamp Glass',palette:['#ff3d00','#ffa000','#ff2a4d','#e01fb0','#7a1cff','#07010a'],params:{...CLEAR_GLASS,glassScene:1,fluteWidth:.45,marbleDetail:.8,marbleFlow:.9}},
  {id:'night-beams',name:'Night Beams',palette:['#00d5ff','#2f7bff','#5a1fff','#ff2f92','#8a1fff','#010208'],params:{...CLEAR_GLASS,glassScene:2,fluteWidth:.8,marbleDetail:.7,fluteBend:.8,marbleFlow:.8}},
  {id:'glacier',name:'Glacier',palette:['#1f6fff','#38c8ff','#9ff4ff','#2fa0ff','#4a3cff','#010714'],params:{...CLEAR_GLASS,fluteWidth:.95,marbleSpread:1.5,marbleShadow:.55,fluteBend:.85,fluteRainbow:.6,marbleFlow:.5}},
  {id:'indigo-ink',name:'Indigo Ink',palette:['#3a3cff','#7a5cff','#1f1fd0','#b04cff','#2a6bff','#04030f'],params:{...CLEAR_GLASS,glassScene:1,scale:.75,fluteWidth:.25,marbleDetail:.35,fluteBend:.9,fluteHighlight:.5,marbleFlow:.7}},
  {id:'neon-ribs',name:'Neon Ribs',palette:['#ff2d95','#ff6a00','#ffd000','#ff2d95','#7a2cff','#050008'],params:{...CLEAR_GLASS,glassScene:2,scale:.75,fluteWidth:.3,marbleDetail:.95,fluteBend:1,fluteHighlight:.9,marbleFlow:.8,marbleDrift:.7}},
  {id:'moss-gold',name:'Moss and Gold',palette:['#ffc400','#8fe000','#1fc46a','#b8f000','#ff8a00','#030a04'],params:{...CLEAR_GLASS,fluteWidth:.75,marbleSwirl:.4,marbleSpread:1.4,marbleShadow:.45,fluteHighlight:.6}},
  {id:'pastel-calm',name:'Pastel Calm',palette:['#ffb09a','#ff9ac8','#b79cff','#9ac8ff','#ffc0a8','#2a1440'],params:{...CLEAR_GLASS,glassScene:1,scale:.6,fluteWidth:.5,marbleDetail:.15,fluteSoft:.8,fluteHighlight:.4,fluteBend:.4,marbleFlow:.5,marbleDrift:.3}}]},
 {kind:'soundtunnel',name:'Sound Tunnel',description:'A tunnel of glowing dust that ripples with the music',palette:['#ffc93d','#ff6a1f','#ff1464','#8a1fff','#1f3dff','#020106'],looks:[
  {id:'tunnel-afterglow',name:'Afterglow',params:{soundLight:1.3,glowMix:.45}},
  {id:'tunnel-aurora',name:'Aurora',palette:['#d8ff4d','#1fff9a','#00cfe8','#2f5bff','#a81fff','#000208'],params:{soundView:.42,soundFolds:2,soundRipple:1.3,soundHole:.3,soundSpacing:.24,soundLength:48,soundSwing:.5,glowMix:.4}},
  {id:'tunnel-blades',name:'Blades',palette:['#ffffff','#8fe6ff','#1fb0ff','#0f55ff','#3a1fff','#00030a'],params:{scale:.78,soundView:1,soundTilt:0,soundFolds:1,soundRipple:1.5,soundHole:.46,soundSpacing:.42,soundSwing:.12,soundFlow:-4,soundLength:24,soundGrain:.2,glowMix:.35}},
  {id:'tunnel-throat',name:'Throat',palette:['#ff3dd4','#ff1a5c','#ff6a00','#ffc800','#6a1fff','#050003'],params:{soundView:.06,soundFly:.3,soundTilt:.05,soundFolds:4,soundRipple:1.5,soundHole:.42,soundSpacing:.5,soundLength:36,soundSwing:.2,soundFlow:8,soundHaze:.55,soundDotSize:.75,soundLight:2.4,soundGrain:.25,glowMix:.5}},
  {id:'tunnel-reactor',name:'Reactor',palette:['#f2ff5c','#39ff8a','#19c8ff','#ff3dbb','#ff2f6e','#030006'],params:{soundLight:1.4,scale:.68,soundView:.4,soundLength:9,soundSpacing:.26,soundFolds:4,soundRipple:.9,soundHole:.36,soundSpin:1,soundFlow:3,soundSwing:.7,soundTilt:.35,soundBeats:12,glowMix:.4}},
  {id:'tunnel-voyage',name:'Voyage',palette:['#ffd84d','#ff6a1f','#ff1486','#5f1fff','#00b8ff','#020107'],params:{soundView:.8,soundJourney:1,soundSwing:.1,soundRipple:1.15,soundFolds:4,soundHole:.44,soundSpacing:.34,soundLength:48,soundFlow:6,glowMix:.45}},
  {id:'tunnel-hush',name:'Hush',palette:['#ffe3f0','#ff9fd8','#a58cff','#4f8dff','#3fc4f0','#05050f'],params:{soundView:.7,soundRipple:.45,soundFolds:2,soundSpacing:.22,soundLength:48,soundFlow:3,soundBeats:4,soundSwing:.25,soundDots:4,soundDotSize:.8,soundLight:.7,glowMix:.3}},
 ]},
 {kind:'louvre',name:'Louvre Totem',description:'A glowing figure seen through stacked lens slats',palette:['#ff2fe0','#ff3208','#8fc8ff','#22ff48','#5200ff','#07041c'],looks:[{id:'louvre-totem',name:'Totem',params:{}},
  {id:'louvre-crystal',name:'Crystal Idol',palette:['#00e5ff','#1238ff','#0a0030','#ff2a6d','#ffb300','#03020f'],params:{totemFigure:2,totemSize:1.25,slatCount:19,slatLens:.15,totemBands:1.2,totemTurns:1}},
  {id:'louvre-eclipse',name:'Eclipse',palette:['#ff5a00','#ffd23d','#fff3c4','#c4002f','#2a0010','#050003'],params:{totemFigure:1,slatCount:9,slatLens:.8,totemBands:.7,totemCycle:1,slatShift:0,totemRim:.9}},
  {id:'louvre-halo-stack',name:'Halo Stack',palette:['#d4ff00','#00ffa2','#007a5a','#7a2cff','#ff4fd8','#03060a'],params:{totemFigure:4,slatCount:20,slatLens:.12,totemBands:1.1,totemRim:.8,slatShift:.02,totemTurns:2}},
  {id:'louvre-colonnade',name:'Colonnade',palette:['#ff71ce','#b967ff','#01cdfe','#05ffa1','#fffb96','#120a24'],params:{totemFigure:3,totemCopies:4,slatCount:12,slatSlip:.35,totemBands:1.6,slatLens:.25}},
  {id:'louvre-mono',name:'Night Slats',palette:['#ffffff','#8f97a8','#1c2230','#05060a','#5a6272','#000000'],params:{totemFigure:0,slatCount:30,slatLens:.4,slatShift:.03,totemBands:1.3,totemCycle:1}}]},
 {kind:'strands',name:'Wave Strands',description:'Bending bands of light that twinkle out of the dark',palette:['#e0122e','#1f2bff','#12c9a4','#ff8a1c','#8a2be2','#020104'],looks:[{id:'wave-strands',name:'Night Weave',params:{}},
  {id:'strands-cascade',name:'Cascade',palette:['#00e5ff','#0057ff','#b8fff0','#00ffa8','#7a5cff','#00040c'],params:{strandCount:26,strandRows:4,strandClimb:2,strandCarry:.9,strandSwing:.2,strandSpark:.5,strandRound:.7,strandMix:.4}},
  {id:'strands-embers',name:'Ember Threads',palette:['#ff3b00','#ffb000','#c4002f','#ff6a00','#ffe0a3','#060100'],params:{strandCount:80,strandRows:5,strandSpark:.8,strandTwinkle:3,strandCurve:.6,strandGlint:.8}},
  {id:'strands-op',name:'Op Ripple',palette:['#ffffff','#ffffff','#e8e8f0','#ffffff','#d8d8e8','#000000'],params:{strandCount:34,strandRows:6,strandSpark:.35,strandCarry:1,strandRound:0,strandSwing:1,strandWave:.7,strandGlint:0,strandMix:1,strandShade:.15,strandEdge:0}},
  {id:'strands-candy',name:'Candy Scales',palette:['#ff2e93','#ffe600','#00e5ff','#7a2cff','#39ff14','#12041c'],params:{strandCount:18,strandRows:9,strandSpark:0,strandCarry:0,strandRound:.6,strandSwing:.35,strandWave:.5,strandBend:1.2,strandShade:.2,strandEdge:.3}},
  {id:'strands-silk',name:'Silk Fall',palette:['#ffb3c1','#ff174d','#00e0c6','#009e94','#ffef5c','#08090f'],params:{strandCount:52,strandRows:2,strandCurve:0,strandBend:.55,strandCarry:1,strandSwing:.5,strandSpark:.4,strandRound:.8,strandMix:.35,strandWave:.8}}]},
 {kind:'lantern',name:'Lens Lantern',description:'A lamp of rising colour behind stacked glass rods',palette:['#0b3bb8','#1a2cff','#e312e0','#ff3a3a','#ffc928','#000000'],looks:[{id:'lens-lantern',name:'Lantern',params:{}},
  {id:'lantern-sunset',name:'Slit Sunset',palette:['#2a0a5e','#a1125e','#ff2e63','#ff8a1f','#ffe680','#080212'],params:{lampSize:.9,rodCount:11,rodPower:.3,rodPrism:.25,rodBack:.3,lampBands:.4,lampRise:1,lampBreath:.3,rodUneven:0}},
  {id:'lantern-reactor',name:'Reactor',palette:['#003b2e','#00a86b','#00ffb2','#c6ff00','#ffffff','#000503'],params:{lampShape:3,lampSize:.95,rodCount:9,rodPower:.75,rodPrism:.7,lampBands:1.4,lampRise:3,lampGlow:.5}},
  {id:'lantern-shrine',name:'Shrine Row',palette:['#5a0014','#c4001f','#ff3b00','#ffae00','#fff0b8','#070001'],params:{lampShape:1,lampCopies:5,lampSize:.85,rodCount:8,rodPower:.45,lampBands:.6,lampRise:2,lampStagger:1,rodPrism:.3}},
  {id:'lantern-ice',name:'Ice Prism',palette:['#04122e','#0f4bd8','#48c8ff','#c9f4ff','#ffffff','#00020a'],params:{lampShape:2,lampSize:1.1,rodCount:14,rodPower:.6,rodPrism:1,lampBands:1,lampStep:.2,rodUneven:.7}},
  {id:'lantern-pop',name:'Pop Barrel',palette:['#7b00ff','#ff00a8','#ff5e00','#fff200','#00f0ff','#0a0014'],params:{lampSize:1.2,rodCount:4.5,rodPower:.85,rodPrism:.9,lampBands:1.2,lampRise:3,lampStep:.9}}]},
 {kind:'agate',name:'Agate',description:'Thick wandering rings with glowing rims',palette:['#c2500c','#d3123f','#58ff1f','#5b1410','#a9b0cf','#170402'],looks:[{id:'agate-film',name:'Film Agate',params:{}},
  {id:'agate-neon',name:'Neon Contour',palette:['#0a2a66','#1560d8','#38a0ff','#0b3f9c','#d8f6ff','#000000'],params:{agateStyle:1,agateEyes:5,agateRings:4.5,agateWobble:.7,agateLobes:2.2,agateSpread:.9,agateRim:.8}},
  {id:'agate-thermal',name:'Thermal Ring',palette:['#c25e00','#2aa3ff','#ffc21a','#360900','#fff0a8','#120300'],params:{agateStyle:2,agateRings:1.6,agateWidth:.24,agateWobble:.45,agateLobes:1.2,agateRim:.7,agateGlow:.6}},
  {id:'agate-paper',name:'Paper Reef',palette:['#fbf7f4','#8fc0f0','#d8323a','#d9c2f0','#ffffff','#f4efe8'],params:{agateStyle:3,agateRings:3.4,agateWidth:.36,agateWobble:.55,agateRim:.7,agateGrain:.5}},
  {id:'agate-lagoon',name:'Lagoon Stone',palette:['#1f6fe0','#9ec8ff','#17f0c0','#0a2c86','#f0fbff','#02081a'],params:{agateRings:2.4,agateEyes:2,agateWidth:.42,agateMottle:.9,agateRim:.45,agateLobes:1.3}},
  {id:'agate-many-eyes',name:'Many Eyes',palette:['#e8101c','#ff1f8a','#ffb01f','#5c0010','#ffd9a0','#140003'],params:{agateEyes:5,agateRings:6,agateWidth:.4,agateSpread:1,agateFlow:-2,agateRim:.7,agateGrain:.25}},
  {id:'agate-throat',name:'Red Throat',palette:['#f5140f','#ff1468','#ffa51f','#7d0a08','#ff7a5c','#050000'],params:{agateView:1,agateRings:5,agateWidth:.32,agateWobble:.6,agateRim:.8,agateGlow:.25}},
  {id:'agate-petals',name:'Petal Shaft',palette:['#2a0a66','#5b18d8','#9dff2e','#3c0b9c','#f4ffd8','#020008'],params:{agateView:1,agateStyle:1,agateRings:5,agateWidth:.34,agateWobble:.7,agateRim:.8,agatePetals:8,agateTravel:2,agateFlow:-1}}]},
 {kind:'dotlattice',name:'Dot Lattice',description:'A folding wall of dots, lit by waves of heat',palette:['#ff0000','#00ff00','#0000ff','#ffffff','#3a1c14','#000000'],looks:[{id:'dot-blackbody',name:'Blackbody',params:{}},
  {id:'dot-marquee',name:'Marquee',palette:['#ff2a00','#ff9500','#ffd97a','#fff6dc','#4a1a05','#050100'],params:{dotCount:22,dotSize:.95,dotFold:.35,dotBands:1.4,dotLag:.35,dotSplit:.2,dotSoft:.55,dotBed:.8,dotContrast:.55}},
  {id:'dot-ultra',name:'Ultra Cone',palette:['#ff00c8','#5a2bff','#00e5ff','#f4eaff','#1a0a3c','#04000c'],params:{dotRelief:1,dotCount:54,dotFold:.66,dotBands:1.5,dotSplit:.6,dotLag:.6,dotPulse:3}},
  {id:'dot-ridge',name:'Fold Line',palette:['#c6ff00','#00ffa2','#0066ff','#f8ffe8','#06281c','#000603'],params:{dotRelief:2,dotCount:46,dotFold:-.7,dotBands:1.2,dotSplit:.6,dotWander:.6}},
  {id:'dot-dunes',name:'Dunes',palette:['#ff3b6b','#ffb14a','#6b4bff','#fff2ea','#2a0c22','#08020a'],params:{dotRelief:3,dotCount:64,dotFold:.5,dotTurn:0,dotWander:.7,dotBands:1.1,dotSplit:.5,dotLag:.55}},
  {id:'dot-mono',name:'White Noise Wall',palette:['#ffffff','#ffffff','#ffffff','#ffffff','#16181d','#000000'],params:{dotCount:64,dotFold:.7,dotBands:1.6,dotSplit:0,dotLag:0,dotTurn:-1,dotPulse:3,dotContrast:.8,dotGlow:0}},
  {id:'dot-twin',name:'Twin Peaks',palette:['#ff1f5a','#19e6c8','#4b2bff','#fff4e6','#1c0a2e','#050008'],params:{dotRelief:4,dotCount:46,dotFold:.62,dotBands:1.25,dotSplit:.6,dotLag:.6,dotWander:.15}}]},
 // Palette: [0] and [2] are the two edges of every band of light, [3] its heart; [1] and [4] are accents, [5] the ground.
 {kind:'chromablocks',name:'Chroma Blocks',description:'Sliding blocks of pure colour, light and line',palette:['#ff1200','#ff5a1a','#0a4dff','#fff2fb','#00b8b0','#000000'],looks:[{id:'chroma-hall',name:'Hall of Light',palette:['#ff1400','#ff5a2a','#0022ff','#fff2f2','#1f86ff','#000002'],params:{barShape:6,barFloor:.9,barDetail:1.35,barSwell:.7,barScroll:1,barFlow:2,barRows:1,barWidth:2.5,barUneven:0,barSolid:0,barFade:1,barGlow:0,barStripe:0,barLine:0,barGap:0,barSteps:0,barCycle:0,barSlide:0}},
  {id:'chroma-ramp',name:'Afterglow',palette:['#ff0c00','#ff4a1e','#0040ff','#ffd2f6','#2f9bff','#000002'],params:{barFloor:.8,barDetail:1.4,barSwell:.7,barScroll:1,barFlow:2,barRows:1,barWidth:2.5,barUneven:0,barSolid:0,barFade:1,barGlow:0,barStripe:0,barLine:0,barGap:0,barSteps:0,barCycle:0,barSlide:0}},
  {id:'chroma-corner',name:'Corner',palette:['#ff0c00','#ff5a28','#0068ff','#ffc0ec','#7f8aff','#010004'],params:{barShape:7,barFloor:.8,barDetail:1.5,barSwell:.5,barScroll:1,barFlow:2,barRows:1,barWidth:.9,barUneven:.5,barSolid:0,barFade:1,barGlow:0,barStripe:0,barLine:0,barGap:0,barSteps:0,barCycle:0,barSlide:0}},
  {id:'chroma-aurora',name:'Aurora',palette:['#7a1cff','#ff2fb4','#00a88a','#d6fff2','#1fb6ff','#00030a'],params:{barFlow:1,barRows:1.6,barWidth:1.6,barUneven:.7,barMelt:.7,barSolid:0,barFade:1,barGlow:0,barStripe:0,barLine:0,barGap:0,barDetail:.75,barSlide:1,barSwell:.6,barScroll:1,barSteps:0,barCycle:0}},
  {id:'chroma-room',name:'Colour Room',palette:['#ff0a1e','#ff5a8c','#3a1cff','#ffe2ee','#00e650','#020003'],params:{rotation:1.57,barFlow:2,barRows:1,barWidth:2.5,barUneven:0,barMelt:.4,barSwell:.6,barSolid:0,barFade:1,barGlow:0,barStripe:0,barLine:0,barGap:0,barDetail:1.2,barSlide:0,barScroll:1,barSteps:0,barCycle:0}},
  {id:'chroma-glide',name:'Glide',palette:['#ff0c00','#ff4a1a','#0064ff','#ffd0f0','#7a86ff','#000000'],params:{barFlow:1,barRows:4.5,barWidth:.62,barUneven:.12,barSolid:.08,barFade:1,barGlow:0,barStripe:.12,barLine:.22,barGap:.22,barFine:12,barStand:0,barLoose:.8,barFringe:.6,barDetail:.85,barSlide:2,barScroll:1,barSteps:0,barCycle:0}},
  {id:'chroma-horizon',name:'Horizon',palette:['#ff0a00','#ff5a00','#0040ff','#e4f0ff','#00a0c8','#000000'],params:{barOpen:.3,barFlow:2,barRows:9,barWidth:.7,barUneven:.3,barSolid:.2,barFade:1,barGlow:0,barStripe:.1,barLine:.35,barGap:.25,barFine:8,barStand:0,barLoose:.7,barFringe:.6,barDetail:.6,barSlide:2,barScroll:1,barSteps:0,barCycle:0,glowMix:.3,glowThreshold:.6,glowSize:.5}},
  {id:'chroma-tunnel',name:'Night Drive',palette:['#ff1030','#ff7a00','#0a4dff','#fff0fa','#00e0d0','#000003'],params:{barShape:4,barRows:5,barWidth:.8,barUneven:.7,barSolid:.6,barGlow:.7,barStripe:.2,barLine:.35,barGap:.6,barSlide:2,barPulse:.5,barHits:10,glowMix:.6,glowThreshold:.3,glowSize:.5}},
  {id:'chroma-score',name:'Colour Score',params:{}},
  {id:'chroma-spectrum',name:'Spectrum Panels',palette:['#ff1a00','#ff7ad0','#005bff','#ffd9f2','#a98bff','#000004'],params:{barRows:1,barWidth:.62,barUneven:.5,barSolid:0,barGlow:1,barStripe:0,barLine:0,barGap:0,barDetail:3.4,barFringe:1,barSlide:0,barSteps:0,barScroll:1}},
  {id:'chroma-neon',name:'Neon Stack',palette:['#ff0a2a','#00ff3c','#7a1cff','#ff2bf0','#ff8a00','#050006'],params:{barRows:13,barWidth:1.1,barUneven:.95,barSolid:1,barGlow:.15,barStripe:.15,barLine:.15,barGap:.45,barFringe:.12,barSteps:8}},
  {id:'chroma-melt',name:'Meltdown',palette:['#ff2400','#ff0088','#0a3cff','#ffc2f4','#00c8ff','#02000a'],params:{barRows:4.5,barWidth:1.8,barUneven:.8,barMelt:1,barSolid:.5,barGlow:1,barStripe:0,barLine:0,barGap:.1,barDetail:1.1,barFringe:1,barSteps:3}},
  {id:'chroma-arch',name:'Sun Disc',palette:['#ff2e00','#ffd000','#ff008c','#fff3c0','#7a1cff','#0a0010'],params:{barShape:1,barRows:11,barWidth:.5,barUneven:.6,barSolid:.8,barGlow:.6,barStripe:.2,barLine:.25,barGap:.3,barFringe:.5,barTravel:1}},
  {id:'chroma-diamond',name:'Diamond Cut',palette:['#00e5ff','#7a2cff','#ff1f8f','#f4ffff','#c6ff00','#03000c'],params:{barShape:2,barRows:9,barWidth:.4,barUneven:.7,barMelt:.12,barSolid:.6,barGlow:.8,barLine:.35,barGap:.25,barFringe:.6,barTravel:1}},
  {id:'chroma-shift',name:'Shape Shifter',palette:['#ff0055','#00f0a0','#2b3cff','#fff8e0','#ffb000','#04000a'],params:{barShape:5,barRows:8,barWidth:.5,barUneven:.6,barSolid:.7,barGlow:.7,barStripe:.25,barLine:.2,barGap:.25}},
  {id:'chroma-barcode',name:'Barcode',palette:['#ffffff','#c8d4e8','#ffffff','#ffffff','#ffffff','#000000'],params:{barRows:5,barWidth:.9,barUneven:.9,barSolid:.15,barGlow:0,barStripe:.6,barLine:1,barGap:.4,barFine:14,barFringe:0,barDetail:1.4,barSteps:8}},
  {id:'chroma-warp',name:'Light Speed',palette:['#ff00a0','#7a2cff','#0060ff','#ffe0ff','#00f0ff','#010008'],params:{barShape:4,barRows:9,barWidth:1.6,barUneven:.9,barMelt:.9,barSolid:.4,barGlow:1,barStripe:.2,barLine:0,barGap:.8,barFringe:1,barSlide:3,barDetail:1.3,glowMix:.7,glowThreshold:.3,glowSize:.6}},
  {id:'chroma-strike',name:'Light Organ',palette:['#ff1a00','#ff00b8','#2a3cff','#fff4d6','#ff6a00','#030002'],params:{barRows:9,barWidth:.3,barUneven:.3,barSolid:1,barGlow:.5,barStripe:.1,barLine:.1,barGap:.1,barSlide:0,barPulse:1,barHits:12,barSteps:2,glowMix:.8,glowThreshold:.25,glowSize:.45}}]},
 {kind:'strata',name:'Strata',description:'Glowing contour lines that stream off a moving form',palette:STRATA_LOOKS[0].palette!,looks:STRATA_LOOKS},
 {kind:'moire',name:'Moiré',description:'Two fine gratings that beat into slow, huge fringes',palette:['#ff8a00','#ff2a3d','#ff1f9e','#5b2bff','#1257ff','#030208'],looks:[{id:'moire-rings',name:'Beat Rings',params:{}},
  {id:'moire-lens',name:'Lens',palette:['#00e5ff','#1a4bff','#7a2cff','#ff1f8f','#8a1fff','#02020a'],params:{moireForm:0,moireLines:40,moireDetune:0,moireAngle:0,moireOffset:0,moireSwell:.35,moireOrbit:0,moireBands:.2,moireCrisp:.45}},
  {id:'moire-turbine',name:'Turbine',palette:['#ffc21a','#ff4a00','#6a14ff','#5a18ff','#ff0a5c','#050008'],params:{moireForm:2,moireLines:44,moireDetune:.05,moireOffset:.62,moireSlide:-1,moireOrbit:.34,moireBands:1,moireCycle:-1,moireEdge:0,moireShine:.15,moireCrisp:.3,moireGhost:0}},
  {id:'moire-mesh',name:'Mesh',palette:['#b4ff00','#00f08a','#00b3ff','#4a4bff','#00d8c0','#010603'],params:{moireForm:3,moireLines:30,moireWeight:.55,moireDetune:.02,moireAngle:.06,moireOffset:0,moireOrbit:.15,moireBands:.25,moireCrisp:.5,moireGhost:0}},
  {id:'moire-aurora',name:'Aurora',palette:['#00ffa8','#00c2ff','#3d4bff','#b14bff','#00ffd5','#01040a'],params:{moireForm:0,moireLines:60,moireWeight:.42,moireDetune:.004,moireAngle:.02,moireOffset:0,moireSwell:.05,moireOrbit:.1,moireSweep:.03,moireBands:.3,moireCrisp:.25,moireGhost:0}},
  {id:'moire-newsprint',name:'Newsprint',palette:['#101014','#101014','#e3262f','#e3262f','#17337a','#f4efe6'],params:{moireLines:44,moireDetune:.03,moireOffset:.35,moireOrbit:.2,moireBands:.25,moireCrisp:1,moireGhost:0,moireEdge:0,moireShine:0}},
  {id:'moire-silver',name:'Silver',palette:['#ffffff','#aab4c8','#ffffff','#e8edf5','#7f8ba3','#000000'],params:{moireLines:96,moireWeight:.4,moireDetune:.006,moireOffset:.18,moireOrbit:.08,moireTint:0,moireCrisp:.7,moireGhost:.05}}]},
 {kind:'solidlight',name:'Solid Light',description:'Sheets and cones of light hanging in smoke',palette:['#ff1f4b','#ff5a1a','#ff2f8a','#a01fff','#ff3a2a','#010104'],looks:[{id:'light-fan',name:'Fan',params:{rayCount:7,raySpread:.55,raySmoke:.55,rayPower:2.4,rayNear:1.2,rayHues:.7,raySmokeSize:1.2,rayOpen:.9,glowMix:.4,glowThreshold:.5}},
  {id:'light-funnel',name:'Funnel',palette:['#5ab8ff','#2a6bff','#1a3fff','#7ad8ff','#3a5bff','#010208'],params:{rayForm:1,rayCount:1,raySpread:.34,rayOpen:1,rayTurn:.62,rayTilt:-.05,rayNear:2.4,raySmoke:.9,raySmokeSize:.9,rayPower:3.4,rayReach:1,raySwing:.6,rayHues:.4,rayCycle:0,rayFloor:1,glowMix:.35,glowThreshold:.5}},
  {id:'light-rig',name:'Rig',palette:['#00d8ff','#1a7bff','#5a2bff','#00ffc8','#2a4bff','#010106'],params:{rayForm:2,rayPlace:1,rayCount:14,raySpread:.75,rayThick:.2,rayFloor:1,rayTilt:-.15,rayNear:1.9,rayChase:.7,rayChases:2,rayPower:2,raySwing:.8,raySmoke:.5,glowMix:.4,glowThreshold:.4}},
  {id:'light-crossfire',name:'Crossfire',palette:['#ff1fa0','#ff2a4a','#7a1fff','#2a4bff','#c01fff','#020006'],params:{rayPlace:4,rayCount:3,raySpread:.4,rayOpen:.22,rayPower:2.6,rayThick:.08,raySmoke:.85,rayHues:.8,raySwing:.8,rayNear:1.4,raySmokeSize:.7,glowMix:.35,glowThreshold:.5}},
  {id:'light-duel',name:'Duel',palette:['#ff2a4a','#ff5a1a','#ff1fa0','#7a2bff','#1a7bff','#000002'],params:{rayPlace:3,rayCount:4,raySpread:.55,rayOpen:.35,rayThick:0,raySmoke:.85,rayHues:.8,rayPower:2.4,raySwing:.35,rayNear:1.8,rayLamp:.2,rayTilt:-.05,rayFloor:.9,raySmokeSize:.7,glowMix:.35,glowThreshold:.5}},
  {id:'light-barrel',name:'Barrel',palette:['#1affa0','#00c86a','#1ae0ff','#00ffd0','#3aff6a','#000301'],params:{rayForm:1,rayCount:6,raySpread:.8,raySlits:10,rayOpen:.9,raySpin:1,rayNear:1.4,rayThick:.05,raySmoke:.6,rayPower:2.6,rayHues:.6,rayLamp:.3,rayFloor:.9,glowMix:.4,glowThreshold:.4}},
  {id:'light-searchlights',name:'Searchlights',palette:['#ffb04a','#ff8a2a','#ff5a1a','#ffa03a','#ff4a1a','#030101'],params:{rayForm:2,rayPlace:2,rayCount:6,raySpread:.5,rayThick:.5,raySmoke:.85,raySmokeSize:.7,rayPower:2.2,raySwing:1,rayReach:.9,rayNear:2,rayHues:.5,rayTilt:-.08,rayFloor:.8,glowMix:.35,glowThreshold:.5}},
  {id:'light-curtain',name:'Curtain',palette:['#b41fff','#5a2bff','#ff2fd0','#2a6bff','#8a4bff','#010005'],params:{rayPlace:1,rayCount:7,raySpread:.5,rayTurn:.55,rayTilt:-.05,rayOpen:.9,raySlits:14,rayThick:.15,raySmoke:.85,rayFloor:1,rayPower:2.8,rayNear:1.6,rayHues:.7,raySmokeSize:.8,glowMix:.4,glowThreshold:.4}}]},
 {kind:'cathedral',name:'Cathedral',description:'An endless hall of arches lit from hidden light',palette:['#ff2a1a','#ff5a1a','#ff8a1a','#ffc04a','#ffe0a0','#020102'],looks:[{id:'nave-vesper',name:'Vesper',params:{naveLight:1.6,naveHues:.28,naveNeon:.35,naveMist:.55,naveCycle:0,naveGlass:1,naveGap:1.5,naveRib:.15,naveStep:.2,naveZoom:.85,glowMix:.4,glowThreshold:.5,glowSize:.5}},
  {id:'nave-nocturne',name:'Nocturne',palette:['#4ac8ff','#1a6bff','#2a3fff','#7ae0ff','#1aa0ff','#010207'],params:{naveForm:1,naveWide:1.2,naveLight:1.5,naveNeon:.2,naveStone:.6,naveMist:.6,naveHigh:-.6,naveGap:1.8,naveRipple:.45,naveHues:.3,naveWash:.5,naveZoom:.75,naveGlass:1,naveRib:.12,glowMix:.4,glowThreshold:.5,glowSize:.5}},
  {id:'nave-concrete',name:'Concrete',palette:['#ff6a2a','#ff8a3a','#ffc88a','#ff9a4a','#ff5a2a','#020202'],params:{naveForm:2,naveWide:1.7,naveStone:1,naveNeon:0,naveLight:3,naveRib:.45,naveStep:.45,naveWash:.45,naveSide:.35,naveFloor:.55,naveRipple:.05,naveMist:.35,naveCycle:0,naveHues:.1,glowMix:.35,glowThreshold:.6,glowSize:.5}},
  {id:'nave-vortex',name:'Vortex',palette:['#ff2fa0','#c01fff','#5a2bff','#ff3f5a','#8a1fff','#020006'],params:{naveForm:3,naveWide:1.1,naveFloor:0,naveTwist:.5,naveBend:.35,naveNeon:1,naveUp:0,naveStone:0,naveGap:.7,naveTravel:4,naveLight:1.6,naveHues:.7,glowMix:.35,glowThreshold:.6,glowSize:.4}},
  {id:'nave-gable',name:'Gable',palette:['#ff3f8a','#ff7a3a','#ff2ad0','#8a2bff','#ff5a5a','#020004'],params:{naveForm:4,naveWide:2.2,naveNeon:1.6,naveLight:.8,naveFloor:1,naveRipple:.2,naveGap:1.4,naveStone:0,naveHues:.8,naveMist:.5,naveGlass:1,naveRib:.15,naveZoom:.8,glowMix:.4,glowThreshold:.5,glowSize:.5}},
  {id:'nave-canal',name:'Canal',palette:['#1affd0','#00b8a8','#1a8bff','#5affb0','#00d8ff','#000304'],params:{naveWide:2.4,naveHigh:-.8,naveRipple:.9,naveFloor:1,naveBend:.3,naveLight:1.5,naveMist:.6,naveGap:1.6,naveHues:.5,naveTravel:1,naveStone:.5,naveGlass:.8,naveRib:.15,naveZoom:.85,glowMix:.4,glowThreshold:.5,glowSize:.5}},
  {id:'nave-express',name:'Express',palette:['#3a5bff','#2a8bff','#7ae8ff','#5a3bff','#1a6bff','#000003'],params:{naveForm:2,naveWide:1.8,naveGap:.45,naveRib:.4,naveNeon:1.3,naveLight:.9,naveTravel:8,naveRuns:6,navePulse:1,naveWaves:.12,naveStone:0,naveUp:.2,naveHues:.4,naveMist:.4,glowMix:.4,glowThreshold:.5,glowSize:.4}},
  {id:'nave-ascent',name:'Ascent',palette:['#ff5a1a','#ff2a3a','#ff8a2a','#ff3a6a','#ff1f8a','#030101'],params:{naveForm:0,naveWide:.9,naveRise:.22,naveGap:1.2,naveLight:1.5,naveHigh:-.3,naveNeon:.6,naveMist:.7,naveHues:.35,naveStep:.4,naveTwist:0,naveGlass:1,naveRib:.15,naveZoom:.7,glowMix:.4,glowThreshold:.5,glowSize:.5}}]},
 {kind:'fracture',name:'Fracture',description:'A wall that breaks and heals, with light behind it',palette:['#ff7a1a','#ff3a12','#ffb02a','#ff1f3a','#ff5a1a','#020102'],looks:[{id:'shard-strike',name:'Strike',params:{shardFace:.6,shardLight:2.2,shardRim:.8,shardAmount:.9,shardThick:.35,shardX:.15,shardY:.1,shardSparks:.8,glowMix:.3,glowThreshold:.6}},
  {id:'shard-crust',name:'Crust',palette:['#ff5a12','#ffb01a','#ff2a0a','#ff8a1a','#ff3a1a','#020000'],params:{shardCut:1,shardCount:9,shardFace:.12,shardShine:.1,shardRim:1,shardLight:2.8,shardAmount:.55,shardTumble:.2,shardGap:.3,shardRays:.4,shardSparks:.6,glowMix:.4,glowThreshold:.5}},
  {id:'shard-supernova',name:'Supernova',palette:['#5ad8ff','#2a6bff','#8a3bff','#1affe0','#4a2bff','#010108'],params:{shardMove:1,shardThick:.06,shardCount:18,shardAmount:.75,shardTumble:.7,shardShine:.9,shardFace:1.3,shardLight:2,shardRays:1,shardRim:1,shardSparks:1,shardHues:.9,glowMix:.4,glowThreshold:.5}},
  {id:'shard-demolition',name:'Demolition',palette:['#ff2f6a','#ff5a3a','#c01fff','#ff2fc0','#6a2bff','#020004'],params:{shardCut:3,shardMove:2,shardCount:9,shardThick:.22,shardFace:1.1,shardShine:.35,shardLight:1.6,shardBeats:2,shardRim:.8,shardHues:.3,shardSparks:.4,glowMix:.3,glowThreshold:.5}},
  {id:'shard-whirl',name:'Whirl',palette:['#7a5aff','#2a6bff','#c03bff','#1ab0ff','#ff3fc0','#010106'],params:{shardMove:3,shardCount:14,shardThick:.08,shardShine:1,shardFace:1.2,shardLight:1.6,shardRays:.7,shardAmount:.8,shardTumble:.6,shardBeats:1,glowMix:.35,glowThreshold:.5}},
  {id:'shard-icefall',name:'Icefall',palette:['#aaf0ff','#3ab8ff','#1a5aff','#5affea','#2a8bff','#000308'],params:{shardCut:2,shardCount:12,shardShine:.9,shardFace:.8,shardLight:1.8,shardThick:.2,shardAmount:.8,shardRim:1,shardY:.6,shardHues:.6,shardCycle:0,shardSparks:.5,glowMix:.3,glowThreshold:.6}},
  {id:'shard-facade',name:'Facade',palette:['#8a3bff','#3a4bff','#ff2fd0','#1a9bff','#c02bff','#010006'],params:{shardCut:3,shardCount:8,shardThick:.9,shardTumble:0,shardStagger:1,shardAmount:1,shardShine:.2,shardFace:.4,shardLight:2.4,shardRim:1,shardGap:.1,shardRays:.3,shardHues:.6,glowMix:.4,glowThreshold:.4}},
  {id:'shard-glitter',name:'Glitter',palette:['#3affa0','#00d8c0','#b0ff3a','#1aa0ff','#5affd0','#000302'],params:{shardCount:34,shardThick:.05,shardMove:1,shardStagger:1,shardTumble:1,shardShine:1,shardFace:2,shardAmount:.55,shardLight:1.4,shardBeats:3,shardRays:.6,shardSparks:1,shardHues:.9,glowMix:.4,glowThreshold:.5}}]},
 {kind:'iris',name:'Iris',description:'Living eyes that look, blink and open',palette:['#ffb52a','#ff6a1a','#a8c01a','#0fb8a0','#0a5bff','#010103'],looks:[{id:'eye-amber',name:'Amber',params:{eyeSize:2.3,eyeWhite:.08,eyeInside:1,eyeVeins:.2}},
  {id:'eye-reptile',name:'Reptile',palette:['#d8ff3d','#9be000','#ffb400','#ff5a00','#2a5a00','#000201'],params:{eyeSize:2.9,eyeSlit:1,eyePupil:.3,eyeFibres:90,eyeWhite:0,eyeGlances:8,eyeRelief:.9,eyeCrown:.3,eyeHues:.3}},
  {id:'eye-swarm',name:'Swarm',palette:['#ffb02a','#ff4a1a','#ff2f8a','#5a2bff','#1a8bff','#000002'],params:{eyeRows:4,eyeSize:1.1,eyeHues:1.4,eyeTogether:.9,eyeFibres:40,eyeWhite:.1,eyeGlances:6,eyeLook:.8,eyeGlow:1,eyeInside:.6}},
  {id:'eye-rabbit-hole',name:'Rabbit Hole',palette:['#ff8a1a','#ff3a1a','#ff1f7a','#7a1fff','#1a6bff','#020004'],params:{eyeDive:2,eyePupil:.32,eyeHues:.8,eyeGlow:1,eyeCurl:.4,eyePulse:.15}},
  {id:'eye-watchers',name:'Watchers',palette:['#ff2f8a','#ff6a3a','#c01fff','#1ad8ff','#ff1f5a','#010003'],params:{eyeRows:3,eyeLid:.35,eyeSize:1.3,eyeBlinks:2,eyeHues:1,eyeTogether:.75,eyeWhite:.12,eyeGlances:4,eyeLook:.7,eyeFibres:44,eyeInside:.6}},
  {id:'eye-glacier',name:'Glacier',palette:['#e8fcff','#7ad8ff','#1a8bff','#1a3fff','#0a1fa0','#000006'],params:{eyeSize:2.4,eyeCurl:.8,eyeFibres:110,eyeGlow:1.4,eyeWhite:0,eyeHues:.2,eyeStream:3,eyePupil:.42,eyeInside:1.2}},
  {id:'eye-eclipse',name:'Eclipse',palette:['#fff0b0','#ffa01a','#ff4a0a','#c01a0a','#ff7a1a','#000000'],params:{eyeSize:1.3,eyePupil:.66,eyeWhite:0,eyeShine:0,eyeGlow:2,eyeHues:.15,eyeStream:4,eyeRelief:.3,eyeCrown:.2,eyeLook:0,eyeFibres:130,glowMix:.6,glowThreshold:.3,glowSize:.7,eyeInside:.5}},
  {id:'eye-pair',name:'Wink',palette:['#3affc0','#00c8ff','#2a5bff','#b0ff5a','#00ffa0','#000204'],params:{eyeRows:2,eyeLid:.2,eyeSize:1.5,eyeBlinks:3,eyeTogether:.2,eyeSlit:.5,eyeHues:.7,eyeWhite:.15,eyeGlances:6,eyeInside:.8}}]},
 {kind:'eventhorizon',name:'Event Horizon',description:'A black hole that bends its own disc of light',palette:['#fff0cf','#ffb04a','#ff5a12','#a81a0a','#3a6bff','#000002'],looks:[{id:'hole-gargantua',name:'Gargantua',params:{holeTilt:.06,holeNear:10,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-quasar',name:'Quasar',palette:['#d8faff','#5ad8ff','#1a6bff','#5a2bff','#b01fff','#000008'],params:{holeTilt:.45,holeStorm:1,holeRings:.15,holeNear:11,holeSpin:4,holeRoll:-.15,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-jets',name:'Jets',palette:['#ffd0ea','#ff4aa8','#ff1f6a','#8a1fff','#3ab8ff','#020006'],params:{holeJets:1,holeTilt:.2,holeNear:14,holeOuter:8,holeRoll:.2,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-brink',name:'Brink',palette:['#fff0cf','#ff9a3a','#ff4a12','#c01a3a','#ff2f8a','#020001'],params:{holeNear:5.2,holeTilt:.03,holeRoll:.3,holeRings:.8,holeSpin:1,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-rings',name:'Ringworld',palette:['#ffe8c8','#ffb06a','#c88aff','#5a8bff','#3ad8ff','#010106'],params:{holeBend:.35,holeRings:1,holeStorm:.15,holeInner:3.5,holeOuter:11,holeTilt:.3,holeNear:14,holeRoll:.25,holeBeam:.3,holeHues:.9,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-pulse',name:'Beacon',palette:['#c8ff4a','#5aff3a','#00e08a','#00a8c8','#1affd0','#000302'],params:{holePulse:1,holeTilt:.6,holePulses:6,holeNear:12,holeRings:.2,holeStorm:.3,holeHues:.6,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-plunge',name:'Plunge',palette:['#ffd0b0','#ff5a6a','#ff1f5a','#a01fff','#5a4bff','#020003'],params:{holePlunge:1,holeTilt:.16,holeNear:18,holeStorm:.9,holeOuter:12,holeOrbit:1,holeRoll:-.3,glowMix:.3,glowThreshold:.55,glowSize:.2}},
  {id:'hole-halo',name:'Corona',palette:['#f0f8ff','#8ac0ff','#2a6bff','#2a3fff','#1a3fd0','#000002'],params:{holeTilt:.97,holeNear:9,holeInner:2.2,holeOuter:7,holeStorm:1,holeRings:.7,holeHalo:1,holeSpin:-3,holeBeam:.2,holeHues:.6,holePower:1.5,glowMix:.3,glowThreshold:.55,glowSize:.2}}]},
];
export function isInstrument(kind:string):kind is InstrumentKind{return (INSTRUMENT_KINDS as readonly string[]).includes(kind);}

const explorations:Partial<Record<InstrumentKind,InstrumentInfo['looks'][number]>>={
 resonance:{id:'orbital-cymatics',name:'Orbital Cymatics',palette:['#ffe9a8','#ff9d2e','#ff3d2e','#ff2fa0','#2f7bff','#030108'],params:{...LIT_SAND,figureSym:1,radialMix:.35,modeA:3,modeB:8,harmonic:.3,grainSize:180,plateRipple:5,plateGlow:.6,scale:1.8,sequence:3,snap:.7}},
};
for(const info of INSTRUMENTS){const look=explorations[info.kind];if(look)info.looks.push(look);}

// Authored behaviour studies within the existing instruments. References and
// original design decisions: docs/projection-media-direction-2026-11-10.md.
export const PROJECTION_LOOK_IDS=['ink-estuary','tidal-pigment','breathing-facade','folding-copper','quiet-monument'];
const studies:Partial<Record<InstrumentKind,InstrumentInfo['looks']>>={
 livingink:[
  {id:'ink-estuary',name:'Ink Estuary · Evolving',palette:cool,params:{...FLAT_FINISH,toonBands:4,pigmentCarry:.1,ageColour:1,edgeSoftness:0,inkMode:2,scale:2.2,travel:.55,pattern:3,motion:1,relief:.18,seedCoverage:.5,development:1.2,pigment:.6,edgeInk:.6,backgroundOpacity:0}},
  {id:'tidal-pigment',name:'Tidal Pigment · Loop',palette:SOLAR,params:{inkMode:1,organic:.55,scale:1.8,pattern:1,motion:1,flow:.5,relief:.35,edgeInk:.5,flowDirection:.35,backgroundOpacity:0}},
 ],
 relief:[
  {id:'breathing-facade',name:'Breathing Facade',palette:['#ff2e93','#ff8a5c','#21e6d5','#2f6bff','#c03bff','#04030a'],params:{...WALL,panelMove:1,panelWave:2,columns:8,axis:2,opening:1,panelMix:.55,panelView:.7,waveCount:1,phaseSpread:.25}},
  {id:'copper-concertina',name:'Copper Concertina',
   palette:['#c46738','#781d27','#ffbf80','#d97849','#ffcf97','#241523'],
   params:{reliefMode:2,scale:1.52,columns:6,motion:1,opening:1,delaySpread:.94,pause:.7,
     lightAngle:2.6,lightHeight:.24,fillLight:.42,roughness:.38,clearcoat:.34,shadow:.85,
     backgroundOpacity:1,panelLight:.55,panelBands:.9,panelGlow:.12}},
  {id:'folding-copper',name:'Folding Copper',palette:['#ffcf97','#ff8a3c','#c43a14','#ff5a5a','#7a1c2e','#0a0204'],params:{...WALL,columns:6,axis:1,panelWave:0,opening:1,depth:.4,panelGlow:.9,panelBands:.35,panelView:.75,waveCount:2,lightAngle:-.9}},
  {id:'quiet-monument',name:'Quiet Monument',palette:['#2a3cff','#7a2bff','#00b4ff','#ff3fc8','#1430c8','#020106'],params:{...WALL,panelMove:2,panelWave:4,columns:8,panelMix:.9,opening:.8,panelBands:.3,panelView:.9,panelGlow:.8,waveCount:1,roughness:.5,gap:.1}},
 ],
};
for(const info of INSTRUMENTS)info.looks.push(...(studies[info.kind]??[]));
// Loop ink travels one pattern period per loop in staggered pulses instead of breathing in place.
const INK_TRAVEL:Record<string,Record<string,number>>={
 'ivory-coral':{inkMode:1,motion:1,flowDirection:.3,delayShape:0,delaySpread:.2,pause:.15},
 'tidal-pigment':{delayShape:2,delaySpread:.2,pause:.15},
};
for(const look of INSTRUMENTS.find(i=>i.kind==='livingink')!.looks)look.params={...FLAT_FINISH,...look.params,...INK_TRAVEL[look.id]};
