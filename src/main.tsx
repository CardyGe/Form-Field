import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import LiveOutput from './ui/LiveOutput';
import MapOutput from './ui/MapOutput';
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
import './ui/styles.css';
import { installSliderGrab } from './ui/slider-grab';
import { applyTheme, makeTheme } from './ui/theme';

applyTheme(makeTheme({ base: '#121110', accent: '#ff6a2b', contrast: 0.5 }));
installSliderGrab();

createRoot(document.getElementById('root')!).render(location.hash === '#live-output' ? <LiveOutput /> : location.hash === '#map-output' ? <MapOutput /> : <React.StrictMode><App /></React.StrictMode>);
