const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('snipz', {
  installGame: () => ipcRenderer.invoke('snipz:install-game'),
  playGame: () => ipcRenderer.invoke('snipz:play-game'),
  getLibrary: () => ipcRenderer.invoke('snipz:library'),
  installUpdate: () => ipcRenderer.invoke('snipz:install-update'),
  importMod: () => ipcRenderer.invoke('snipz:import-mod'),
  listMods: () => ipcRenderer.invoke('snipz:list-mods')
});
