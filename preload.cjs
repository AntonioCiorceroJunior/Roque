const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('coach', {
  explain: (fen, moves, move) => ipcRenderer.invoke('explain', fen, moves, move)
});

contextBridge.exposeInMainWorld('rooms',{
  networks:()=>ipcRenderer.invoke('networks'),
  open:address=>ipcRenderer.invoke('table',address)
});
