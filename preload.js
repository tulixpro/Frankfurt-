const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('snipz', {
  installGame: () => ipcRenderer.invoke('snipz:install-game'),
  playGame: () => ipcRenderer.invoke('snipz:play-game'),
  checkUpdate: () => ipcRenderer.invoke('snipz:check-update'),
  installUpdate: () => ipcRenderer.invoke('snipz:install-update')
});
