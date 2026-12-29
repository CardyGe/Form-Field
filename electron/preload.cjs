'use strict';

const { contextBridge, ipcRenderer } = require('electron');
const invoke = (method, ...args) => ipcRenderer.invoke(`studio:${method}`, ...args);
const closeHandlers = new Set();
const subscribe = (channel, callback) => {
  if (typeof callback !== 'function') throw new TypeError('Expected a callback.');
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
// An output opening or closing; after the studio page reloads, with the Blackout and Output guard the output has.
const subscribeOutput = (channel, callback) => {
  if (typeof callback !== 'function') throw new TypeError('Expected a callback.');
  const listener = (_event, open, held) => callback(open, held);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
const subscribePreview = (channel, callback) => {
  if (typeof callback !== 'function') throw new TypeError('Expected a callback.');
  const listener = (_event, jpeg, fps) => callback(jpeg, fps);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

ipcRenderer.on('studio:before-close', async (_event, token) => {
  if (typeof token !== 'string') return;
  try {
    if (!closeHandlers.size) throw new Error('The editor is not ready to save its latest changes.');
    for (const handler of [...closeHandlers]) await handler();
    ipcRenderer.send('studio:close-ready', token, { ok: true });
  } catch (error) {
    ipcRenderer.send('studio:close-ready', token, { ok: false, error: String(error?.message || error).slice(0, 2000) });
  }
});

contextBridge.exposeInMainWorld('studio', Object.freeze({
  getStatus: () => invoke('getStatus'),
  loadDraftRecovery: () => invoke('loadDraftRecovery'),
  saveDraftRecovery: value => invoke('saveDraftRecovery', value),
  loadAutosave: () => invoke('loadAutosave'),
  saveAutosave: project => invoke('saveAutosave', project),
  saveProject: (project, saveAs, filePath) => invoke('saveProject', project, saveAs === true, typeof filePath === 'string' ? filePath : ''),
  forgetProjectPath: () => invoke('forgetProjectPath'),
  openProject: () => invoke('openProject'),
  adoptProjectPath: id => invoke('adoptProjectPath', id),
  chooseExportDirectory: () => invoke('chooseExportDirectory'),
  saveStill: (bytes, suggestedName) => invoke('saveStill', bytes, suggestedName),
  beginExport: request => invoke('beginExport', request),
  writeFrame: (jobId, frameIndex, bytes) => invoke('writeFrame', jobId, frameIndex, bytes),
  finishExport: jobId => invoke('finishExport', jobId),
  cancelExport: jobId => invoke('cancelExport', jobId),
  listJobs: () => invoke('listJobs'),
  resumeExport: jobId => invoke('resumeExport', jobId),
  revealPath: filename => invoke('revealPath', filename),
  onBeforeClose: callback => {
    if (typeof callback !== 'function') throw new TypeError('Expected a close callback.');
    closeHandlers.add(callback);
    return () => closeHandlers.delete(callback);
  },
  // The application menu, built from the command list; a click comes back as the command's id.
  menu: Object.freeze({
    set: model => ipcRenderer.send('studio:menu:set', model),
    onCommand: callback => subscribe('studio:menu:command', callback),
  }),
  installation: Object.freeze({
    get: () => invoke('installation:get'),
    set: settings => invoke('installation:set', settings),
    log: text => invoke('installation:log', text),
  }),
  map: Object.freeze({
    // True only in the small window the scripted checks open, so their probes never ship to a real wall.
    checks: process.argv.includes('--form-field-checks'),
    loadAutosave: () => invoke('map:loadAutosave'),
    saveAutosave: text => invoke('map:saveAutosave', text),
    keepDamaged: () => invoke('map:keepDamaged'),
    openShow: () => invoke('map:openShow'),
    chooseVideo: () => invoke('map:chooseVideo'),
    findVideo: (name) => invoke('map:findVideo', name),
    saveShow: (text, saveAs) => invoke('map:saveShow', text, saveAs),
    showPath: () => invoke('map:showPath'),
    displays: () => invoke('map:displays'),
    openOutput: displayId => invoke('map:openOutput', displayId),
    closeOutput: () => invoke('map:closeOutput'),
    keepWall: on => invoke('map:keepWall', on === true),
    send: message => ipcRenderer.send('studio:map:send', message),
    onMessage: callback => subscribe('studio:map:message', callback),
    onOutputChanged: callback => subscribeOutput('studio:map:output', callback),
    onDisplaysChanged: callback => subscribe('studio:map:displays', callback),
    ready: () => ipcRenderer.send('studio:map:ready'),
    // B on the projector window: the studio toggles Blackout. Only { type: 'blackout-toggle' } is passed on.
    toStudio: message => ipcRenderer.send('studio:map:to-studio', message),
    onOutputMessage: callback => subscribe('studio:map:from-output', callback),
    sendPreview: jpeg => ipcRenderer.send('studio:map:preview', jpeg),
    sendState: state => ipcRenderer.send('studio:map:state', state),
    onState: callback => subscribe('studio:map:state', callback),
    onPreview: callback => subscribe('studio:map:preview', callback),
  }),
  live: Object.freeze({
    loadSettings: () => invoke('live:loadSettings'),
    saveSettings: settings => invoke('live:saveSettings', settings),
    cameraAccess: () => invoke('live:cameraAccess'),
    microphoneAccess: () => invoke('live:microphoneAccess'),
    computerSound: () => invoke('live:computerSound'),
    displays: () => invoke('live:displays'),
    openOutput: displayId => invoke('live:openOutput', displayId),
    closeOutput: () => invoke('live:closeOutput'),
    send: message => ipcRenderer.send('studio:live:send', message),
    onMessage: callback => subscribe('studio:live:message', callback),
    onOutputChanged: callback => subscribeOutput('studio:live:output', callback),
    ready: () => ipcRenderer.send('studio:live:ready'),
    toStudio: message => ipcRenderer.send('studio:live:to-studio', message),
    onOutputMessage: callback => subscribe('studio:live:from-output', callback),
    sendState: state => ipcRenderer.send('studio:live:state', state),
    onState: callback => subscribe('studio:live:state', callback),
    onDisplaysChanged: callback => subscribe('studio:live:displays', callback),
    sendPreview: (jpeg, fps) => ipcRenderer.send('studio:live:preview', jpeg, fps),
    onPreview: callback => subscribePreview('studio:live:preview', callback),
  }),
  mix: Object.freeze({
    load: () => invoke('mix:load'),
    save: text => invoke('mix:save', text),
    keepDamaged: () => invoke('mix:keepDamaged'),
    displays: () => invoke('mix:displays'),
    openOutput: displayId => invoke('mix:openOutput', displayId),
    closeOutput: () => invoke('mix:closeOutput'),
    send: message => ipcRenderer.send('studio:mix:send', message),
    onMessage: callback => subscribe('studio:mix:message', callback),
    onOutputChanged: callback => subscribeOutput('studio:mix:output', callback),
    ready: () => ipcRenderer.send('studio:mix:ready'),
    toStudio: message => ipcRenderer.send('studio:mix:to-studio', message),
    onOutputMessage: callback => subscribe('studio:mix:from-output', callback),
    sendState: state => ipcRenderer.send('studio:mix:state', state),
    onState: callback => subscribe('studio:mix:state', callback),
    onDisplaysChanged: callback => subscribe('studio:mix:displays', callback),
    sendPreview: (jpeg, fps) => ipcRenderer.send('studio:mix:preview', jpeg, fps),
    onPreview: callback => subscribePreview('studio:mix:preview', callback),
  }),
  // Small camera pictures out, how near everything in them is back. For the camera's own windows; main refuses the rest.
  depth: Object.freeze({
    warm: () => ipcRenderer.send('studio:depth:warm'),
    send: (id, rgba) => ipcRenderer.send('studio:depth:frame', id, rgba),
    onFound: callback => {
      if (typeof callback !== 'function') throw new TypeError('Expected a callback.');
      const listener = (_event, id, depth, ms) => callback(id, depth, ms);
      ipcRenderer.on('studio:depth:found', listener);
      return () => ipcRenderer.removeListener('studio:depth:found', listener);
    },
    onLost: callback => subscribe('studio:depth:lost', callback),
  }),
  onExportProgress: callback => {
    if (typeof callback !== 'function') throw new TypeError('Expected a progress callback.');
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('studio:export', listener);
    return () => ipcRenderer.removeListener('studio:export', listener);
  },
}));
