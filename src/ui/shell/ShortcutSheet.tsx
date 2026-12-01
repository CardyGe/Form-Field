import { useLayoutEffect, useRef, useState } from 'react';
import type { Command } from '../../commands/registry';
import { GROUP_ORDER, keyGlyphs } from '../../commands/search';
import { Icon } from '../LayerControls';

/** ?: every key on the command list, by group, with a filter. Held keys are listed here too. */
export function ShortcutSheet({ commands, onClose }: { commands: Command[]; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null), field = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState('');
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal(); field.current?.focus();
    return () => element.close();
  }, []);
  const q = filter.trim().toLowerCase();
  const groups = GROUP_ORDER.map(group => {
    const seen = new Set<string>(), rows: { title: string; keys: string }[] = [];
    for (const command of commands) {
      if (command.group !== group || !command.keys?.length) continue;
      const keys = keyGlyphs(command.keys), row = `${command.title}|${keys}`;
      if (seen.has(row)) continue; // Undo from Studio, Map and Perform reads once
      seen.add(row);
      if (!q || `${command.title} ${group} ${keys} ${(command.aliases ?? []).join(' ')}`.toLowerCase().includes(q)) rows.push({ title: command.title, keys });
    }
    return { group, rows };
  }).filter(g => g.rows.length);
  return <dialog ref={dialog} className="command-dialog" aria-labelledby="shortcuts-heading"
    onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="command-panel shortcut-sheet">
      <div className="shortcut-head">
        <h2 id="shortcuts-heading">Shortcuts</h2>
        <input ref={field} className="command-field" aria-label="Filter shortcuts" placeholder="Filter" spellCheck={false} autoComplete="off"
          value={filter} onChange={e => setFilter(e.target.value)} />
        <button className="icon-button" aria-label="Close shortcuts" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="shortcut-groups">
        {groups.map(({ group, rows }) => <section key={group} aria-label={group}>
          <h3>{group}</h3>
          <dl>{rows.map(row => <div key={`${row.title}|${row.keys}`}><dt>{row.title}</dt><dd><kbd>{row.keys}</kbd></dd></div>)}</dl>
        </section>)}
        {!groups.length && <p className="command-empty">No matching shortcut</p>}
      </div>
    </section>
  </dialog>;
}
