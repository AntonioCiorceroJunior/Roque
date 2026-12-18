const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('coach', {
  explain: (fen, moves, move) => ipcRenderer.invoke('explain', fen, moves, move)
});

contextBridge.exposeInMainWorld('rooms',{
  networks:()=>ipcRenderer.invoke('networks'),
  open:address=>ipcRenderer.invoke('table',address)
});

contextBridge.exposeInMainWorld('onlinePortal', {
  status: () => ipcRenderer.invoke('online:status'),
  openEnv: () => ipcRenderer.invoke('online:open-env'),
  openLoopback: () => ipcRenderer.invoke('online:open-loopback'),
  openHost: hostUrl => ipcRenderer.invoke('online:open-host', hostUrl)
});
contextBridge.exposeInMainWorld('fideSync', { latest: () => ipcRenderer.invoke('fide:latest') });
