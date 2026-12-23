/** The Output guard: the one switch for every flash limiter on an output. Off, the picture leaves exactly as drawn. On Camera it runs the area flash limiter for every look, and Meridian's own for Meridian. On the Map wall: the area flash limiter over the whole wall, which stands aside while a guarded Meridian look's limiter runs. Each has the basic whole-picture limiter behind it. Off at every launch; a deliberate press turns it on, and turning it off again asks first. */
export function FlashGuardButton({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const toggle = () => {
    if (on && !window.confirm('Turn off the Output guard?\n\nFlashing light can trigger seizures in people with photosensitive epilepsy. The guard is off again at every launch.')) return;
    onChange(!on);
  };
  return <button className={`text-button live-toggle flash-guard ${on ? 'on' : ''}`} aria-pressed={on}
    title={on ? 'Output guard on: holds back rapid flashing on the output, for every look. A safety aid, not a certified flash test. Click to turn it off.' : 'Output guard off (the default at every launch): nothing dims or limits the output. Turn it on to hold back rapid flashing on the output, for every look.'}
    onClick={toggle}>{on ? 'Output guard on' : 'Output guard off'}</button>;
}
