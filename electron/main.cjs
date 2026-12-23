const {
  app, BrowserWindow, clipboard, ClipboardItem, dialog, globalShortcut,
  ipcMain, Menu, nativeImage, screen, session, Tray
} = require('electron')
const path = require('node:path')
const { open, rename, unlink } = require('node:fs/promises')
const { randomUUID } = require('node:crypto')

const TEST = !app.isPackaged && process.argv.includes('--smoke-test')
const UNLOCK = 'Control+Alt+R'
const windows = new Map()
const saves = new Map()
let tray
const icon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'))
let drag
let tracing = false
let pinned = false
let dirty = false

if (TEST) {
  app.setPath('userData', path.resolve('.smoke'))
}
app.setName('Ref Raven')

function unlock() {
  const win = windows.get('overlay')
  if (!tracing || !win) return
  tracing = false
  globalShortcut.unregister(UNLOCK)
  tray?.destroy()
  tray = null
  win.setIgnoreMouseEvents(false)
  win.setFocusable(true)
  win.setAlwaysOnTop(pinned, 'pop-up-menu')
  win.webContents.send('trace', false)
  win.show()
  win.focus()
}

function lock(win) {
  if (tracing) return true
  if (!globalShortcut.register(UNLOCK, unlock)) return false
  if (!icon.isEmpty()) {
    tray = new Tray(icon.resize({width:32,height:32}))
    tray.setToolTip('Ref Raven · 单击退出描图  Ctrl+Alt+R')
    tray.on('click', unlock)
    tray.setContextMenu(Menu.buildFromTemplate([{ label: '退出描图', click: unlock }]))
  }
  // Give focus back to the painting application before turning the window
  // into an overlay. Deactivation can otherwise reset the Windows z-order.
  win.hide()
  win.setFocusable(false)
  win.setIgnoreMouseEvents(true)
  if (process.platform === 'win32') win.setOpacity(1)
  tracing = true
  win.showInactive()
  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.moveTop()
  win.webContents.send('trace', true)
  return true
}

function createWindow(kind) {
  const overlay = kind === 'overlay'
  const {width, height} = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(width, overlay ? 880 : 1100),
    height: Math.min(height, overlay ? 700 : 780),
    minWidth: overlay ? 364 : 680,
    minHeight: overlay ? 290 : 450,
    show: false, frame: false, transparent: overlay, resizable: !overlay,
    hasShadow: !overlay, maximizable: !overlay,
    backgroundColor: overlay ? '#00000000' : '#16171b',
    title: overlay ? 'Ref Raven' : '参考板 · Ref Raven',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      devTools: !app.isPackaged
    }
  })
  windows.set(kind, win)
  win.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  win.on('close', event => {
    if (!overlay && dirty && !TEST) {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question', title: 'Ref Raven', message: '参考板有未保存的更改',
        detail: '关闭后会丢失这些更改。可先返回参考板，按 Ctrl+S 保存。',
        buttons: ['返回参考板', '放弃更改并关闭'], defaultId: 0, cancelId: 0
      })
      if (choice === 0) event.preventDefault()
    }
  })
  win.on('closed', () => {
    windows.delete(kind)
    if (overlay) {
      if (tracing) globalShortcut.unregister(UNLOCK)
      tray?.destroy()
      tray = null
      tracing = false
      pinned = false
    } else dirty = false
    cancelSave(kind)
  })
  win.webContents.on('render-process-gone', () => {
    if (overlay) unlock()
  })
  win.once('ready-to-show', () => { if (!win.isDestroyed()) win.show() })
  win.loaded = win.loadFile(path.join(__dirname, '../dist/index.html'), {query: {view: kind}})
  return win
}

async function show(kind) {
  const win = windows.get(kind) || createWindow(kind)
  await win.loaded
  if (win.isDestroyed()) return
  if (kind === 'overlay') unlock()
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function source(event) {
  const win = BrowserWindow.fromWebContents(event.sender)
  if (win && event.senderFrame === win.webContents.mainFrame) {
    for (const [kind, instance] of windows) {
      if (win === instance) return {kind, win}
    }
  }
  throw new Error('无效窗口')
}

ipcMain.handle('window', async (event, action, data) => {
  const {kind, win} = source(event)
  switch (action) {
    case 'peer': return show(kind === 'overlay' ? 'board' : 'overlay')
    case 'close': win.close(); break
    case 'minimize': win.minimize(); break
    case 'maximize':
      if (kind === 'board') win.isMaximized() ? win.unmaximize() : win.maximize()
      break
    case 'dirty': if (kind === 'board') dirty = Boolean(data); break
    case 'pin':
      if (kind === 'overlay' && !tracing) {
        pinned = !pinned
        win.setAlwaysOnTop(pinned, 'pop-up-menu')
        return pinned
      }
      break
    case 'lock': if (kind === 'overlay') return lock(win); break
    case 'copy':
      if (data instanceof Uint8Array && data.length && data.length <= 96 * 1024 * 1024) {
        const item = new ClipboardItem({'image/png': new Blob([data], {type: 'image/png'})})
        if (TEST) return (await item.getType('image/png')).size
        await clipboard.write([item])
        return true
      }
      throw new Error('图片过大，请缩小窗口再试')
  }
})

// Use explicit bounds for the transparent window. OS resize borders on
// transparent windows are unreliable, particularly at non-100% Windows DPI.
ipcMain.on('resize', (event, edge) => {
  const {win, kind} = source(event)
  if (kind !== 'overlay' || tracing) return
  if (edge === 'end') { drag = null; return }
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

// Only the native dialog can choose a destination. Stream large boards in
// small IPC chunks and replace the destination once all bytes are written.
async function cancelSave(kind) {
  const pending = saves.get(kind)
  saves.delete(kind)
  if (!pending) return
  await pending.handle.close().catch(() => {})
  await unlink(pending.temp).catch(() => {})
}

ipcMain.handle('save', async (event, action, data) => {
  const {kind, win} = source(event)
  if (action === 'begin') {
    if (saves.has(kind)) throw new Error('正在保存')
    const png = kind === 'overlay'
    const ext = png ? 'png' : 'raven'
    const name = png ? '透明 PNG' : 'Ref Raven 参考板'
    const result = await dialog.showSaveDialog(win, {
      title: '保存' + name, defaultPath: png ? 'ref-raven.png' : '参考板.raven',
      filters: [{name, extensions: [ext]}]
    })
    if (result.canceled || !result.filePath) return false
    const dest = result.filePath
    if (!dest.toLowerCase().endsWith('.' + ext)) throw new Error('请使用 .' + ext + ' 扩展名')
    const temp = dest + '.' + randomUUID() + '.tmp'
    const handle = await open(temp, 'wx')
    saves.set(kind, {dest, temp, handle})
    return true
  }
  const file = saves.get(kind)
  if (!file) return
  if (action === 'append' && data instanceof Uint8Array && data.length <= 4194304) {
    await file.handle.writeFile(data)
  } else if (action === 'finish') {
    await file.handle.close()
    await rename(file.temp, file.dest)
    saves.delete(kind)
  } else await cancelSave(kind)
})

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  const main = createWindow('overlay')
  if (TEST) {
    const run = require('../scripts/smoke.cjs')
    try {
      await run({main, windows, unlock, isLocked: () => tracing})
      console.log('SMOKE PASSED')
      app.exit(0)
    } catch (error) {
      console.error('SMOKE FAILED', error)
      app.exit(1)
    }
  }
})
app.on('activate', () => show('overlay'))
app.on('window-all-closed', () => app.quit())
app.on('will-quit', () => globalShortcut.unregisterAll())
