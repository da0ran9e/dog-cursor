'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bridge', { on: f => ipcRenderer.on('dog', (_e, ...a) => f(...a)) });
