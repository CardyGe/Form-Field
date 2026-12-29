import { steadily } from '../core/steady';
import { SORT_KEYS } from '../core/finishing';
import { SORT_BY, SORT_SHAPES, sortControlVisible } from '../rendering/sort';
import { ChoiceParameter, Parameter } from './LayerControls';
import { SwitchParameter } from './rack/RailRow';
import type { WarpSectionProps } from './WarpSections';
import { signalAnimatable } from './SignalSections';

const CHOICES: Record<string, string[]> = { sortShape: SORT_SHAPES, sortBy: SORT_BY };
const SWITCHES = ['sortInvert', 'sortReverse'];

export function SortSection({ layer, definitions, edit, animate, onStart, onEnd, extra, readOnly }: WarpSectionProps) {
  const set = (key: string, n: number) => edit(l => ({ ...l, params: { ...l.params, [key]: n } }));
  const toggle = (key: string) => {
    const d = definitions.find(item => item.key === key);
    if (!d) return null;
    const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
    return <SwitchParameter key={key} k={key} label={d.label} on={value >= 1} disabled={disabled} onChange={on => set(key, on ? 1 : 0)}><div className="sort-switch"><span title={d.description}>{d.label}</span><button type="button" role="switch" aria-checked={value >= 1} aria-label={d.label} className="finish-switch" disabled={disabled} onClick={() => set(key, value >= 1 ? 0 : 1)}><span /></button></div></SwitchParameter>;
  };
  return <>
    {SORT_KEYS.filter(steadily(layer, sortControlVisible)).map(key => {
      const d = definitions.find(item => item.key === key);
      if (!d) return null;
      const value = layer.params[key] ?? d.default, disabled = readOnly?.(d) ?? false;
      if (CHOICES[key]) return <ChoiceParameter key={key} label={d.label} name={d.label} options={CHOICES[key]} value={value} disabled={disabled} onChange={n => set(key, n)} />;
      if (key === SWITCHES[1]) return null;
      if (key === SWITCHES[0]) return <div key={key} className="sort-switches">{SWITCHES.map(toggle)}</div>;
      return <Parameter key={key} definition={d} value={value} animated={!!layer.modulations[key]} readOnly={disabled} onChange={n => set(key, n)} onAnimate={animate && signalAnimatable(d) ? () => animate(key) : undefined} extra={extra?.(d)} onStart={onStart} onEnd={onEnd} />;
    })}
  </>;
}
