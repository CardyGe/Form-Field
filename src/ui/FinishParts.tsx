import { useState, type ReactNode } from 'react';

/** An effect with more controls than one screen holds, split into tabs. `row` draws one control, or nothing while it does not apply. */
export function FinishParts({ name, parts, row, foot }: { name: string; parts: [string, string[]][]; row: (key: string) => ReactNode; foot?: Record<string, ReactNode> }) {
  const [part, setPart] = useState(parts[0][0]);
  return <>
    <div className="finish-parts" role="group" aria-label={`${name} settings`}>{parts.map(([label]) => <button type="button" key={label} aria-pressed={part === label} onClick={() => setPart(label)}>{label}</button>)}</div>
    {parts.find(([label]) => label === part)![1].map(row)}
    {foot?.[part]}
  </>;
}
