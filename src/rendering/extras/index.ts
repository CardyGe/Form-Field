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

export type { ExtraPass } from './base';
export const EXTRA_PASSES: Record<ExtraId, () => ExtraPass> = {
  maze: () => new MazePass(), chrome: () => new ChromePass(), blocks: () => new BlocksPass(), arc: () => new ArcPass(), bokeh: () => new BokehPass(),
  cutup: () => new CutupPass(), shatter: () => new ShatterPass(), rain: () => new RainPass(), dome: () => new DomePass(), track: () => new TrackPass(), punch: () => new PunchPass(),
};
