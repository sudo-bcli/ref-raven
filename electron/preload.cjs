const {contextBridge, ipcRenderer} = require('electron')
const invoke = (action, data) => ipcRenderer.invoke('window', action, data)
contextBridge.exposeInMainWorld('raven', {
  close: () => invoke('close'),
  minimize: () => invoke('minimize'),
  maximize: () => invoke('maximize'),
  showPeer: () => invoke('peer'),
  dirty: value => invoke('dirty', value),
  pin: () => invoke('pin'),
  lock: () => invoke('lock'),
  onTrace: callback => ipcRenderer.on('trace', (_, state) => callback(state)),
  resize: edge => ipcRenderer.send('resize', edge),
  copy: bytes => invoke('copy', bytes),
  save: (action, bytes) => ipcRenderer.invoke('save', action, bytes)
})
