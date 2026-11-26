import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui/App';
import LiveOutput from './ui/LiveOutput';
import MapOutput from './ui/MapOutput';
import './ui/shell/shell.css';
import './ui/shell/library.css';
import './ui/styles.css';
import { applyTheme, makeTheme } from './ui/theme';

applyTheme(makeTheme({ base: '#111214', accent: '#c6ef6a', contrast: 0.5 }));

createRoot(document.getElementById('root')!).render(location.hash === '#live-output' ? <LiveOutput /> : location.hash === '#map-output' ? <MapOutput /> : <React.StrictMode><App /></React.StrictMode>);
