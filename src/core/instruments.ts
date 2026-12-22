import { ELECTRIC, HOT_SIGNAL, LIME_VIOLET, SOLAR, CANDY, CYAN_YELLOW, FLAT_FINISH } from './palettes';
import { TIMING_PARAMETERS } from './timing';
import { RING_TIERS } from './rings';
import { FLUTE_TIERS } from './flutes';
import type { ParameterDefinition } from '../shared/types';

export const INSTRUMENT_KINDS = ['livingink','relief','resonance','texturecuts','glitchtunnel','rings','fluted','soundtunnel'] as const;
export type InstrumentKind = typeof INSTRUMENT_KINDS[number];
const p=(key:string,label:string,min:number,max:number,step:number,value:number,section:ParameterDefinition['section']='Shape'):ParameterDefinition=>({key,label,min,max,step,default:value,section});
const lighting=()=>[p('lightAngle','Light angle',-Math.PI,Math.PI,.01,-.7,'Material'),p('roughness','Roughness',.08,1,.01,.35,'Material')];
const common=()=>[p('scale','Pattern scale',.3,8,.01,2.4),p('rotation','Direction',-Math.PI,Math.PI,.01,0),p('motion','Motion amount',0,1,.01,.35,'Motion'),p('cycles','Cycles per loop',1,8,1,1,'Motion'),p('backgroundOpacity','Field background',0,1,.01,1,'Material'),p('saturation','Saturation',0,2,.01,1,'Material'),p('hue','Hue shift',-Math.PI,Math.PI,.01,0,'Material'),p('exposure','Exposure',.25,2,.01,1,'Material')];
// Prism Rings: Pattern scale and Motion amount default to 1 here (the clip's own size and full motion).
const q=(key:string,label:string,min:number,max:number,step:number,value:number,section:ParameterDefinition['section'],description:string):ParameterDefinition=>({...p(key,label,min,max,step,value,section),description});
const ringTiers=RING_TIERS.map(t=>`${t.name} ${Number.isFinite(t.edgeHz)?t.edgeHz+' Hz':'no limit'}${Number.isFinite(t.edgeHz)?`, contrast ${t.contrast.toFixed(1)}`:''}, ${t.pixelFloor} px`).join('; ');
const glassTiers=FLUTE_TIERS.map(t=>`${t.name} ${t.contrast<1?'contrast '+t.contrast.toFixed(2):'no contrast cap'}, ${Number.isFinite(t.flowHz)?'flow '+t.flowHz+' cycles per second':'no flow cap'}, ${Number.isFinite(t.edgeHz)?'rib edges '+t.edgeHz+' Hz':'rib edges uncapped'}, ribs under ${t.pixelFloor} px fade into the average tint, ${Number.isFinite(t.driftRate)?'drift '+t.driftRate+' turns/s':'no drift cap'}, ${t.breathFloor>0?'breath swing shrinks so no edge moves faster than this allows':'full breath swing'}`).join('; ');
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
 relief:[...TIMING_PARAMETERS.map(d=>({...d})),{...p('panelMix','Panel sizes',0,1,.01,0),description:'Mixes large, medium and small panels instead of one uniform grid. Solid relief only.'},a('gap','Joint spacing',.01,.24,.005,.08),a('stagger','Row stagger',0,1,.01,0),a('hingeBias','Hinge position',-1,1,.01,0),a('roundness','Plate rounding',0,1,.01,0),a('phaseSpread','Opening variation',0,1,.01,0,'Motion')],
 resonance:[{...p('sequence','Mode score',0,3,1,0,'Motion'),description:'Holds one figure, then snaps to the next mode, stepping through this many changes and back to the first each loop. 0 keeps one figure.'},{...p('snap','Snap speed',0,1,.01,.5,'Motion'),description:'How quickly the sand reorganises between figures in a mode score.'},{...p('fill','Plate fill',0,1,.01,0,'Material'),description:'Fills the plate between the sand lines with two palette colours instead of leaving it clear.'},a('radialMix','Circular modes',0,1,.01,0),a('harmonic','Harmonic detail',0,1,.01,0),a('grainSize','Grain density',40,260,1,130,'Material'),a('nodalSoftness','Nodal softness',0,1,.01,0,'Material')],
 texturecuts:[],
 glitchtunnel:[],
 rings:[a('prismAngle','Prism angle',-Math.PI,Math.PI,.01,-.55,'Shape','Direction the colour channels are offset along.'),a('prismSpin','Prism spin',-3,3,1,0,'Motion','Whole turns of the colour offset per loop; this changes the colours over time.'),a('prismPatches','Prism patches',0,3,.01,1,'Shape','Patchy noise added to the colour offsets, so fringes vary across the picture.'),a('prismSpread','Prism spread',0,2,.01,1,'Shape','How much ring spacing differs between the three colours, so fringes grow toward the edges.'),a('ringWobbleScale','Wobble size',.5,6,.01,2.2,'Shape','Size of the wobble features; low values make broad swells, high values fine ripples.'),a('ringWobbleSpeed','Wobble speed',0,2,.01,1,'Motion','How fast the wobble evolves over the loop.'),a('ringCentreX','Centre X',-.5,.5,.005,0,'Shape','Horizontal position of the ring centre.'),a('ringCentreY','Centre Y',-.5,.5,.005,0,'Shape','Vertical position of the ring centre.'),a('ringWander','Centre wander',0,1,.01,.4,'Motion','How far the centre drifts over each breath.'),a('ringHold','Breath reach',1,1.35,.01,1.35,'Motion','How far each breath climbs toward Dense: 1.35 reaches the full peak; lower values scale the whole climb down, to about three quarters at 1.'),a('ringFacets','Facets',0,12,1,0,'Shape','0 to 2 keep the rings round; 3 to 12 turn them into polygons with that many sides.'),a('ringEdge','Edge softness',0,1,.01,0,'Shape','Softens the edge of each ring.'),a('ringPaper','Paper level',.3,1,.01,.733,'Material','Brightness of the paper between rings.'),a('ringTear','Tear',0,1,.01,0,'Material','Streak glitch that tears the rings sideways. Off by default.')],
 soundtunnel:[a('soundSpin','Spin',-3,3,1,0,'Motion','Whole turns of the discs per loop.'),a('soundStart','Sound starts',0,1,1,1,'Motion','Where new sound enters the tunnel. From One end, a sound shows late if that end is out of view.'),a('soundDelay','Sound delay',.01,.25,.005,.06,'Motion','Seconds live sound takes to pass from one disc to the next.'),a('soundGrain','Grain',0,1,.01,.45,'Material','Scatters the dots; 0 sets them in exact rings.'),a('soundHaze','Haze',0,1,.01,.3,'Material','Dims the far discs and sinks them into the later palette colours, for more depth.'),a('soundFocus','Lens blur',0,1,.01,.35,'Material','Softens dots close to the camera, like a real lens.')],
 fluted:[a('paneSeamA','Seam A',.2,.7,.005,.5,'Shape','Where the first seam sits, measured from the top of the frame.'),a('paneSeamB','Seam B',.6,.95,.005,.86,'Shape','Where the second seam sits, measured from the top of the frame; held at least 0.1 below seam A.'),a('fluteSway','Sway',0,1,.01,.3,'Motion','Slides the glimpse of field inside each flute; rib edges stay still.'),a('fluteStagger','Stagger',0,1,.01,.4,'Shape','A fixed random offset of each flute\'s glimpse.'),a('fluteHighlight','Highlight',0,1,.01,.3,'Material','Brightness of the pale edge on each rib.')],
};
export const INSTRUMENT_UPGRADE_KEYS:Record<InstrumentKind,string[]>=Object.fromEntries(INSTRUMENT_KINDS.map(kind=>{
 const mode=kind==='livingink'?[p('inkMode','Pigment motion',0,2,1,0,'Motion'),{...p('simulationQuality','Chemical resolution',0,2,1,1),preparation:true},{...p('loopReturn','Loop return',0,.5,.01,.3,'Motion'),description:'Evolving chemistry: the share of the loop over which grown ink recedes back into its starting seeds, so the last frame flows into the first. At 0 the clip grows once and stops.'}]:kind==='relief'?[p('reliefMode','Relief construction',0,2,1,0)]:[];
 const obstacle=kind==='livingink'?[{...a('surfaceHole','Central obstacle',0,.8,.01,0,'Shape','A source-space circular void that redirects evolving pigment.'),preparation:kind==='livingink'}]:[];
 const added=[...field,...directed.map(d=>({...d,preparation:kind==='livingink'&&['travel','flowDirection','eddyScale'].includes(d.key)||d.preparation})),...mode,...obstacle,...material,...specific[kind]];
 INSTRUMENT_PARAMETERS[kind].push(...added.map(d=>({...d})));
 return [kind,added.map(d=>d.key)];
})) as Record<InstrumentKind,string[]>;
const cool=ELECTRIC,warm=HOT_SIGNAL,pearl=LIME_VIOLET;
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
export interface InstrumentInfo {kind:InstrumentKind;name:string;description:string;palette:string[];looks:{id:string;name:string;params:Record<string,number>;palette?:string[]}[]}
export const INSTRUMENTS:InstrumentInfo[]=[
 {kind:'livingink',name:'Living Ink',description:'Seeded cellular pigment · embossed lace',palette:pearl,looks:[{id:'ivory-coral',name:'Lime Coral',params:{}}]},
 {kind:'relief',name:'Kinetic Relief',description:'Hinged ceramic shutters · architectural depth',palette:pearl,looks:[{id:'porcelain-shutters',name:'Neon Shutters',params:{scale:1,columns:7}},{id:'basalt-scales',name:'Basalt Scales',palette:cool,params:{scale:1.3,columns:6,axis:2,opening:.45,depth:.8,roughness:.65}}]},
 {kind:'resonance',name:'Resonant Sand',description:'Standing-wave figures · granular membranes',palette:pearl,looks:[{id:'salt-mandala',name:'Hot Mandala',palette:HOT_SIGNAL,params:{sequence:3,snap:.5,fill:1,motion:1,toonMix:0,scale:1.4,bandWidth:.12}},{id:'midnight-membrane',name:'Midnight Membrane',palette:cool,params:{modeA:2,modeB:5,grains:.3,relief:.8,bandWidth:.18,sequence:2,snap:.3,fill:1,toonMix:0,scale:1.4}}]},
 {kind:'texturecuts',name:'Texture Cuts',description:'Hard cuts between stone, gravel and pixel textures',palette:ELECTRIC,looks:[{id:'rapid-cuts',name:'Rapid Cuts',params:{cuts:40,motion:.35}},{id:'stone-cuts',name:'Stone Cuts',palette:SOLAR,params:{cuts:24,textureSet:1,motion:.5,scale:1.6}},{id:'pixel-cuts',name:'Pixel Cuts',palette:HOT_SIGNAL,params:{cuts:48,textureSet:2,motion:.25,scale:2}},...GLITCH_TUNNELS]},
 {kind:'glitchtunnel',name:'Feedback Glitch',description:'A box of fresh pictures streams outward through corrupting echoes',palette:ELECTRIC,looks:[{id:'feedback-glitch',name:'Feedback Glitch',params:{}},{id:'neon-collapse',name:'Neon Collapse',palette:CANDY,params:{glitch:1.3,colourDrift:.02,crush:.3,hueShift:4,switches:20,pixelSize:6}},{id:'glitch-staircase',name:'Glitch Staircase',palette:HOT_SIGNAL,params:{tiltX:.1,tiltY:.03,vanishX:-.22,streaks:.4,lens:.08,glitch:1.4,boxSize:.32}},{id:'static-bloom',name:'Static Bloom',palette:CYAN_YELLOW,params:{lens:.2,punch:.06,pixelSize:4,edge:.6,tunnelZoom:1.05,boxRound:.5,glitch:.7}},{id:'melted-signal',name:'Melted Signal',palette:LIME_VIOLET,params:{melt:.6,streaks:.3,streakAxis:1,colourDrift:.02,glitch:.6,tunnelZoom:1.025}}]},
 {kind:'rings',name:'Prism Rings',description:'Breathing rings that split into colour',palette:RING_LOOKS[0].palette!,looks:RING_LOOKS},
 {kind:'fluted',name:'Fluted Glass',description:'Marbled colour seen through ribbed glass',palette:['#f2661a','#e0607f','#8d8aa6','#98a02c','#d4470f','#0a0c05'],looks:[{id:'marble-glass',name:'Marble Glass',params:{fluteWidth:.285,fluteRib:.42,fluteTint:1,fluteHighlight:.5,marbleSpread:1.8}},
  {id:'glacier',name:'Glacier',palette:['#1f6fd1','#38b6e8','#8fe3ee','#5a5fd8','#d8f1f7','#06101c'],params:{fluteWidth:.2,marbleSwirl:.8,paneSplit:1,paneOpen:.6,marbleFlow:.35}},
  {id:'indigo-ink',name:'Indigo Ink',palette:['#2a2f8f','#5b61c8','#1b1d5a','#8c90e0','#0d0f33','#05060f'],params:{fluteWidth:.108,fluteRib:.22,fluteHighlight:.5,marbleSpread:2.2,marbleShadow:.7,paneBreath:.5}},
  {id:'neon-ribs',name:'Neon Ribs',palette:['#ff2d95','#ffe600','#00e5ff','#7a2cff','#39ff14','#050008'],params:{fluteWidth:.2,fluteRib:.4,fluteTint:1,fluteHighlight:.6,marbleDetail:.6,marbleDrift:.9,marbleFlow:.8}},
  {id:'moss-gold',name:'Moss and Gold',palette:['#c9a227','#7a8f2a','#3f6b2a','#e0b84a','#a8541e','#0b0d04'],params:{fluteWidth:.302,fluteRib:.4,fluteHighlight:.4,fluteLens:.8,marbleSwirl:.4,paneJag:.9,paneOpen:.5}},
  {id:'pastel-calm',name:'Pastel Calm',palette:['#f4b6a3','#e8a7c3','#b9a6e0','#a6c3e8','#c5e0b0','#1a1620'],params:{fluteWidth:.066,fluteRib:.35,fluteTint:.5,fluteHighlight:.1,marbleSpread:.8,marbleShadow:.12,marbleFlow:.25,marbleDrift:.3,fluteSoft:.4,paneBreath:.5}}]},
 {kind:'soundtunnel',name:'Sound Tunnel',description:'A tunnel of glowing dust that ripples with the music',palette:['#ffc93d','#ff6a1f','#ff1464','#8a1fff','#1f3dff','#020106'],looks:[
  {id:'tunnel-afterglow',name:'Afterglow',params:{soundLight:1.3,glowMix:.45}},
  {id:'tunnel-aurora',name:'Aurora',palette:['#d8ff4d','#1fff9a','#00cfe8','#2f5bff','#a81fff','#000208'],params:{soundView:.42,soundFolds:2,soundRipple:1.3,soundHole:.3,soundSpacing:.24,soundLength:48,soundSwing:.5,glowMix:.4}},
  {id:'tunnel-blades',name:'Blades',palette:['#ffffff','#8fe6ff','#1fb0ff','#0f55ff','#3a1fff','#00030a'],params:{scale:.78,soundView:1,soundTilt:0,soundFolds:1,soundRipple:1.5,soundHole:.46,soundSpacing:.42,soundSwing:.12,soundFlow:-4,soundLength:24,soundGrain:.2,glowMix:.35}},
  {id:'tunnel-throat',name:'Throat',palette:['#ff3dd4','#ff1a5c','#ff6a00','#ffc800','#6a1fff','#050003'],params:{soundView:.06,soundFly:.3,soundTilt:.05,soundFolds:4,soundRipple:1.5,soundHole:.42,soundSpacing:.5,soundLength:36,soundSwing:.2,soundFlow:8,soundHaze:.55,soundDotSize:.75,soundLight:2.4,soundGrain:.25,glowMix:.5}},
  {id:'tunnel-reactor',name:'Reactor',palette:['#f2ff5c','#39ff8a','#19c8ff','#ff3dbb','#ff2f6e','#030006'],params:{soundLight:1.4,scale:.68,soundView:.4,soundLength:9,soundSpacing:.26,soundFolds:4,soundRipple:.9,soundHole:.36,soundSpin:1,soundFlow:3,soundSwing:.7,soundTilt:.35,soundBeats:12,glowMix:.4}},
  {id:'tunnel-voyage',name:'Voyage',palette:['#ffd84d','#ff6a1f','#ff1486','#5f1fff','#00b8ff','#020107'],params:{soundView:.8,soundJourney:1,soundSwing:.1,soundRipple:1.15,soundFolds:4,soundHole:.44,soundSpacing:.34,soundLength:48,soundFlow:6,glowMix:.45}},
  {id:'tunnel-hush',name:'Hush',palette:['#ffe3f0','#ff9fd8','#a58cff','#4f8dff','#3fc4f0','#05050f'],params:{soundView:.7,soundRipple:.45,soundFolds:2,soundSpacing:.22,soundLength:48,soundFlow:3,soundBeats:4,soundSwing:.25,soundDots:4,soundDotSize:.8,soundLight:.7,glowMix:.3}},
 ]},
];
export function isInstrument(kind:string):kind is InstrumentKind{return (INSTRUMENT_KINDS as readonly string[]).includes(kind);}

