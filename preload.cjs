const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('coach', {
  explain: (fen, moves, move) => ipcRenderer.invoke('explain', fen, moves, move)
});
