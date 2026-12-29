/** Perform: Check Set. Reads the show and lists what is likely to go wrong, in plain English. It never changes anything. */
import { moireFrame } from '../core/moire';
import { isShapeShown, type ShowDocument } from '../map/show';
import { zoneShapes } from './resolve';
import { BEATS_PER_BAR, STUCK_AFTER_BARS, type Clip } from './types';

export interface CheckResult { level: 'error' | 'warning'; zone: number | null; message: string }
export interface CheckStats {
  /** How long each clip (by id) took to get ready, in milliseconds. */
  prepareMs?: Record<string, number>;
  /** Control signals the MIDImix layout uses (as links name them, e.g. midi.cc.1.19). Left out, the clash check is skipped. */
  midiInputs?: readonly string[];
  /** Videos (by id) whose file is gone. */
  missing?: ReadonlySet<string>;
  /** The tempo that sets how long a bar is; 128 BPM when left out. */
  bpm?: number;
}

const MAX_RENDERERS = 8;
const DEFAULT_BPM = 128;
/** Looks that cut or flicker fast inside themselves: the only ones the code can name. */
const FAST_KINDS = ['texturecuts', 'glitchtunnel'] as const;
const KIND_NAMES: Record<string, string> = { texturecuts: 'Texture Cuts', glitchtunnel: 'Feedback Glitch' };
/** Waves of light over most of the frame, counted per cycle. Chroma Blocks: a trip of Scroll carries up to six bands past, a trip of Slide up to eight blocks, a trip of Travel sixteen rows. Arabesque and Op Fold: the factors are measured, at the point where over a quarter of the frame flashes more than three times a second. */
const WAVES: Partial<Record<string, (p: Record<string, number>) => number>> = { dotlattice: p => Math.abs(p.dotPulse), louvre: p => Math.abs(p.totemCycle), chromablocks: p => Math.max(8 * Math.abs(p.barScroll) + (p.barFade > 0 && p.barSwell > 0 ? 3 : 0), 8 * Math.abs(p.barSlide), 16 * Math.abs(p.barTravel), p.barSteps, p.barPulse > 0 ? p.barHits : 0),
  solidlight: p => p.rayChase > 0 ? Math.abs(p.rayChases) : 0, cathedral: p => p.navePulse > 0 ? Math.abs(p.naveRuns) : 0, fracture: p => p.shardAmount > 0 ? p.shardBeats : 0,
  iris: p => Math.max(p.eyeBlinks, p.eyeRows > 1 ? 0 : Math.abs(p.eyeDive), p.eyePulse > 0 ? p.eyePulses : 0), eventhorizon: p => p.holePulse > 0 ? Math.abs(p.holePulses) : 0,
  infinity: p => p.infPulse > 0 ? Math.abs(p.infPulses) : 0, ferro: p => p.ferroPulse > 0 ? p.ferroPulses : 0, lightning: p => p.boltStrikes, swarm: p => p.swarmBurst > 0 ? p.swarmBursts : 0,
  corridor: p => p.hallPulse > 0 ? Math.abs(p.hallPulses) : 0, voxels: p => p.voxBurst > 0 ? p.voxBursts : 0,
  graphic: p => p.patLayout > 0 && p.motion > 0 ? 8 * Math.abs(p.patFly) : 0,
  arabesque: p => Math.max(p.laceGrows * (p.laceOverlap > 0 ? 2 : 1), 8 * Math.abs(p.laceTurn) * p.laceSize, 2 * Math.abs(p.laceTravel)), blacklight: p => Math.max(p.doodleWave > 0 ? Math.abs(p.doodleWaves) : 0, p.doodleView > 0 ? 4 * Math.abs(p.doodleTravel) : 0), rosettes: p => 2 * Math.abs(p.roseTravel), opfold: p => Math.abs(p.creaseRun) + 26 * p.creaseMoves * p.creaseTravel + Math.abs(p.creaseFly) * p.creaseStripes,
  // The ground changes on the bar; the dancers' rings step out on every beat.
  masks: p => p.faceBars, dancers: p => p.danceBars * (p.danceRings > 0 ? 4 : 1) };
