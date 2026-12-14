const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('snipz', {
  playGame: () => ipcRenderer.invoke('snipz:play-game'),
  getSecurityStatus: () => ipcRenderer.invoke('snipz:security-status'),
  getLibrary: () => ipcRenderer.invoke('snipz:library'),
  importMod: () => ipcRenderer.invoke('snipz:import-mod'),
  listMods: () => ipcRenderer.invoke('snipz:list-mods')
});
