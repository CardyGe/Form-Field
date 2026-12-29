import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import LiveOutput from './ui/LiveOutput';
import MapOutput from './ui/MapOutput';
import MixOutput from './ui/MixOutput';
import './ui/shell/shell.css';
import './ui/shell/library.css';
import './ui/shell/controls.css';
import './ui/shell/topbar.css';
import './ui/shell/create.css';
import './ui/shell/rack.css';
import './ui/shell/perform.css';
import './ui/shell/map.css';
import './ui/shell/effects.css';
import './ui/shell/camera.css';
import './ui/shell/mix.css';
import './ui/shell/bars.css';
import './ui/shell/rail.css';
import './ui/styles.css';
import { installSliderGrab } from './ui/slider-grab';
import { startScheme } from './ui/scheme';

// Its own hidden process asks for this page: see electron/warm.cjs.
if (location.hash === '#warm-looks') window.__warmLooks = () => import('./mix/warm').then(m => m.warmLooks());
else {
startScheme(location.hash === '#live-output' || location.hash === '#map-output' || location.hash === '#mix-output');
installSliderGrab();

createRoot(document.getElementById('root')!).render(location.hash === '#live-output' ? <LiveOutput /> : location.hash === '#map-output' ? <MapOutput /> : location.hash === '#mix-output' ? <MixOutput /> : <React.StrictMode><App /></React.StrictMode>);
}
