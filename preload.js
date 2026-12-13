const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('snipz', {
  launchGame: () => ipcRenderer.invoke('snipz:launch-game')
});
