import type { RavenBridge } from '../electron/bridge.js'

declare global {
  interface Window {
    /** 预加载脚本暴露的窄接口。渲染层不直接访问 Node.js 或 ipcRenderer。 */
    readonly raven: RavenBridge
  }
}
