import { useLayoutEffect, useRef, useState } from 'react';
import type { Command } from '../../commands/registry';
import { keyGlyphs, searchCommands } from '../../commands/search';

/** ⌘K: the commands enabled where the operator was, matched as they type. Enter runs one, Esc closes. */
export function CommandSearch({ commands, onRun, onClose }: { commands: Command[]; onRun(command: Command): void; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null), field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(''), [active, setActive] = useState(0);
  const hits = searchCommands(commands, query);
  const at = Math.min(active, hits.length - 1);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal(); field.current?.focus();
    return () => element.close();
  }, []);
  const optionId = (command: Command) => `command-option-${command.id.replace(/\W/g, '-')}`;
  return <dialog ref={dialog} className="command-dialog" aria-label="Search commands"
    onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="command-panel">
      <input ref={field} className="command-field" role="combobox" aria-label="Search commands" aria-expanded="true" aria-controls="command-results"
        aria-activedescendant={hits[at] ? optionId(hits[at]) : undefined} placeholder="Search commands" spellCheck={false} autoComplete="off"
        value={query} onChange={e => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (hits.length) setActive((at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
          } else if (e.key === 'Enter') {
            e.preventDefault(); e.stopPropagation();
            if (hits[at]) onRun(hits[at]);
          }
        }} />
      <ul id="command-results" className="command-results" role="listbox" aria-label="Commands">
        {hits.map((command, i) => <li key={command.id} id={optionId(command)} role="option" aria-selected={i === at}
          onMouseMove={() => { if (i !== at) setActive(i); }} onClick={() => onRun(command)}>
          <span className="command-title">{command.title}</span><span className="command-group">{command.group}</span>
          <kbd>{keyGlyphs(command.keys?.slice(0, 1) ?? [])}</kbd>
        </li>)}
      </ul>
      {!hits.length && <p className="command-empty">No matching command</p>}
    </div>
  </dialog>;
}
