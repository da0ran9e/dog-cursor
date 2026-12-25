'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('panel', {
  on: f => ipcRenderer.on('state', (_e, s) => f(s)),
  set: (key, value) => ipcRenderer.send('panel', 'set', key, value),
  act: (name, value) => ipcRenderer.send('panel', name, value),
});
