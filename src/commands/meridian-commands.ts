import type { Command, Context } from './registry';
import { KeyHolds, performanceShortcut, type PerformanceAction } from '../meridian/panel';

/** What Meridian's move keys ask the Meridian performance (useMeridianPerformance) to do. */
export interface MeridianKeyApi {
  press(action: PerformanceAction): void;
  release(action: PerformanceAction): void;
}

// The moves play in Studio while a Meridian layer is selected (`meridianSelected` is published from useMeridianPerformance).
const selected = (c: Context) => c.workspace === 'studio' && !!c.meridianSelected;
const MOVES: [string, string][] = [['N', 'Next'], ['H', 'Hold'], ['D', 'Drop'], ['C', 'Collapse'], ['M', 'Mutate'], ['R', 'Reseed']];

/**
 * The move keys, held while the key is down. Letters work with Shift too, as they always have; digits 1–8 recall seed
 * slots bare only (Shift+1 is '!', which never recalled), from the top row or the number pad.
 * `inText` because a slider keeps the keyboard live: performanceShortcut still keeps them out of text boxes and dropdowns.
 */
export function meridianCommands(api: MeridianKeyApi): Command[] {
  // Which physical keys hold which move, so two keys on one move release it only once both are up.
  const holds = new KeyHolds();
  const move = (id: string, title: string, keys: string[], char: string): Command => ({
    id, title, group: 'Meridian', keys, when: selected, inText: true, hold: true, hidden: true,
    run: (_c, down, e) => {
      if (down) {
        const action = performanceShortcut({ key: char, metaKey: false, ctrlKey: false, altKey: false, target: (e?.target ?? null) as HTMLInputElement | null });
        if (!action) return false;
        holds.down(e?.code ?? id, action);
        api.press(action);
        return true;
      }
      // Cmd or a lost focus (no key event): every held move lets go.
      if (!e) { for (const action of holds.clear()) api.release(action); return; }
      const action = holds.up(e.code);
      if (action) api.release(action);
    },
  });
  return [
    ...MOVES.map(([letter, title]) => move(`meridian.${title.toLowerCase()}`, title, [letter, `Shift+${letter}`], letter.toLowerCase())),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => move(`meridian.recall.${n}`, `Recall ${n}`, [`Digit${n}`, `${n}`], `${n}`)),
  ];
}
