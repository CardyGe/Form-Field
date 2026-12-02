/** The Output guard: the area flash limiter on the Live output and the Map wall, for every look except Meridian (which has its own). Off at every launch; a deliberate press turns it on, and turning it off again asks first. */
export function FlashGuardButton({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const toggle = () => {
    if (on && !window.confirm('Turn off the Output guard?\n\nFlashing light can trigger seizures in people with photosensitive epilepsy. The guard is off again at every launch.')) return;
    onChange(!on);
  };
  return <button className={`text-button live-toggle flash-guard ${on ? 'on' : ''}`} aria-pressed={on}
    title={on ? 'Output guard on: holds back rapid flashing on the output for every look except Meridian, which has its own Meridian flash guard. A safety aid, not a certified flash test. Click to turn it off.' : 'Output guard off (the default at every launch). Turn it on to hold back rapid flashing on the output for every look except Meridian.'}
    onClick={toggle}>{on ? 'Output guard on' : 'Output guard off'}</button>;
}