const explorations:Partial<Record<InstrumentKind,InstrumentInfo['looks'][number]>>={
 resonance:{id:'orbital-cymatics',name:'Orbital Cymatics',palette:SOLAR,params:{radialMix:.8,harmonic:.3,grainSize:180,nodalSoftness:.12,warp:.05,scale:2,bandWidth:.13,sequence:3,snap:.7}},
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
  {id:'breathing-facade',name:'Breathing Facade',params:{reliefMode:1,scale:1,columns:7,motion:1,opening:.85,phaseSpread:.8,organic:.6,phrase:1,shadow:.7,backgroundOpacity:0}},
  {id:'copper-concertina',name:'Copper Concertina',
   palette:['#c46738','#781d27','#ffbf80','#d97849','#ffcf97','#241523'],
   params:{reliefMode:2,scale:1.52,columns:6,motion:1,opening:1,delaySpread:.94,pause:.7,
     lightAngle:2.6,lightHeight:.24,fillLight:.42,roughness:.38,clearcoat:.34,shadow:.85,
     backgroundOpacity:1,toonMix:0}},
  {id:'folding-copper',name:'Folding Copper',palette:warm,params:{reliefMode:1,scale:1,columns:5,axis:1,motion:1,opening:.95,phaseSpread:1,organic:.8,phrase:2,shadow:.85,depth:.8,lightAngle:-.9,backgroundOpacity:0}},
  {id:'quiet-monument',name:'Quiet Monument',palette:cool,params:{reliefMode:1,scale:1.2,columns:9,axis:2,motion:.6,opening:.8,phaseSpread:.45,organic:.3,phrase:1,shadow:.9,roughness:.6,gap:.12,backgroundOpacity:0}},
 ],
};
for(const info of INSTRUMENTS)info.looks.push(...(studies[info.kind]??[]));
// Relief and Resonance start from flat colour with outlines; shading stays one control away.
for(const info of INSTRUMENTS)if(info.kind==='relief'||info.kind==='resonance')for(const look of info.looks)look.params={...FLAT_FINISH,...look.params};
// Relief panels open outward from an origin, holding between moves; solid looks mix panel sizes.
const RELIEF_TIMING:Record<string,Record<string,number>>={
 'porcelain-shutters':{reliefMode:1,panelMix:.5,motion:1,delayShape:1,delaySpread:.6,pause:.4},
 'basalt-scales':{reliefMode:1,panelMix:.35,motion:1,delayShape:2,delaySpread:.5,pause:.4},
 'breathing-facade':{panelMix:.7,delayShape:1,delaySpread:.6,pause:.35},
 'folding-copper':{panelMix:.5,delayShape:0,delaySpread:.5,pause:.3},
 'quiet-monument':{panelMix:.9,delayShape:2,delaySpread:.4,pause:.5},
};
for(const look of INSTRUMENTS.find(i=>i.kind==='relief')!.looks)Object.assign(look.params,RELIEF_TIMING[look.id]??{});
// Loop ink travels one pattern period per loop in staggered pulses instead of breathing in place.
const INK_TRAVEL:Record<string,Record<string,number>>={
 'ivory-coral':{inkMode:1,motion:1,flowDirection:.3,delayShape:0,delaySpread:.2,pause:.15},
 'tidal-pigment':{delayShape:2,delaySpread:.2,pause:.15},
};
for(const look of INSTRUMENTS.find(i=>i.kind==='livingink')!.looks)look.params={...FLAT_FINISH,...look.params,...INK_TRAVEL[look.id]};
const RELIEF_PALETTES:Record<string,string[]>={'porcelain-shutters':CANDY,'basalt-scales':CYAN_YELLOW};
for(const look of INSTRUMENTS.find(i=>i.kind==='relief')!.looks)if(RELIEF_PALETTES[look.id])look.palette=RELIEF_PALETTES[look.id];
