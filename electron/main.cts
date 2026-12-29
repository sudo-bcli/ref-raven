import {
  app, BrowserWindow, clipboard, ClipboardItem, dialog, globalShortcut,
  ipcMain, Menu, nativeImage, screen, session, Tray,
  type IpcMainEvent, type IpcMainInvokeEvent, type Point, type Rectangle
} from 'electron'
import path = require('node:path')
import { open, rename, unlink, type FileHandle } from 'node:fs/promises'
import { readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { RavenWindow, WindowKind } from './bridge.js'
import { common, isLanguage, translate, type TextRow } from '../shared/language.js'
import { nativeText } from '../shared/native-messages.js'
import { isNavigation, readPreferences, type Preferences } from '../shared/preferences.js'
import { isShortcuts } from '../shared/shortcuts.js'
import { assetBounds } from './asset-bounds.cjs'
import { AssetFolder, assetScope } from './asset-folder.js'
import { maxFiles } from '../shared/asset-files.js'

// 主进程拥有系统窗口、全局快捷键、剪贴板和文件写入权限。
// 模型解析、绘制和工程序列化均在沙箱页面进行，不需要将 Node 暴露给页面。
const SHOWCASE_TEST = !app.isPackaged && process.argv.includes('--showcase-test')
const TEST = SHOWCASE_TEST || (!app.isPackaged && process.argv.includes('--smoke-test'))
const UNLOCK = 'Control+Alt+R'
const windows = new Map<WindowKind, RavenWindow>()
const libraries = new WeakMap<BrowserWindow, AssetFolder>()
const icon = nativeImage.createFromPath(path.join(app.getAppPath(), 'electron', 'icon.png'))
let tray: Tray | undefined
let drag: {edge: string, cursor: Point, bounds: Rectangle} | undefined
let tracing = false
let pinned = false
let dirty = false
let restoreAssets = false

// 测试使用独立的用户数据目录，避免触碰正式应用的缓存、设置和剪贴板。
if (TEST) app.setPath('userData', path.resolve(SHOWCASE_TEST ? '.smoke/showcase-test' : '.smoke'))
app.setName('Ref Raven')

const settingsFile = path.join(app.getPath('userData'), 'preferences.json')
let preferences: Preferences
const text = (row: TextRow) => translate(preferences.language, row)

function initialPreferences() {
  // 集成测试固定从中文与 Blender 开始，偏好写在 .smoke 内，不读取用户设置。
  if (TEST) return readPreferences(null, ['zh'])
  let stored: unknown
  try {
    stored = JSON.parse(readFileSync(settingsFile, 'utf8'))
  } catch { /* 首次启动或文件受损时使用系统首选语言。 */ }
  return readPreferences(stored, app.getPreferredSystemLanguages())
}

function titleFor(kind: WindowKind) {
  return kind === 'overlay' ? 'Ref Raven' : text(common[kind]) + ' · Ref Raven'
}

function updateTray() {
  if (!tray) return
  tray.setToolTip('Ref Raven · ' + text(nativeText.tray) + '  Ctrl+Alt+R')
  tray.setContextMenu(Menu.buildFromTemplate([{ label: text(nativeText.exitTrace), click: unlock }]))
}

function updatePreferences(change: Partial<Preferences>) {
  // 所有设置都只来自白名单校验过的菜单。将它们合并后再通知各窗口，
  // 避免用户在两个窗口连续修改时用旧值覆盖另一项偏好。
  preferences = { ...preferences, ...change }
  for (const [kind, win] of windows) {
    if (win.isDestroyed()) continue
    win.setTitle(titleFor(kind))
    win.webContents.send('preferences', preferences)
  }
  updateTray()
  try {
    // 偏好文件很小，按事件顺序同步写入，确保紧接着退出也能记住选择。
    writeFileSync(settingsFile, JSON.stringify(preferences), 'utf8')
    return true
  } catch {
    return false
  }
}

function positionAssets(parent: BrowserWindow, panel: BrowserWindow) {
  const bounds = parent.getBounds()
  panel.setBounds(assetBounds(bounds, screen.getDisplayMatching(bounds).workArea))
}

function alignAssets() {
  const panel = windows.get('assets'), parent = windows.get('overlay')
  if (panel?.isVisible() && parent && !parent.isMinimized()) positionAssets(parent, panel)
}

function releaseTraceControls() {
  if (tracing) globalShortcut.unregister(UNLOCK)
  tracing = false
  tray?.destroy()
  tray = undefined
}

function unlock() {
  const win = windows.get('overlay')
  if (!tracing || !win) return
  releaseTraceControls()
  // 恢复描图前的置顶选择。主进程先恢复输入，之后才通知页面显示控件，
  // 即使渲染进程繁忙，用户也能继续操作窗口。
  win.setIgnoreMouseEvents(false)
  win.setFocusable(true)
  win.setAlwaysOnTop(pinned, 'pop-up-menu')
  win.webContents.send('trace', false)
  win.show()
  win.focus()
  if (restoreAssets) windows.get('assets')?.showInactive()
  restoreAssets = false
  alignAssets()
}

function lock(win: BrowserWindow) {
  if (tracing) return true
  // 穿透鼠标后，页面自身收不到按键。必须先确保退出快捷键可用，
  // 注册失败时保留当前窗口状态，系统托盘再提供一个退出入口。
  if (!globalShortcut.register(UNLOCK, unlock)) return false
  tracing = true
  drag = undefined
  try {
    // 描图时不能让资产窗口遮挡绘画区域，也不能让它抢走绘画软件的焦点。
    const panel = windows.get('assets')
    restoreAssets = panel?.isVisible() ?? false
    if (restoreAssets) panel?.hide()
    if (!icon.isEmpty()) {
      tray = new Tray(icon.resize({width:32,height:32}))
      tray.on('click', unlock)
      updateTray()
    }
    // 先隐藏让绘画程序取回焦点，再以非激活状态显示。反过来操作时，
    // Windows 可能在焦点转移时重排窗口，把参考图压到画布下方。
    win.hide()
    win.setFocusable(false)
    win.setIgnoreMouseEvents(true)
    if (process.platform === 'win32') win.setOpacity(1)
    win.showInactive()
    win.moveTop()
    win.setAlwaysOnTop(true, 'pop-up-menu')
    // Windows 可能在隐藏窗口的焦点交接结束后再次调整层级。只补查这一次切换，
    // 用户若已经退出描图或关闭窗口，不得把恢复后的窗口重新置顶。
    if (process.platform === 'win32') {
      setTimeout(() => {
        if (tracing && !win.isDestroyed() && windows.get('overlay') === win && !win.isAlwaysOnTop()) {
          win.setAlwaysOnTop(true, 'pop-up-menu')
        }
      }, 100)
    }
    win.webContents.send('trace', true)
    return true
  } catch (error) {
    unlock()
    throw error
  }
}

function createWindow(kind: WindowKind): RavenWindow {
  const overlay = kind === 'overlay'
  const assets = kind === 'assets'
  const showcase = kind === 'showcase'
  const resizable = kind === 'board' || showcase
  const {width, height} = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(width, overlay ? 880 : 1100),
    height: Math.min(height, overlay ? 700 : 780),
    parent: assets ? windows.get('overlay') : undefined,
    minWidth: assets ? 300 : overlay ? 364 : showcase ? 760 : 680,
    minHeight: assets ? 340 : overlay ? 290 : showcase ? 540 : 450,
    show: false, frame: false, transparent: overlay, resizable,
    hasShadow: !overlay, maximizable: resizable,
    backgroundColor: overlay ? '#00000000' : '#16171b',
    title: titleFor(kind),
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      // 平时最小化窗口即可让系统暂停预览。只在离屏测试与实际导出时关闭后台节流。
      backgroundThrottling: !SHOWCASE_TEST,
      offscreen: SHOWCASE_TEST,
      devTools: !app.isPackaged
    }
  })
  // 仅加载构建产物，禁止页面自行跳转、弹出新页或嵌入带有其他权限的 webview。
  win.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  if (overlay) {
    win.on('move', alignAssets)
    win.on('resize', alignAssets)
  }
  win.on('close', event => {
    if (kind === 'board' && dirty && !TEST) {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question', title: 'Ref Raven', message: text(nativeText.confirm),
        detail: text(nativeText.detail),
        buttons: [text(nativeText.back), text(nativeText.discard)], defaultId: 0, cancelId: 0
      })
      if (choice === 0) event.preventDefault()
    }
  })
  win.on('closed', () => {
    libraries.get(win)?.dispose()
    // 只清理当前实例持有的资源。旧窗口关闭时，用户可能已在另一个窗口
    // 重新打开同类页面，旧回调不能移除新实例或中止新实例的保存。
    void trackIO(cancelSave(win))
    if (windows.get(kind) !== win) return
    windows.delete(kind)
    if (overlay) {
      windows.get('assets')?.destroy()
      restoreAssets = false
      releaseTraceControls()
      drag = undefined
      pinned = false
    } else if (kind === 'board') dirty = false
  })
  win.webContents.on('render-process-gone', () => {
    // 崩溃后页面无法继续响应 IPC 或主动取消保存。销毁失效窗口，
    // 统一走 closed 回收资源，下次从对端唤起会重新创建页面。
    if (!win.isDestroyed()) win.destroy()
  })
  if (!assets && !SHOWCASE_TEST) win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show() })
  // 首屏直接用当前设置，避免闪过其他语言。加载尚未完成时可能有其他窗口
  // 修改了偏好，页面就绪后再同步一次，包含刷新页面的情况。
  win.webContents.on('did-finish-load', () => win.webContents.send('preferences', preferences))
  const loaded = win.loadFile(path.join(__dirname, '../index.html'), {
    query: {view: kind, lang: preferences.language, nav: preferences.navigation,
      ...(overlay && !TEST && app.commandLine.hasSwitch('showcase') ? {start:'showcase'} : {})}
  })
  // 首次启动时没有对端等待这份 Promise。页面加载失败也要回收窗口，
  // 同时保留原始 Promise，让等待加载的 show 和测试都能看到失败。
  void loaded.catch(error => {
    if (!win.isDestroyed()) {
      console.error('无法加载窗口', kind, error)
      win.destroy()
    }
  })
  const instance = Object.assign(win, {loaded})
  windows.set(kind, instance)
  return instance
}

