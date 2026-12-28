import { useSyncExternalStore } from 'react';
import { chooseScheme, onScheme, scheme, SCHEMES, themeOf } from '../scheme';

const MENU = 'colour-menu';
export const toggleColours = () => { document.getElementById(MENU)?.togglePopover(); };
const SWATCHES = SCHEMES.map((s, i) => { const t = themeOf(s); return { ...s, first: i > 0 && s.ground !== SCHEMES[i - 1].ground, dots: [t['--ff-bg'], t['--ff-raised'], t['--ff-accent']] }; });

/** The app's mark, which wears the scheme's accent, opens the schemes. A click applies one and leaves the menu open, to try the next. */
export function ColourMenu() {
  const chosen = useSyncExternalStore(onScheme, scheme).id;
  return <>
    <button type="button" className="tb-brand" aria-label="App colours" title="Colours of the app" popoverTarget={MENU}><span className="tb-mark" aria-hidden="true">f</span><span className="tb-brand-name" aria-hidden="true">Form &amp; Field</span></button>
    <div id={MENU} className="tb-schemes" popover="auto" role="group" aria-label="App colours">
      {SWATCHES.map(s => <button key={s.id} type="button" className={s.first ? 'first' : undefined} aria-pressed={s.id === chosen} onClick={() => chooseScheme(s.id)}>
        <span className="tb-swatch" aria-hidden="true">{s.dots.map((c, i) => <i key={i} style={{ background: c }} />)}</span>{s.name}
      </button>)}
    </div>
  </>;
}
