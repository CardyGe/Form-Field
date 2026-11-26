import { useSyncExternalStore, type ReactNode } from 'react';
import type { Workspace } from '../../commands/registry';
import { mapStatus, onMapStatus } from '../useMap';
import { Clock } from './Clock';
import { SoundMidi } from './SoundMidi';
import { ProjectorStatus } from './ProjectorStatus';

const TABS: { id: Workspace; label: string; key: string }[] = [
  { id: 'studio', label: 'Create', key: '1' }, { id: 'live', label: 'Camera', key: '2' },
  { id: 'map', label: 'Map', key: '3' }, { id: 'perform', label: 'Perform', key: '4' },
];

/** Map and Perform work on one show: its file, and whether it is saved. */
function ShowDoc() {
  const status = useSyncExternalStore(onMapStatus, mapStatus);
  return <div className="tb-doc">
    <b title={status.file ?? undefined}>{status.file ?? 'Untitled show'}</b>
    <span className={status.saveFailed ? 'save-failed' : ''} title="The show is saved as you work. Use Save As to keep a copy in a file.">{status.saveFailed ? 'Not saved' : 'Autosaved'}</span>
  </div>;
}

/**
 * The one top bar, the same on every workspace: the workspaces, what is open, the clock, sound and MIDI, and the projector.
 * `studio` is Create's own document slot (its project name, file and save state). `onSwitch` is the path ⌘1–⌘4 take too.
 */
export function TopBar({ mode, exporting, studio, onSwitch }: { mode: Workspace; exporting: boolean; studio: ReactNode; onSwitch: (to: Workspace) => void }) {
  return <header className="top-bar">
    <div className="tb-brand"><span className="tb-mark" aria-hidden="true">f</span><span className="tb-brand-name">Form &amp; Field</span></div>
    <nav className="tb-tabs" role="group" aria-label="Workspace">
      {TABS.map(tab => {
        const waits = exporting && tab.id !== 'studio';
        return <button key={tab.id} type="button" aria-pressed={mode === tab.id} disabled={waits}
          title={waits ? `${tab.label} is available when the export has finished` : `${tab.label} · ⌘${tab.key}`}
          onClick={() => onSwitch(tab.id)}>{tab.label}<kbd aria-hidden="true">{tab.key}</kbd></button>;
      })}
    </nav>
    {mode === 'studio' ? <div className="tb-doc">{studio}</div> : mode === 'live' ? <div className="tb-doc"><b>Camera</b></div> : <ShowDoc />}
    <span className="tb-gap" />
    <Clock />
    <SoundMidi />
    <span className="tb-gap" />
    <ProjectorStatus />
  </header>;
}