async function show(kind: WindowKind) {
  const win = windows.get(kind) ?? createWindow(kind)
  await win.loaded
  if (win.isDestroyed() || windows.get(kind) !== win) throw new Error(text(nativeText.closed))
  if (SHOWCASE_TEST) return
  if (kind === 'overlay') unlock()
  if (kind === 'assets') {
    const parent = windows.get('overlay')
    if (!parent || tracing) return
    positionAssets(parent, win)
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// 页面侧的 TS 类型不会随 IPC 消息一起抵达。只接收登记窗口的主框架，
// 根据发送者身份判断窗口类型，不能由页面指定操作哪个窗口。
function source(event: IpcMainEvent | IpcMainInvokeEvent) {
  if (event.sender.isDestroyed() || event.senderFrame !== event.sender.mainFrame) return
  for (const [kind, win] of windows) {
    if (!win.isDestroyed() && win.webContents === event.sender) return {kind, win}
  }
}

function validBytes(data: unknown, max: number): data is Uint8Array<ArrayBuffer> {
  return data instanceof Uint8Array && data.buffer instanceof ArrayBuffer &&
    data.byteLength > 0 && data.byteLength <= max
}

// 仅资产窗口的主框架能使用目录接口。主进程持有目录位置和文件索引，其他窗口只在
// 用户双击后收到所选模型和依赖。每次重建窗口都从独立的本地设置恢复，不依赖旧页面。
ipcMain.handle('asset-folder', async (event, action: unknown, a: unknown, b: unknown, c: unknown) => {
  const sender = source(event)
  if (sender?.kind !== 'assets') throw new Error(text(nativeText.failed))
  const { win } = sender
  let library = libraries.get(win)
  if (!library) {
    library = new AssetFolder(path.join(app.getPath('userData'), 'asset-folder.json'))
    libraries.set(win, library)
  }
  switch (action) {
    case 'restore': return library.browse()
    case 'forget': return library.forget()
    case 'choose': {
      const defaultPath = library.lastFolder
      return library.browse(async () => {
        const result = await dialog.showOpenDialog(win, {
          title: text(common.assets), defaultPath, properties: ['openDirectory']
        })
        return result.canceled ? undefined : result.filePaths[0]
      })
    }
    case 'drop':
      if (typeof a === 'string' && path.isAbsolute(a)) return library.browse(async () => a)
      break
    case 'dropped-keys':
      // 散装拖入的文件同样要区分来源。此处只计算标识，不读文件，也不遍历父目录。
      if (Array.isArray(a) && a.length <= maxFiles) return a.map(assetScope)
      break
    case 'read': return library.read(a, b, c)
  }
  throw new Error(text(nativeText.failed))
})

ipcMain.handle('window', async (event, action: unknown, data: unknown) => {
  const sender = source(event)
  if (!sender) throw new Error(text(nativeText.failed))
  const {kind, win} = sender
  switch (action) {
    case 'language':
      if (isLanguage(data)) return updatePreferences({ language: data })
      break
    case 'navigation':
      if (isNavigation(data)) return updatePreferences({ navigation: data })
      break
    case 'shortcuts':
      if (kind === 'overlay' && isShortcuts(data)) return updatePreferences({ shortcuts: data })
      break
    case 'assets':
      if (kind !== 'overlay' || tracing) break
      // 收起而不销毁，保留筛选和滚动位置。重启后首次创建时会重新扫描上次的目录。
      if (windows.get('assets')?.isVisible()) return windows.get('assets')?.hide()
      return show('assets')
    case 'showcase':
      if (kind !== 'overlay' || tracing) break
      return show('showcase')
    case 'peer': return show(kind === 'overlay' ? 'board' : 'overlay')
    case 'close': return kind === 'assets' ? win.hide() : win.close()
    case 'minimize': return win.minimize()
    case 'maximize':
      if (kind === 'board' || kind === 'showcase') return win.isMaximized() ? win.unmaximize() : win.maximize()
      break
    case 'dirty':
      if (kind !== 'board' || typeof data !== 'boolean') break
      dirty = data
      return
    case 'pin':
      if (kind !== 'overlay') break
      if (!tracing) {
        pinned = !pinned
        win.setAlwaysOnTop(pinned, 'pop-up-menu')
      }
      return pinned
    case 'lock':
      if (kind === 'overlay') return lock(win)
      break
    case 'copy': {
      if (kind !== 'overlay') break
      if (!validBytes(data, 96 * 1024 * 1024)) throw new Error(text(nativeText.big))
      const item = new ClipboardItem({'image/png': new Blob([data], {type: 'image/png'})})
      if (TEST) return (await item.getType('image/png')).size
      await clipboard.write([item])
      return true
    }
  }
  throw new Error(text(nativeText.failed))
})

// 透明窗口在不同 Windows 缩放比例下的系统边框命中区域不稳定。
// 页面只传拖动边缘，主进程按系统光标和起始边界计算尺寸，避免累计误差。
ipcMain.on('resize', (event, edge: unknown) => {
  const sender = source(event)
  if (sender?.kind !== 'overlay' || tracing || typeof edge !== 'string') return
  const {win} = sender
  if (edge === 'end') { drag = undefined; return }
  const cursor = screen.getCursorScreenPoint()
  if (/^(n|s|e|w|ne|nw|se|sw)$/.test(edge)) {
    drag = {edge, cursor, bounds: win.getBounds()}
    return
  }
  if (edge !== 'move' || !drag) return
  const b = drag.bounds
  const dx = cursor.x - drag.cursor.x
  const dy = cursor.y - drag.cursor.y
  const west = drag.edge.includes('w')
  const north = drag.edge.includes('n')
  const width = Math.max(364, b.width + (west ? -dx : drag.edge.includes('e') ? dx : 0))
  const height = Math.max(290, b.height + (north ? -dy : drag.edge.includes('s') ? dy : 0))
  win.setBounds({
    width, height,
    x: west ? b.x + b.width - width : b.x,
    y: north ? b.y + b.height - height : b.y
  })
})

interface PendingSave {
  busy: boolean
  bytes: number
  file?: {dest: string, temp: string, handle: FileHandle}
}

// 每个窗口实例独占一个保存事务。主进程只接受原生对话框给出的路径，
// 临时文件在同一目录以排他模式创建，写完全部分块再原子替换目标文件。
const saves = new Map<BrowserWindow, PendingSave>()
const pendingIO = new Set<Promise<unknown>>()

async function trackIO<T>(operation: Promise<T>): Promise<T> {
  pendingIO.add(operation)
  try {
    return await operation
  } finally {
    pendingIO.delete(operation)
  }
}

async function discard(pending: PendingSave) {
  if (!pending.file) return
  const {handle, temp} = pending.file
  await handle.close().catch(() => {})
  await unlink(temp).catch(error => console.warn('无法清理临时文件', error))
}

async function cancelSave(win: BrowserWindow) {
  const pending = saves.get(win)
  if (!pending) return
  saves.delete(win)
  // 若正在打开或写入，由当前操作的 finally 负责清理，避免与异步写入争用句柄。
  if (!pending.busy) await discard(pending)
}

async function save(win: BrowserWindow, kind: WindowKind, action: unknown, data: unknown) {
  if (action === 'cancel') {
    await cancelSave(win)
    return true
  }

  // 展示窗口只允许两种动画和当前画面 PNG。不能让页面传任意后缀、路径或过滤器。
  const media = kind === 'showcase' && (action === 'gif' || action === 'mp4' || action === 'png') ? action : undefined
  const begin = media !== undefined || (kind !== 'showcase' && action === 'begin')
  let pending = saves.get(win)
  if (begin) {
    if (pending) throw new Error('正在保存')
    // 弹出对话框前先占用事务，防止等待期间重复发起保存。
    pending = {busy: false, bytes: 0}
    saves.set(win, pending)
  }
  if (!pending || pending.busy) throw new Error('保存已中止或仍有写入未完成')
  pending.busy = true
  let keepOpen = false
  try {
    if (begin) {
      const png = kind === 'overlay'
      const ext = media ?? (png ? 'png' : 'raven')
      const name = media ? media.toUpperCase() : png ? text(nativeText.png) : 'Ref Raven · ' + text(common.board)
      const result = await dialog.showSaveDialog(win, {
        title: media ? translate(preferences.language, nativeText.exportMedia, {format: name})
          : text(png ? nativeText.savePng : nativeText.saveBoard),
        defaultPath: media === 'png' ? 'ref-raven-frame.png' : media ? 'ref-raven.' + media
          : png ? 'ref-raven.png' : text(common.board) + '.raven',
        filters: [{name, extensions: [ext]}]
      })
      if (result.canceled || !result.filePath || saves.get(win) !== pending) return false
      const dest = result.filePath
      if (!dest.toLowerCase().endsWith('.' + ext)) throw new Error('请使用 .' + ext + ' 扩展名')
      const temp = dest + '.' + randomUUID() + '.tmp'
      pending.file = {dest, temp, handle: await open(temp, 'wx')}
    } else if (action === 'append' && pending.file && validBytes(data, 4 * 1024 * 1024)) {
      await pending.file.handle.writeFile(data)
      pending.bytes += data.byteLength
    } else if (action === 'finish' && pending.file && pending.bytes > 0) {
      await pending.file.handle.close()
      // 等待关闭文件时窗口也可能被关闭。仅当事务仍归此实例持有时才允许提交。
      if (saves.get(win) !== pending) throw new Error('保存已取消')
      await rename(pending.file.temp, pending.file.dest)
      delete pending.file
      return true
    } else {
      throw new Error('无效的保存请求或空文件')
    }
    if (saves.get(win) !== pending) throw new Error('保存已取消')
    keepOpen = true
    return true
  } finally {
    pending.busy = false
    if (!keepOpen) {
      if (saves.get(win) === pending) saves.delete(win)
      await discard(pending)
    }
  }
}

ipcMain.handle('save', (event, action: unknown, data: unknown) => {
  const sender = source(event)
  if (!sender || sender.kind === 'assets') throw new Error(text(nativeText.failed))
  const {win, kind} = sender
  const operation = trackIO(save(win, kind, action, data))
  if (kind !== 'showcase' || SHOWCASE_TEST) return operation
  // 动画与保存事务同寿命。拿到临时文件才解除节流，使后台编码不会按秒等定时器。
  // 用户取消、写入失败和正常完成都要恢复，不给其他窗口改变后台行为的接口。
  return operation.finally(() => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      const throttle = !saves.has(win)
      if (win.webContents.backgroundThrottling !== throttle) win.webContents.setBackgroundThrottling(throttle)
    }
  })
})

