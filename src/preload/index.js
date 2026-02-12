import { contextBridge, ipcRenderer } from 'electron'

// Expose protected methods
contextBridge.exposeInMainWorld('electronAPI', {
  checkGit: () => ipcRenderer.invoke('check-git'),
  installGit: () => ipcRenderer.invoke('install-git'),
  checkBrew: () => ipcRenderer.invoke('check-brew'),
  installBrew: () => ipcRenderer.invoke('install-brew'),
  runBootstrap: (repoUrl) => ipcRenderer.invoke('run-bootstrap', repoUrl),
  onLogOutput: (callback) => {
    const handler = (event, data) => callback(data)
    ipcRenderer.on('log-output', handler)
    return handler
  },
  removeLogOutput: (handler) => {
    ipcRenderer.removeListener('log-output', handler)
  }
})
