import type { BrowserWindow } from 'electron'
import type { Language } from '../shared/language.js'
import type { Navigation, Preferences } from '../shared/preferences.js'
import type { Shortcuts } from '../shared/shortcuts.js'

/** 目录中的每一行由本次扫描的序号和数组下标定位。这里的相对路径只用于显示、
 * 搜索及匹配材质，主进程不会用页面传回的路径拼接磁盘文件名。
 */
export interface AssetListing {
  name: string
  /** 本机目录的稳定标识。即使名称相同或文件排序变化，预览也能准确匹配。 */
  scope: string
  generation: number
  files: { name: string, relativePath: string, size: number, revision: string }[]
  issue?: 'unavailable' | 'unsaved' | 'partial'
}

/** 页面仅通过这些方法使用桌面功能。文件路径、窗口实例和 IPC 事件都留在主进程。 */
export interface RavenBridge {
  /** 主进程统一广播新语言。返回 false 表示当前会话已切换，偏好未能写入磁盘。 */
  setLanguage(language: Language): Promise<boolean>
  setNavigation(navigation: Navigation): Promise<boolean>
  setShortcuts(shortcuts: Shortcuts): Promise<boolean>
  onPreferences(callback: (preferences: Preferences) => void): void
  close(): Promise<void>
  minimize(): Promise<void>
  maximize(): Promise<void>
  showPeer(): Promise<void>
  showAssets(): Promise<void>
  showShowcase(): Promise<void>
  restoreAssetFolder(): Promise<AssetListing | null>
  chooseAssetFolder(): Promise<AssetListing | null>
  dropAssetFolder(folder: File): Promise<AssetListing | null>
  droppedAssetKeys(files: File[]): Promise<string[]>
  forgetAssetFolder(): Promise<boolean>
  readAssetChunk(generation: number, index: number, offset: number): Promise<Uint8Array<ArrayBuffer> | null>
  dirty(value: boolean): Promise<void>
  pin(): Promise<boolean>
  lock(): Promise<boolean>
  /** 仅把描图状态交给页面，避免把带有发送能力的事件对象传出隔离环境。 */
  onTrace(callback: (tracing: boolean) => void): void
  resize(edge: string): void
  /** 测试时返回 PNG 字节数，正常运行时写入系统剪贴板并返回 true。 */
  copy(bytes: Uint8Array<ArrayBuffer>): Promise<boolean | number>
  /** 开始保存时可取消对话框。后续每块数据都要等待主进程确认后再继续。 */
  save(action: 'begin' | 'gif' | 'mp4' | 'png' | 'append' | 'finish' | 'cancel', bytes?: Uint8Array<ArrayBuffer>): Promise<boolean | void>
}

export type WindowKind = 'overlay' | 'board' | 'assets' | 'showcase'
/** loadFile 完成后再发送跨窗口消息，保证对端已安装监听器。 */
export type RavenWindow = BrowserWindow & { readonly loaded: Promise<void> }