const KIND_LABEL: Record<string, string> = { graphic: 'Graphic Patterns', dotlattice: 'Dot Lattice', louvre: 'Louvre Totem', chromablocks: 'Chroma Blocks', moire: 'Moiré', solidlight: 'Solid Light', cathedral: 'Cathedral', fracture: 'Fracture', iris: 'Iris', eventhorizon: 'Event Horizon', infinity: 'Infinity', ferro: 'Ferrofluid', lightning: 'Lightning', swarm: 'Swarm', corridor: 'Corridor', voxels: 'Voxels', arabesque: 'Arabesque', blacklight: 'Blacklight', rosettes: 'Rosettes', opfold: 'Op Fold', masks: 'Lino Masks', dancers: 'Dancers' };
/** WCAG 2.3.1: no more than three flashes in any second. */
const MAX_FLASHES = 3;
const REMINDER = 'The wall dims fast flashing, but this lowers risk and is not a certified test. Check every look by eye before a public show.';

export function checkSet(show: ShowDocument, stats: CheckStats = {}): CheckResult[] {
  const out: CheckResult[] = [];
  const set = show.performance;
  const owned = zoneShapes(set.zones, show.shapes);
  const clipById = new Map(set.clips.map(c => [c.id, c]));
  const zoneName = (i: number) => set.zones[i]?.name || `Zone ${i + 1}`;

  const clipsIn = (zone: number): Clip[] => {
    const seen = new Map<string, Clip>();
    for (const s of set.scenes) { const c = clipById.get(s.cells[zone] ?? ''); if (c) seen.set(c.id, c); }
    return [...seen.values()];
  };

  set.zones.forEach((zone, i) => {
    const clips = clipsIn(i);
    if (!zone.target) {
      out.push(clips.length
        ? { level: 'error', zone: i, message: `${zoneName(i)} has no place on the wall, so its clips will never show. Choose a group or shape for it.` }
        : { level: 'warning', zone: i, message: `${zoneName(i)} has no place on the wall yet, so it stays black.` });
      return;
    }
    if (owned[i].length === 0) out.push({ level: 'warning', zone: i, message: `${zoneName(i)} points at a place with no shapes left in it, so it stays black.` });
    if (clips.length === 0) out.push({ level: 'warning', zone: i, message: `${zoneName(i)} has no clips in any scene, so it stays black.` });
  });

  const claimed = new Set(owned.flat());
  for (const s of show.shapes) {
    if (s.blocker || !isShapeShown(show, s) || claimed.has(s.id)) continue;
    out.push({ level: 'warning', zone: null, message: `Shape "${s.name}" is not in any zone, so it stays black during the show.` });
  }

  for (const sc of set.scenes) {
    const n = new Set(sc.cells.map(id => clipById.get(id ?? '')?.sourceId).filter((id): id is string => !!id)).size;
    if (n > MAX_RENDERERS) out.push({ level: 'error', zone: null, message: `Scene "${sc.name}" needs ${n} looks at once, and the projector can only draw ${MAX_RENDERERS}. Remove some clips from it.` });
  }

  for (const c of set.clips) if (stats.missing?.has(c.sourceId)) {
    const zone = set.zones.findIndex((_, z) => clipsIn(z).includes(c));
    out.push({ level: 'error', zone: zone >= 0 ? zone : null, message: `${c.name} is missing its file. Right-click the clip and choose Find….` });
  }

  const barMs = BEATS_PER_BAR * 60000 / (stats.bpm && stats.bpm > 0 ? stats.bpm : DEFAULT_BPM);
  for (const [clipId, ms] of Object.entries(stats.prepareMs ?? {})) {
    const clip = clipById.get(clipId);
    // The same two bars after which the Perform grid shows a look as stuck (the red dot).
    if (!clip || !(ms > STUCK_AFTER_BARS * barMs)) continue;
    const zone = set.zones.findIndex((_, z) => clipsIn(z).some(c => c.id === clipId));
    out.push({ level: 'warning', zone: zone >= 0 ? zone : null, message: `${clip.name} takes too long to get ready (${(ms / 1000).toFixed(1)} s, more than two bars), so it may miss its launch. Pick a lighter look.` });
  }

  set.zones.forEach((zone, i) => {
    for (const clip of clipsIn(i)) {
      const layers = show.sources.find(s => s.id === clip.sourceId)?.project.layers ?? [];
      const source = show.sources.find(s => s.id === clip.sourceId);
      if (source) {
        const loopsPerSecond = source.tempoSync === null ? source.speed / source.project.duration : (stats.bpm && stats.bpm > 0 ? stats.bpm : DEFAULT_BPM) / 60 / source.tempoSync;
        for (const l of layers) {
          const waves = WAVES[l.kind], { width, height } = source.project;
          // Moiré's own model knows its fastest fringe, already per second and after its Safety.
          const fringes = l.kind === 'moire' ? moireFrame(l.params, 0, 1 / loopsPerSecond, width / height, 1 / l.transform.scale) : undefined;
          const flashes = fringes ? Math.max(fringes.fringeHz, fringes.colourHz) : waves ? waves(l.params) * Math.round(l.params.cycles ?? 1) * loopsPerSecond : 0;
          if ((l.params.motion ?? 0) > 0 && flashes > MAX_FLASHES) out.push({ level: 'warning', zone: i, message: `${clip.name} in ${zoneName(i)} flashes ${flashes.toFixed(1)} times a second: ${KIND_LABEL[l.kind]} sends light across the whole frame. Slow it to 3 or fewer.` });
        }
      }
      const kind = FAST_KINDS.find(k => layers.some(l => l.kind === k));
      if (!kind) continue;
      out.push(zone.protected
        ? { level: 'warning', zone: i, message: `${clip.name} in ${zoneName(i)} is ${KIND_NAMES[kind]}, whose fine detail is likely to shimmer on the mesh, and it also flickers fast. Try a slower look.` }
        : { level: 'warning', zone: i, message: `${clip.name} in ${zoneName(i)} is ${KIND_NAMES[kind]}, which flashes fast inside the look. Check it by eye before a public show.` });
    }
    if (!zone.protected) return;
    for (const id of owned[i]) {
      const s = show.shapes.find(x => x.id === id);
      if (s && !s.blocker && s.softEdge === 0) out.push({ level: 'warning', zone: i, message: `Shape "${s.name}" in ${zoneName(i)} has no soft edge, so its edge will look hard on the mesh. Give it a soft edge in Map.` });
    }
  });

  if (stats.midiInputs) {
    const used = new Set(stats.midiInputs);
    for (const l of show.links) if (used.has(l.input)) out.push({ level: 'warning', zone: null, message: `Link "${l.name || l.target}" listens to a control the MIDImix layout also uses, so moving that control does both.` });
    for (const t of show.triggers) if (used.has(t.input)) out.push({ level: 'warning', zone: null, message: `A trigger (${t.action.kind}) listens to a control the MIDImix layout also uses, so pressing it does both.` });
  } else out.push({ level: 'warning', zone: null, message: 'MIDI clashes are not checked until the MIDImix is set up.' });

  const untimed = set.clips.filter(c => stats.prepareMs?.[c.id] === undefined).length;
  if (untimed > 0) out.push({ level: 'warning', zone: null, message: `${untimed} ${untimed === 1 ? 'look has' : 'looks have'} not been timed yet. A rehearsal run will time them.` });

  out.push({ level: 'warning', zone: null, message: REMINDER });
  return out;
}
