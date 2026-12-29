import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { Workspace } from '../../commands/registry';
import { mapStatus, onMapStatus } from '../useMap';
import { useCommandContext, useRegistry } from '../../commands/CommandProvider';
import { handContext } from '../../commands/search';
import { Clock } from './Clock';
import { ColourMenu } from './ColourMenu';
import { SoundMidi } from './SoundMidi';
import { ProjectorStatus } from './ProjectorStatus';

const TABS: { id: Workspace; label: string; key: string }[] = [
  { id: 'studio', label: 'Create', key: '1' }, { id: 'live', label: 'Camera', key: '2' },
  { id: 'map', label: 'Map', key: '3' }, { id: 'perform', label: 'Perform', key: '4' }, { id: 'mix', label: 'Mix', key: '5' },
];

/** The same command as ⌘K, run by hand, for anyone who does not know the key. */
function SearchButton() {
  const registry = useRegistry(), contextOf = useCommandContext();
  return <button type="button" className="tb-search" title="Search every command · ⌘K"
    onClick={e => registry.all().find(c => c.id === 'view.search')?.run(handContext(contextOf(e.currentTarget)), true)}>⌘K</button>;
}

/** Map and Perform work on one show: its file, and whether it is saved. */
function ShowDoc() {
  const status = useSyncExternalStore(onMapStatus, mapStatus);
  return <div className="tb-doc">
    <b title={status.file ?? undefined}>{status.file ?? 'Untitled show'}</b>
    <span className={status.saveFailed ? 'save-failed' : ''} title="The show is saved as you work. Use Save as to keep a copy in a file.">{status.saveFailed ? 'Not saved' : 'Autosaved'}</span>
  </div>;
}

/** The rows whose buttons a pointer click leaves unfocused: the top bar, each workspace's toolbar, the mixer and the status line. */
export const NO_POINTER_FOCUS = '.top-bar, .ws-toolbar, .status-line, .mx-stage';

/**
 * A pointer click on a button in those rows does what it does but leaves focus off the button, so the next Space or
 * Enter is a key again (Tap, Play), never a second press of Blackout or Open output. What had focus lets go of it, as
 * a click would make it (a field being typed in commits). Keyboard focus (Tab) is untouched.
 */
export function usePointerClicksKeepKeys(): void {
  useEffect(() => {
    const down = (e: MouseEvent) => {
      const button = e.button === 0 && e.target instanceof Element ? e.target.closest('button') : null;
      if (!button || button.disabled || !button.closest(NO_POINTER_FOCUS)) return;
      e.preventDefault();
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused !== document.body && focused !== button) focused.blur();
    };
    document.addEventListener('mousedown', down, true);
    return () => document.removeEventListener('mousedown', down, true);
  }, []);
}

/**
 * The one top bar, the same on every workspace: the workspaces, what is open, the clock, sound and MIDI, and the projector.
 * `studio` is Create's own document slot (its project name, file and save state). `onSwitch` is the path ⌘1–⌘5 take too.
 */
export function TopBar({ mode, exporting, studio, tools, linked, onSound, onSwitch }: { /** Create's file buttons, while they have no row of their own. */ tools?: ReactNode; linked: boolean; onSound: () => void; mode: Workspace; exporting: boolean; studio: ReactNode; onSwitch: (to: Workspace) => void }) {
  usePointerClicksKeepKeys();
  return <header className="top-bar">
    <div className="tb-group tb-lead">
      <ColourMenu />
      <nav className="tb-tabs" role="group" aria-label="Workspace">
        {TABS.map(tab => {
          const waits = exporting && tab.id !== 'studio';
          return <button key={tab.id} type="button" aria-pressed={mode === tab.id} disabled={waits}
            title={waits ? `${tab.label} is available when the export has finished` : `${tab.label} · ⌘${tab.key}`}
            onClick={() => onSwitch(tab.id)}>{tab.label}<kbd aria-hidden="true">{tab.key}</kbd></button>;
        })}
      </nav>
      {mode === 'studio' ? <><div className="tb-doc">{studio}</div>{tools && <div className="tb-files">{tools}</div>}</> : mode === 'live' || mode === 'mix' ? null : <ShowDoc />}
    </div>
    <span className="tb-gap" />
    <div className="tb-group tb-time"><Clock /><SoundMidi linked={linked} onOpen={onSound} /><SearchButton /></div>
    <div className="tb-group tb-out-group"><ProjectorStatus /></div>
  </header>;
}
