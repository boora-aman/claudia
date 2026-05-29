const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cc', {
  checkClaude: () => ipcRenderer.invoke('claude:check'),
  send: (payload) => ipcRenderer.invoke('chat:send', payload),
  cancel: (requestId) => ipcRenderer.invoke('chat:cancel', requestId),
  onEvent: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('chat:event', listener);
    return () => ipcRenderer.removeListener('chat:event', listener);
  },
  onNewChat: (cb) => {
    const listener = () => cb();
    ipcRenderer.on('action:new-chat', listener);
    return () => ipcRenderer.removeListener('action:new-chat', listener);
  },
  listSessions: () => ipcRenderer.invoke('sessions:list'),
  saveSessions: (sessions) => ipcRenderer.invoke('sessions:save', sessions),
  pickDir: () => ipcRenderer.invoke('dialog:pickDir'),
  newSessionId: () => ipcRenderer.invoke('app:newSessionId'),
  homedir: () => ipcRenderer.invoke('app:homedir'),
});
