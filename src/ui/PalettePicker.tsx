import { useId, useRef, type ReactNode } from 'react';

interface Choice { name: string; colors: readonly string[] }
/** The layer's colours as one strip. A press opens every palette there is, with the colours themselves to edit at the end. */
export function PalettePicker({ now, shown, idle, disabled, groups, onPick, editor }: { now: readonly string[]; /** The ones the picture uses. */ shown: readonly string[]; /** The picture has its own colours for now. */ idle: boolean; disabled: boolean; groups: readonly { label: string; palettes: readonly Choice[] }[]; onPick(colors: readonly string[]): void; editor: ReactNode }) {
  const list = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), id = useId();
  const same = (p: Choice) => p.colors.every((c, i) => c.toLowerCase() === now[i]?.toLowerCase());
  const place = () => {
    const at = button.current!.getBoundingClientRect(), box = list.current!;
    box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - box.offsetWidth - 8))}px`; box.style.bottom = `${window.innerHeight - at.top + 6}px`;
    box.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const step = (e: React.KeyboardEvent) => {
    const way = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!way) return;
    const all = [...list.current!.querySelectorAll<HTMLElement>('button')], next = all[(all.indexOf(document.activeElement as HTMLElement) + way + all.length) % all.length];
    e.preventDefault(); e.stopPropagation(); next.focus();
  };
  return <><button ref={button} type="button" className={`rl-palette${idle ? ' asleep' : ''}`} aria-label="Palette" title="Palette" disabled={disabled} popoverTarget={id}>{shown.map((c, i) => <i key={i} style={{ background: c }} />)}</button>
    <div ref={list} id={id} popover="auto" className="rl-palettes" role="group" aria-label="Palettes" onToggle={e => { if (e.newState === 'open') place(); }} onKeyDown={step}>
      <div className="rl-palette-list">{groups.map(g => <div key={g.label}>{g.label && <h4>{g.label}</h4>}{g.palettes.map(p => <button key={p.name} type="button" role="menuitemradio" aria-checked={same(p)} onClick={() => onPick(p.colors)}><span>{p.colors.map((c, i) => <i key={i} style={{ background: c }} />)}</span>{p.name}</button>)}</div>)}</div>
      <h4>Edit colours</h4>{editor}</div></>;
}
