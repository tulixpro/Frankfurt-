const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('snipz', {
  playGame: () => ipcRenderer.invoke('snipz:play-game'),
  getLibrary: () => ipcRenderer.invoke('snipz:library'),
  importMod: () => ipcRenderer.invoke('snipz:import-mod'),
  listMods: () => ipcRenderer.invoke('snipz:list-mods')
});
