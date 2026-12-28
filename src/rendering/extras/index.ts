import type { ExtraId } from '../extras';
import { ArcPass } from './arc';
import type { ExtraPass } from './base';
import { BlocksPass } from './blocks';
import { BokehPass } from './bokeh';
import { ChromePass } from './chrome';
import { CutupPass } from './cutup';
import { DomePass } from './dome';
import { MazePass } from './maze';
import { PunchPass } from './punch';
import { RainPass } from './rain';
import { ShatterPass } from './shatter';
import { TrackPass } from './track';
import { AuraPass } from './aura';
import { LaserPass } from './laser';
import { SparkPass } from './spark';
import { VapourPass } from './vapour';
import { ScanPass } from './scan';
import { BlobPass } from './blob';
import { GratePass } from './grate';
import { SinkPass } from './sink';
import { WaterPass } from './water';
import { DefocusPass } from './defocus';
import { RefoldPass } from './refold';
import { HyperPass } from './hyper';
import { SmearPass } from './smear';
import { VaultPass } from './vault';
import { ExtrudePass } from './extrude';
import { WrapPass } from './wrap';
import { TerrainPass } from './terrain';
import { ChamberPass } from './chamber';
import { FlightPass } from './flight';
import { LakePass } from './lake';
import { SilkPass } from './silk';
import { FurPass } from './fur';
import { BrushPass } from './brush';
import { WeavePass } from './weave';
import { BurnPass } from './burn';
import { JoltPass } from './jolt';
import { AerialPass } from './aerial';
import { CircuitPass } from './circuit';
import { MeterPass } from './meter';
import { WobbPass } from './wobb';

export type { ExtraPass } from './base';
export const EXTRA_PASSES: Record<ExtraId, () => ExtraPass> = {
  maze: () => new MazePass(), chrome: () => new ChromePass(), blocks: () => new BlocksPass(), arc: () => new ArcPass(), bokeh: () => new BokehPass(),
  cutup: () => new CutupPass(), shatter: () => new ShatterPass(), rain: () => new RainPass(), dome: () => new DomePass(), track: () => new TrackPass(), punch: () => new PunchPass(),
  aura: () => new AuraPass(), laser: () => new LaserPass(), spark: () => new SparkPass(), vapour: () => new VapourPass(), scan: () => new ScanPass(), blob: () => new BlobPass(), 
  grate: () => new GratePass(), sink: () => new SinkPass(), water: () => new WaterPass(), defocus: () => new DefocusPass(), refold: () => new RefoldPass(), hyper: () => new HyperPass(), 
  smear: () => new SmearPass(), vault: () => new VaultPass(), extrude: () => new ExtrudePass(), wrap: () => new WrapPass(), terrain: () => new TerrainPass(), chamber: () => new ChamberPass(), 
  flight: () => new FlightPass(), lake: () => new LakePass(), silk: () => new SilkPass(), fur: () => new FurPass(), brush: () => new BrushPass(), weave: () => new WeavePass(), 
  burn: () => new BurnPass(), jolt: () => new JoltPass(), aerial: () => new AerialPass(), circuit: () => new CircuitPass(), meter: () => new MeterPass(), wobb: () => new WobbPass(),
};
