import electron = require('electron')
import type { RavenBridge } from './bridge.js'

// 预加载脚本运行在隔离上下文，且启用了沙箱。只引入 Electron 内置模块，
// 不把 ipcRenderer 或任意频道的发送函数交给网页。类型声明在编译后会被擦除。
const {contextBridge, ipcRenderer, webUtils} = electron
const bridge: RavenBridge = {
  setLanguage: language => ipcRenderer.invoke('window', 'language', language),
  setNavigation: navigation => ipcRenderer.invoke('window', 'navigation', navigation),
  setShortcuts: shortcuts => ipcRenderer.invoke('window', 'shortcuts', shortcuts),
  onPreferences(callback) {
    ipcRenderer.on('preferences', (_, preferences) => callback(preferences))
  },
  close: () => ipcRenderer.invoke('window', 'close'),
  minimize: () => ipcRenderer.invoke('window', 'minimize'),
  maximize: () => ipcRenderer.invoke('window', 'maximize'),
  showPeer: () => ipcRenderer.invoke('window', 'peer'),
  showAssets: () => ipcRenderer.invoke('window', 'assets'),
  showShowcase: () => ipcRenderer.invoke('window', 'showcase'),
  restoreAssetFolder: () => ipcRenderer.invoke('asset-folder', 'restore'),
  chooseAssetFolder: () => ipcRenderer.invoke('asset-folder', 'choose'),
  // 只从 Chromium 提供的本地 File 取得目录。网页构造的 File 没有磁盘路径，
  // 也不能通过这个接口传入任意字符串要求主进程扫描。
  dropAssetFolder: folder => ipcRenderer.invoke('asset-folder', 'drop', webUtils.getPathForFile(folder)),
  droppedAssetKeys: files => ipcRenderer.invoke('asset-folder', 'dropped-keys',
    files.map(file => webUtils.getPathForFile(file))),
  forgetAssetFolder: () => ipcRenderer.invoke('asset-folder', 'forget'),
  readAssetChunk: (generation, index, offset) => ipcRenderer.invoke('asset-folder', 'read', generation, index, offset),
  dirty: value => ipcRenderer.invoke('window', 'dirty', value),
  pin: () => ipcRenderer.invoke('window', 'pin'),
  lock: () => ipcRenderer.invoke('window', 'lock'),
  onTrace(callback) {
    // 只转发布尔值，也不把 ipcRenderer.on 的返回值暴露给页面。
    ipcRenderer.on('trace', (_, state: unknown) => {
      if (typeof state === 'boolean') callback(state)
    })
  },
  resize: edge => ipcRenderer.send('resize', edge),
  copy: bytes => ipcRenderer.invoke('window', 'copy', bytes),
  async save(action, bytes) {
    const ok: unknown = await ipcRenderer.invoke('save', action, bytes)
    // 只有原生对话框被取消才允许返回 false。若写入或提交未获确认，
    // 向页面报告失败，避免页面清除脏标记、误报保存成功。
    if ((action === 'begin' || action === 'gif' || action === 'mp4' || action === 'png') && ok === false) return false
    if (ok !== true) throw new Error('未收到保存确认')
    return true
  }
}

contextBridge.exposeInMainWorld('raven', bridge)
