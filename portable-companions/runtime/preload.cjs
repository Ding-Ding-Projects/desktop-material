const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('builder', {
  run: action => ipcRenderer.invoke('build-action', action),
  onOutput: callback => ipcRenderer.on('build-output', (_evt, text) => callback(text)),
})
