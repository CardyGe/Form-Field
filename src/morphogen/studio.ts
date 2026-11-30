/** Morphogen as a Studio instrument: the same parameter table and looks as the Live look, in the layer's terms. */
import type { ParameterDefinition } from '../shared/types';
import { MORPH_CONTROLS, type MorphKey, type MorphSection } from './params';
import { MORPH_PALETTES } from './palettes';

export const MORPH_DESCRIPTION = 'A living stripe pattern that grows by itself';

/** Choices are dropdowns in both panels. */
export const MORPH_CHOICES: Partial<Record<MorphKey, readonly string[]>> = {
  fieldType: ['Radial', 'Spiral', 'Swirl', 'Parallel', 'Two poles', 'Organic curl'],
  formType: ['None', 'Disc', 'Ring', 'Soft blob'],
  palette: MORPH_PALETTES.map(p => p.name),
  quality: ['Fast', 'Balanced', 'Fine'],
};

const SECTION: Record<MorphSection, ParameterDefinition['section']> = {
  Macros: 'Shape', Pattern: 'Shape', Forms: 'Shape', Flow: 'Motion', Motion: 'Motion', Relief: 'Material', Material: 'Material',
  Iridescence: 'Material', Colour: 'Material', Finish: 'Material', Camera: 'Camera', Reaction: 'Camera', System: 'Camera',
};
/** The macros, motion and colour stay in view; the fine controls sit under Advanced. */
const UP_FRONT: MorphSection[] = ['Macros', 'Motion', 'Colour'];

/** The layer's own seed stands in for Morphogen's, so a Studio seed of any size still validates and varies the pattern. */
export const MORPH_PARAMETERS: ParameterDefinition[] = MORPH_CONTROLS.filter(c => c.key !== 'seed').map(c => ({
  key: c.key, label: c.label, min: c.min, max: c.max, step: c.step, default: c.default, description: c.description,
  section: SECTION[c.section], group: c.section, ...(UP_FRONT.includes(c.section) ? {} : { advanced: true }),
}));

/** A look's swatch for the Library: its palette's five stops and a dark ground. */
export const morphSwatch = (palette = 0): string[] => [...MORPH_PALETTES[Math.max(0, Math.min(MORPH_PALETTES.length - 1, Math.round(palette)))].stops, '#050507'];
