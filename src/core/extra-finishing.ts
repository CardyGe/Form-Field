/**
 * The settings of the effects in src/rendering/extras: Chrome, Labyrinth, Blocks, Electric, Bokeh, Cut-up, Shatter, Rain on
 * glass, Prism dome, Tracker and Punch. Each is off at its default amount, 0. Sizes are in pixels of a 1080-line frame.
 */
import type { ParameterDefinition } from '../shared/types';

const p = (section: ParameterDefinition['section']) => (key: string, label: string, min: number, max: number, step: number, value: number, description: string): ParameterDefinition =>
  ({ key, label, min, max, step, default: value, section, description });
const shape = p('Shape'), look = p('Material'), motion = p('Motion');

export const CHROME_PARAMETERS = [
  look('chromeAmount', 'Chrome', 0, 1, .01, 0, 'Turns the picture into polished metal. 0 is off.'),
  look('chromeFinish', 'Finish', 0, 4, 1, 0, 'What the metal is made of.'),
  shape('chromeRelief', 'Relief', 0, 1, .01, .5, 'How deeply the light parts of the picture are pressed into the metal.'),
  shape('chromeSoft', 'Softness', 0, 1, .01, .5, 'Low keeps every edge, high melts the picture into pools.'),
  shape('chromeMelt', 'Ripple', 0, 1, .01, .3, 'Liquid waves of its own, over the whole sheet.'),
  shape('chromeScale', 'Ripple size', .5, 8, .1, 2, 'Low is broad swells, high is small waves.'),
  look('chromeTint', 'Picture colour', 0, 1, .01, .5, 'From bare metal to metal in the colours of the picture.'),
  look('chromeCover', 'Cover', 0, 1, .01, .35, 'At 0 only the lit parts are metal, at 1 the whole frame is.'),
  motion('chromeTurns', 'Light turns', -8, 8, 1, 1, 'Whole turns of the room reflected in the metal, per loop.'),
  motion('chromeCycles', 'Ripples per loop', -8, 8, 1, 1, 'Whole cycles of the ripples per loop.'),
];
export const MAZE_PARAMETERS = [
  look('mazeAmount', 'Labyrinth', 0, 1, .01, 0, 'Grows a living maze out of the picture. 0 is off.'),
  shape('mazeSize', 'Size', 14, 90, 1, 30, 'From one path to the next, in pixels at 1080 lines.'),
  shape('mazeRounds', 'Growth', 2, 16, 1, 9, 'How far the maze has grown away from the picture.'),
  shape('mazeWeight', 'Weight', 0, 1, .01, .6, 'Paths swell in the light and thin out in the dark.'),
  look('mazeRelief', 'Relief', 0, 1, .01, .6, 'Rounds the paths, lit from one side.'),
  look('mazeColour', 'Colour', 0, 3, 1, 0, 'The picture, white, the layer palette or the picture with its colours swapped between the paths.'),
  look('mazePicture', 'Picture', 0, 1, .01, 0, 'How much of the picture shows between the paths.'),
];
export const BLOCKS_PARAMETERS = [
  shape('blocksAmount', 'Blocks', 0, 1, .01, 0, 'Raises the picture into a field of solid blocks. 0 is off.'),
  shape('blocksForm', 'Form', 0, 2, 1, 0, 'Square towers, round pins or floating balls.'),
  shape('blocksCount', 'Rows', 8, 90, 1, 36, 'Rows of blocks down the frame.'),
  shape('blocksHeight', 'Height', 0, 1, .01, .6, 'How far the light parts rise.'),
  shape('blocksGap', 'Gap', 0, .8, .01, .12, 'The space between blocks.'),
  shape('blocksVary', 'Uneven', 0, 1, .01, .15, 'Gives every block a height of its own.'),
  shape('blocksTilt', 'Tilt', 0, 70, .5, 42, 'How far the view leans back, in degrees.'),
  shape('blocksTurn', 'Turn', -180, 180, .5, 25, 'The way the field faces, in degrees.'),
  look('blocksFace', 'Picture on top', 0, 1, .01, 0, 'From one plain colour for each block to the picture itself.'),
  look('blocksBody', 'Body', 0, 1, .01, .2, 'Shows dark blocks as grey stone.'),
  look('blocksFog', 'Fog', 0, 1, .01, .35, 'The far end sinks into the dark.'),
  motion('blocksSway', 'Sway', 0, 90, .5, 14, 'The view swings round the field, in degrees.'),
  motion('blocksTurns', 'Sways per loop', -8, 8, 1, 1, 'Whole sways per loop.'),
  motion('blocksSpins', 'Spins per loop', -8, 8, 1, 0, 'Whole turns of the field per loop.'),
  motion('blocksWave', 'Wave', 0, 1, .01, .15, 'Rings of height running out from the middle.'),
  motion('blocksWaves', 'Waves per loop', -16, 16, 1, 2, 'Whole waves per loop. Below 0 they run inwards.'),
];
export const ARC_PARAMETERS = [
  look('arcAmount', 'Electric', 0, 1, .01, 0, 'Lightning that crawls over the picture. 0 is off.'),
  shape('arcCount', 'Bolts', 1, 6, 1, 4, 'How many burn at once.'),
  shape('arcSize', 'Size', .5, 6, .1, 1.8, 'Low is a few long bolts, high is a net of small ones.'),
  shape('arcJag', 'Jagged', 0, 1, .01, .55, 'From smooth threads to sharp forks.'),
  shape('arcFollow', 'Follow picture', 0, 1, .01, .5, 'Bends the bolts round the shapes in the picture.'),
  shape('arcWidth', 'Width', .5, 8, .1, 2.5, 'In pixels at 1080 lines.'),
  look('arcGlow', 'Glow', 0, 1.5, .01, .6, 'Light spills from the bolts.'),
  look('arcColour', 'Colour', 0, 3, 1, 1, 'The picture, ice blue, violet or the layer palette.'),
  look('arcPicture', 'Picture', 0, 1, .01, .4, 'How much of the picture stays behind the bolts.'),
  motion('arcStrikes', 'Strikes per loop', 0, 64, 1, 16, 'New bolts per loop. 0 keeps the same ones crawling.'),
  motion('arcCrawl', 'Crawl', 0, 1, .01, .4, 'How far the bolts writhe.'),
];
export const BOKEH_PARAMETERS = [
  shape('bokehAmount', 'Bokeh', 0, 1, .01, 0, 'Every bright place opens into a light, as through a lens out of focus. 0 is sharp.'),
  shape('bokehShape', 'Lens shape', 0, 4, 1, 1, 'The shape every light opens into.'),
  shape('bokehSize', 'Size', .1, 1, .01, .7, 'How wide the lights open.'),
  shape('bokehMany', 'Lights', 3, 30, .5, 9, 'How many hang in the frame.'),
  look('bokehFrom', 'Threshold', 0, .95, .01, .3, 'Only parts brighter than this open up.'),
  look('bokehLight', 'Brightness', 0, 1.5, .01, .9, 'How brightly the lights burn.'),
  shape('bokehRing', 'Rim', 0, 1, .01, .5, 'From flat discs to soap-bubble rings.'),
  shape('bokehTurn', 'Lens turn', -180, 180, .5, 0, 'Turns the lens shape, in degrees.'),
  look('bokehBlur', 'Blur picture', 0, 1, .01, .5, 'How far the picture behind falls out of focus.'),
  motion('bokehDrift', 'Drift', 0, 1, .01, .5, 'The lights float round their places.'),
  motion('bokehTwinkle', 'Twinkle', 0, 1, .01, .3, 'They dim and brighten, each in its own time.'),
  motion('bokehTurns', 'Drifts per loop', -8, 8, 1, 1, 'Whole rounds of drift and twinkle per loop.'),
];
export const CUTUP_PARAMETERS = [
  shape('cutupAmount', 'Cut-up', 0, 1, .01, 0, 'Cuts the frame into panels, each with its own view. 0 is off.'),
  shape('cutupInside', 'Panels show', 0, 4, 1, 4, 'Close-ups, the whole picture in small, mirrored parts, flat colour or a mix.'),
  shape('cutupLevels', 'Cuts', 1, 6, 1, 4, 'How small the smallest panels get.'),
  shape('cutupBusy', 'Busy', 0, 1, .01, .6, 'How often a panel is cut again.'),
  shape('cutupFollow', 'Follow picture', 0, 1, .01, .4, 'Cuts finer where the picture is full of detail.'),
  shape('cutupZoom', 'Zoom', 0, 1, .01, .5, 'How close the close-ups get.'),
  look('cutupLine', 'Lines', 0, 12, .5, 2, 'The gap between panels, in pixels at 1080 lines.'),
  look('cutupLight', 'Line light', 0, 1, .01, 0, 'From see-through gaps to bright lines.'),
  look('cutupInvert', 'Colour flips', 0, 1, .01, .2, 'How many panels are shown in their opposite colours.'),
  motion('cutupCuts', 'New cuts per loop', 0, 64, 1, 8, 'The panels change at different moments. 0 keeps one layout.'),
];
export const SHATTER_PARAMETERS = [
  shape('shatterAmount', 'Shatter', 0, 1, .01, 0, 'Breaks the picture like glass. 0 is whole.'),
  shape('shatterForm', 'Break', 0, 2, 1, 1, 'Even shards, a hit with splinters round it, or long slivers.'),
  shape('shatterCount', 'Shards', 2, 24, .5, 6, 'How many across the frame.'),
  shape('shatterSpread', 'Spread', 0, 1, .01, .5, 'How far the shards fly.'),
  shape('shatterTumble', 'Tumble', 0, 1, .01, .4, 'How far each one turns.'),
  look('shatterSplit', 'Colour split', 0, 1, .01, .4, 'Glass bends each colour differently.'),
  look('shatterEdge', 'Bright edges', 0, 1, .01, .5, 'Light caught in the broken edges.'),
  look('shatterGlint', 'Glint', 0, 1, .01, .5, 'Shards flash as they turn to the light.'),
  shape('shatterGap', 'Gaps', 0, 1, .01, .3, 'The space between shards.'),
  shape('shatterX', 'Hit X', -.5, .5, .005, 0, 'Where it was hit, across the frame.'),
  shape('shatterY', 'Hit Y', -.5, .5, .005, 0, 'Where it was hit, up the frame.'),
  motion('shatterHits', 'Hits per loop', 0, 64, 1, 4, 'Bursts per loop, each pulling back together. 0 stays broken.'),
  motion('shatterReturn', 'Pull together', 0, 1, .01, .7, 'How whole it gets between hits.'),
  motion('shatterDrift', 'Drift', 0, 1, .01, .3, 'The shards float.'),
];
export const RAIN_PARAMETERS = [
  look('rainAmount', 'Rain on glass', 0, 1, .01, 0, 'A wet window in front of the picture. 0 is dry.'),
  shape('rainDrops', 'Drops', 0, 1, .01, .6, 'How many sit on the glass.'),
  shape('rainRun', 'Running', 0, 1, .01, .6, 'How many run down it.'),
  shape('rainSize', 'Size', .3, 3, .05, 1, 'How big the drops are.'),
  look('rainFog', 'Mist', 0, 1, .01, .45, 'Fogs the glass. Running drops wipe it clear.'),
  look('rainShine', 'Shine', 0, 1, .01, .5, 'Highlights on the drops.'),
  motion('rainFalls', 'Falls per loop', 0, 8, 1, 1, 'How often each running drop crosses the frame, at least, per loop.'),
];
export const DOME_PARAMETERS = [
  shape('domeAmount', 'Prism dome', 0, 1, .01, 0, 'Shells of glass burst out over the picture and split its light. 0 is off.'),
  shape('domeGlass', 'Glass', 0, 3, 1, 0, 'Molten folds, cut facets, the rings of a lighthouse lens, or each in turn.'),
  shape('domeSize', 'Size', .1, 1, .01, 1, 'How far a dome grows. At 1 it reaches the corners and beyond.'),
  shape('domeWidth', 'Thickness', .1, 1.2, .01, .5, 'From a thin ring of glass to a solid dome.'),
  shape('domeBend', 'Pull', 0, 1, .01, .5, 'How far the glass drags the picture outward.'),
  shape('domeRipple', 'Ripple', 0, 1, .01, .5, 'How uneven the glass is.'),
  shape('domeScale', 'Detail', 1, 14, .1, 5, 'Low is broad folds, high is many small ones.'),
  shape('domeX', 'Centre X', -.5, .5, .005, 0, 'Where the domes start, across the frame.'),
  shape('domeY', 'Centre Y', -.5, .5, .005, 0, 'Where the domes start, up the frame.'),
  look('domeSplit', 'Prism', 0, 1, .01, .6, 'How far the colours are pulled apart.'),
  look('domeFilm', 'Oil film', 0, 1, .01, .25, 'Tints the glass with colours that slide as it bends.'),
  look('domeShimmer', 'Shimmer', 0, 1, .01, .5, 'Glints and sparks in the glass.'),
  look('domeRim', 'Rim', 0, 1, .01, .35, 'Light caught in the outer edge.'),
  motion('domeHits', 'Domes per loop', 0, 64, 1, 5, 'New domes per loop. At 0 one stands still, so a sound link on Size can push it.'),
  motion('domeLife', 'Overlap', .5, 4, .05, 1.4, 'How many are on their way at once.'),
  motion('domeBurst', 'Burst', 0, 1, .01, .2, 'From a steady pace to a fast start that slows.'),
  motion('domeWander', 'Wander', 0, 1, .01, 0, 'Every dome starts somewhere else.'),
  motion('domeHold', 'Hold', 0, .9, .01, 0, 'Domes stop on the way, hang there and tighten, then burst. Higher hangs longer.'),
  motion('domeStop', 'Hold at', .1, 1, .01, .45, 'How big a dome is when it stops, as a part of its full size.'),
  motion('domeBuild', 'Build up', 0, 1, .01, 0, 'Domes start small and faint and grow one by one, up to a drop at full size.'),
  motion('domeRush', 'Speed up', 0, 1, .01, 0, 'Domes follow each other faster and faster towards the drop.'),
  motion('domeBuilds', 'Drops per loop', 1, 16, 1, 1, 'How many times per loop it builds and drops. Needs more domes than drops.'),
];
export const TRACK_PARAMETERS = [
  look('trackAmount', 'Tracker', 0, 1, .01, 0, 'Marks the brightest places like a tracking camera. 0 is off.'),
  shape('trackMark', 'Marks', 0, 3, 1, 1, 'Boxes, corners, crosses or rings.'),
  shape('trackCount', 'Points', 2, 12, 1, 4, 'Rows of places it looks for a point in.'),
  shape('trackFrom', 'Threshold', 0, 1, .01, .35, 'Only places brighter than this are marked.'),
  shape('trackSize', 'Size', .1, 1, .01, .45, 'How big the marks are.'),
  shape('trackWidth', 'Line width', .5, 6, .1, 1.5, 'In pixels at 1080 lines.'),
  look('trackLinks', 'Links', 0, 1, .01, .5, 'Lines between neighbouring points.'),
  look('trackText', 'Numbers', 0, 1, .01, .8, 'Where each point is, written beside it.'),
  look('trackInside', 'Inside', 0, 4, 1, 1, 'What the marks do to the picture in them: nothing, opposite colours, a close-up, big pixels or a sharp cut-out.'),
  look('trackColour', 'Colour', 0, 2, 1, 0, 'White, the picture or the layer palette.'),
  look('trackPicture', 'Picture', 0, 1, .01, 1, 'How much of the picture stays behind.'),
];
export const PUNCH_PARAMETERS = [
  motion('punchAmount', 'Punch', 0, 1, .01, 0, 'Kicks the camera on every hit. To follow the kick drum, link this to sound and set Hits per loop to 0. 0 is still.'),
  motion('punchHits', 'Hits per loop', 0, 64, 1, 8, 'At 0 only Punch itself moves it, so a sound link kicks on the beat.'),
  motion('punchZoom', 'Zoom', -1, 1, .01, .5, 'Jumps in, or out below 0.'),
  motion('punchShake', 'Shake', 0, 1, .01, .3, 'Throws the picture about.'),
  motion('punchRoll', 'Roll', 0, 1, .01, .25, 'Tips it, one way then the other.'),
  motion('punchHold', 'Length', 0, 1, .01, .4, 'How long each hit rings.'),
  look('punchBlur', 'Motion blur', 0, 1, .01, .5, 'Smears the picture along the move.'),
  look('punchSplit', 'Colour split', 0, 1, .01, .3, 'Colours arrive one after the other.'),
];

export const EXTRA_PARAMETERS: ParameterDefinition[] = [...MAZE_PARAMETERS, ...CHROME_PARAMETERS, ...BLOCKS_PARAMETERS, ...ARC_PARAMETERS, ...BOKEH_PARAMETERS,
  ...CUTUP_PARAMETERS, ...SHATTER_PARAMETERS, ...RAIN_PARAMETERS, ...DOME_PARAMETERS, ...TRACK_PARAMETERS, ...PUNCH_PARAMETERS];
export const EXTRA_KEYS = EXTRA_PARAMETERS.map(d => d.key);
