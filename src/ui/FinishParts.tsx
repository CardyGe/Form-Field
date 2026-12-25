import { Fragment, useContext, useState, type ReactNode } from 'react';
import { RackCells } from './LayerControls';

/** An effect with more controls than one screen holds, split into tabs. `row` draws one control, or nothing while it does not apply. */
export function FinishParts({ name, parts, row, foot }: { name: string; parts: [string, string[]][]; row: (key: string) => ReactNode; foot?: Record<string, ReactNode> }) {
  const [part, setPart] = useState(parts[0][0]), cells = useContext(RackCells);
  // A device has room for all of them at once.
  if (cells) return <>{parts.map(([label, keys]) => <Fragment key={label}>{!cells.only && <h4 className="cell-head">{label}</h4>}{keys.map(row)}{!cells.only && foot?.[label]}</Fragment>)}</>;
  return <>
    <div className="finish-parts" role="group" aria-label={`${name} settings`}>{parts.map(([label]) => <button type="button" key={label} aria-pressed={part === label} onClick={() => setPart(label)}>{label}</button>)}</div>
    {parts.find(([label]) => label === part)![1].map(row)}
    {foot?.[part]}
  </>;
}