app.whenReady().then(async () => {
  preferences = initialPreferences()
  Menu.setApplicationMenu(null)
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  const main = createWindow('overlay')
  // 带 --assets 的快捷方式直接打开资产库。与资产库快捷键共用同一窗口和目录偏好，
  // 不从命令行接收文件路径，正常双击应用仍只显示悬浮窗。
  if (!TEST && app.commandLine.hasSwitch('assets') && !app.commandLine.hasSwitch('showcase')) {
    main.once('show', () => { void show('assets').catch(error => console.error('无法显示资产库', error)) })
  }
  if (TEST) {
    // 仅在开发环境显式传入测试标志时加载脚本，发行包无需包含测试代码。
    try {
      if (SHOWCASE_TEST) {
        const run: typeof import('../scripts/smoke-showcase.cjs') = require('../scripts/smoke-showcase.cjs')
        await run(main, windows)
      } else {
        const run: typeof import('../scripts/smoke.cjs') = require('../scripts/smoke.cjs')
        await run({main, windows, unlock, isLocked: () => tracing})
      }
      console.log('SMOKE PASSED')
      app.exit(0)
    } catch (error) {
      console.error('SMOKE FAILED', error)
      app.exit(1)
    }
  }
})
app.on('activate', () => { void show('overlay').catch(error => console.error('无法显示悬浮窗', error)) })
app.on('window-all-closed', async () => {
  // 等待临时文件句柄关闭、清理结束，避免最后一个窗口关闭时遗留半成品。
  await Promise.allSettled(pendingIO)
  if (!windows.size) app.quit()
})
app.on('will-quit', () => globalShortcut.unregisterAll())
