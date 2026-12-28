import { useEffect, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from 'react';
import { master } from './master-store';

const STEP_KEYS: Record<string, number> = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 };

/**
 * The projector's own master, labelled Output so it is never taken for the MIDImix's Master in Perform: dims the whole projector, Map's wall, Camera's window and the mix, last of all. 100 is plain. Double-click goes back to 100;
 * arrows step 1, with Shift 10. A pointer leaves the slider unfocused, so arrows and Space go back to the stage, as with Tap.
 */
export function MasterFader() {
  const level = useSyncExternalStore(master.subscribe, master.get);
  useEffect(() => {
    const bridges = [window.studio?.map, window.studio?.live, window.studio?.mix].filter((bridge): bridge is NonNullable<typeof bridge> => !!bridge);
    return master.connect(bridges);
  }, []);
  const percent = Math.round(level * 100);
  const set = (value: number) => master.set(value / 100);
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const step = e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey ? STEP_KEYS[e.key] : undefined;
    if (step === undefined) return;
    // Shift-arrows would also nudge a shape on the stage: this one stays here.
    e.preventDefault(); e.stopPropagation();
    set(percent + step);
  };
  return <div className={`tb-master ${percent < 100 ? 'low' : ''}`} data-help="Dims the whole projector, after every guard. Double-click for 100 · arrows 1, Shift 10. Blackout is separate">
    <span>Output</span>
    <input type="range" style={{ '--fill': `${percent}%` } as CSSProperties} min={0} max={100} step={1} value={percent} aria-label="Projector master" aria-valuetext={`${percent} percent`}
      onChange={e => set(e.currentTarget.valueAsNumber)} onDoubleClick={() => set(100)} onKeyDown={key} onPointerUp={e => e.currentTarget.blur()} />
    <output>{percent}%</output>
  </div>;
}
