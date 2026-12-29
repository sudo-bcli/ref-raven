import { app, dialog, nativeImage, type BaseWindow, type SaveDialogOptions } from 'electron'
import verifySettings = require('./smoke-showcase-settings.cjs')
import verifyRotation = require('./smoke-rotation.cjs')
import verifyCopy = require('./smoke-copy.cjs')
import { assetBounds } from '../electron/asset-bounds.cjs'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path = require('node:path')
import assert = require('node:assert/strict')
import type { RavenWindow, WindowKind } from '../electron/bridge.js'
import { readPreferences } from '../shared/preferences.js'

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** 无窗口测试，运行真实的 Electron、WebGL、WebCodecs 和文件保存逻辑。
 * 仅替换保存对话框与用户输入。所有读写都限制在独立测试目录，无需系统剪贴板或录屏。
 */
async function run(main: RavenWindow, windows: ReadonlyMap<WindowKind, RavenWindow>) {
  const out = (file: string) => path.join(app.getPath('userData'), file)
  const timer = setTimeout(() => { console.error('Showcase timeout'); app.exit(1) }, 150000)
  const js = <T = unknown,>(win: RavenWindow, source: string) => win.webContents.executeJavaScript(source, true) as Promise<T>
  const click = (win: RavenWindow, css: string) => js(win, `document.querySelector(${JSON.stringify(css)}).click()`)
  const until = async (win: RavenWindow, source: string, timeout = 15000) => {
    const end = Date.now() + timeout
    while (!await js(win, source)) {
      if (Date.now() > end) {
        console.error(await js(win, 'document.body.innerText'))
        throw new Error('Timed out: ' + source)
      }
      await wait(70)
    }
  }
  const shot = async (win: RavenWindow, file: string) => {
    win.webContents.invalidate()
    await wait(180)
    const image = await win.webContents.capturePage(undefined, {stayHidden:true, stayAwake:true})
    assert.ok(!image.isEmpty())
    await writeFile(out(file + '.png'), image.toPNG())
  }
  app.on('browser-window-created', (_, win) => {
    win.webContents.on('console-message', e => { if (e.level === 'error') console.error(e.message) })
  })
  const key = (key: string, shiftKey = false, ctrlKey = false) => js(main,
    `window.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({
      key, shiftKey, ctrlKey, code: 'Key' + key.toUpperCase(), bubbles: true, cancelable: true
    })}))`)
  await main.loaded
  // 窗口贴右侧时自动选择左侧。负坐标的副屏也须将面板限制在所在工作区。
  for (const x of [0, -1920]) {
    const area = {x, y:0, width:1920, height:1040}
    const overlay = {x:x+1556, y:730, width:364, height:290}
    assert.equal(assetBounds(overlay, area).x, overlay.x - 350)
    assert.equal(assetBounds({...overlay, x}, area).x, x + 372)
  }
  await until(main, 'document.querySelector(".filename b")?.textContent.includes("示例")')
  assert.ok(!main.isVisible())
  await key('a')
  await key('A', true, true)
  await wait(100)
  assert.ok(!windows.has('assets'), 'A and Ctrl+Shift+A must not trigger Shift+A')
  await key('A', true)
  await until(main, 'document.querySelector("#assets").title.includes("Shift+A")')
  for (let i = 0; i < 120 && !windows.has('assets'); i++) await wait(50)
  const panel = windows.get('assets')
  assert.ok(panel)
  await panel.loaded
  await click(panel, '[data-sample=raven]')
  await until(main, 'document.querySelector(".filename b").textContent.includes("乌鸦")')
  await click(main, '#settings')
  await click(main, '#edit-shortcuts')
  await shot(main, 'shortcuts')
  await click(main, '[data-shortcut="assets"]')
  await key('s')
  assert.equal(await js(main,'document.querySelector(".shortcut-status").dataset.error'), 'true')
  await key('A', true, true)
  await click(main, '#shortcut-apply')
  await until(main, '!document.querySelector("dialog[open]") && document.querySelector("#assets").title.includes("Ctrl+Shift+A")')
  const config: unknown = JSON.parse(await readFile(out('preferences.json'), 'utf8'))
  assert.equal(readPreferences(config, []).shortcuts?.assets, 'Ctrl+Shift+A')
  // 重建页面后不依赖快捷键编辑器的内存草稿；主进程必须把刚保存的组合发回新页面。
  const reloaded = new Promise<void>(resolve => main.webContents.once('did-finish-load', () => resolve()))
  main.webContents.reload()
  await reloaded
  await until(main, 'document.querySelector("#assets").title.includes("Ctrl+Shift+A") && document.querySelector(".filename b").textContent.includes("探险箱")')
  panel.destroy()
  await key('A', true)
  await wait(120)
  assert.ok(!windows.has('assets'))
  await key('A', true, true)
  for (let i = 0; i < 120 && !windows.has('assets'); i++) await wait(50)
  const reopened = windows.get('assets')
  assert.ok(reopened)
  await reopened.loaded
  await click(reopened, '[data-sample=raven]')
  await until(main, 'document.querySelector(".filename b").textContent.includes("乌鸦")')
  await click(main, '#settings')
  await click(main, '#edit-shortcuts')
  await click(main, '#shortcut-defaults')
  await click(main, '#shortcut-apply')
  await until(main, 'document.querySelector("#assets").title.endsWith("(Shift+A)")')
  await key('s')
  for (let i = 0; i < 140 && !windows.has('showcase'); i++) await wait(50)
  const studio = windows.get('showcase')
  assert.ok(studio)
  await studio.loaded
  assert.ok(!studio.isVisible())
  const act = (selector: string) => click(studio, selector)
  const evaluate = (code: string) => js(studio, code)
  const change = (selector: string, value: string, event = 'change') =>
    evaluate(`(() => {
      const el = document.querySelector('${selector}')
      el.value = '${value}'
      el.dispatchEvent(new Event('${event}', { bubbles:true }))
    })()`)
  await until(studio, 'document.querySelector(".sc-name")?.textContent.includes("乌鸦") && !document.querySelector("#sc-export").disabled')
  await act('#sc-defaults')
  await until(studio, 'Number(document.querySelector("#sc-angle").value) > 1')
  await act('#sc-play')
  const angle = await evaluate('document.querySelector("#sc-angle").value')
  await wait(140)
  assert.equal(await evaluate('document.querySelector("#sc-angle").value'), angle)
  await change('#sc-angle', '0', 'input')
  await evaluate('document.querySelector("#sc-angle").focus()')
  const space = () => evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code:'Space',cancelable:true}))")
  await space()
  await until(studio, 'Number(document.querySelector("#sc-angle").value) > 1')
  await space()
  await change('#sc-angle', '0', 'input')
  await act('[data-bg=sunset]')
  await verifyRotation(main, studio)
  await click(main, '#gizmo')
  await shot(main, 'gizmo')
  await click(main, '#gizmo')
  await click(main, '#settings')
  await shot(main, 'feedback-settings')
  await click(main, '#settings')
  await act('#sc-gizmo')
  await shot(studio, 'showcase-gizmo')
  await act('#sc-gizmo')
  await verifyCopy(main)
  // 新建参考板用一份独立乌鸦验证编辑、提交和释放，避免只验证悬浮窗里的同一实例。
  await click(main, '#send')
  for (let i = 0; i < 120 && !windows.has('board'); i++) await wait(50)
  const board = windows.get('board')
  assert.ok(board && !board.isVisible())
  await board.loaded
  await until(board, 'document.querySelector(".rb-item.is-selected img")?.naturalWidth > 0')
  const before = await js(board, 'document.querySelector(".rb-item img").src')
  await click(board, '[data-action=edit]')
  await until(board, '!!document.querySelector(".edit-preview[open] #edit-gizmo")')
  await js(board, `['r','x','x','3','0'].forEach(key => window.dispatchEvent(new KeyboardEvent('keydown',{key,cancelable:true})))`)
  assert.equal(await js(board, 'document.querySelector(".rotation-readout").textContent'), '30°')
  await shot(board, 'board-rotation')
  await click(board, '.edit-preview .primary')
  await until(board, '!document.querySelector(".edit-preview") && document.querySelector(".rb-item img")?.naturalWidth > 0')
  assert.notEqual(await js(board, 'document.querySelector(".rb-item img").src'), before)
  assert.equal(await js(board, 'window.dispatchEvent(new KeyboardEvent("keydown",{key:"r", cancelable:true}))'), true)
  board.destroy()
  console.log('Board rotation and dialog cleanup passed')
  // 保存与内置预设相同的独立背景图。只读背景画布，不混合乌鸦、工具条和旋转环。
  const sky = await js<string>(studio, 'document.querySelector("#sc-bg").toDataURL("image/png")')
  await writeFile(out('sunset.png'), Buffer.from(sky.split(',')[1], 'base64'))
  // 模拟滚轮放大，让六秒样片同时检查构图和导出帧的取景一致性。
  await evaluate(`(() => {
    const model = document.querySelector('#sc-model')
    const bounds = model.getBoundingClientRect()
    model.dispatchEvent(new WheelEvent('wheel',{ deltaY:-142, clientX:bounds.left+bounds.width/2,
      clientY:bounds.top+bounds.height/2, cancelable:true }))
  })()`)
  await shot(studio, 'showcase')
  console.log('Shortcuts, model transfer, playback and pause passed')

  // 使用一张内存 PNG 检查适应及裁切。无真实文件选择器，无用户数据。
  await evaluate(`(async () => {
    const c = document.createElement('canvas')
    c.width = 96; c.height = 48
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#e55126'
    ctx.fillRect(0,0,96,48)
    const dt = new DataTransfer()
    dt.items.add(new File([await new Promise(resolve => c.toBlob(resolve))], 'test.png', {type:'image/png'}))
    window.dispatchEvent(new DragEvent('drop', {dataTransfer:dt}))
  })()`)
  await until(studio, 'document.querySelector("#sc-image span").textContent === "test.png" && !document.querySelector("#sc-export").disabled')
  const pixel = 'Array.from(document.querySelector("#sc-bg").getContext("2d").getImageData(1,1,1,1).data)'
  assert.deepEqual(await evaluate(pixel), [229,81,38,255])
  await act('[data-fit=contain]')
  assert.deepEqual(await evaluate(pixel), [105,148,145,255])
  await act('[data-shape=tall]')
  await act('[data-dir="-1"]')
  const originalBounds = studio.getBounds()
  studio.setBounds({...originalBounds,width:760,height:540})
  main.setBounds({...main.getBounds(),width:364,height:290})
  const checks: [RavenWindow, string][] = [
    [studio, '.sc-top,.sc-inspector,.sc-player,.sc-save,.sc-selects,.sc-row'],
    [main, '.titlebar,.actions,.tools']
  ]
  for (const lang of ['ja','en','ko','es','ru','zh']) {
    await change('#language', lang)
    await until(studio, `document.documentElement.lang.startsWith('${lang}')`)
    for (const [win, selector] of checks) {
      const overflows: unknown = await js(win, `Array.from(document.querySelectorAll('${selector}'))
        .filter(el => el.scrollWidth > el.clientWidth+1 || el.getBoundingClientRect().right>innerWidth+1)
        .map(el=>[el.className,el.scrollWidth,el.clientWidth])`)
      assert.deepEqual(overflows, [], lang)
    }
  }
  studio.setBounds(originalBounds)
  await act('[data-dir="1"]')
  await act('[data-shape=square]')
  await act('[data-bg=sunset]')

  let cancelDialog = true
  dialog.showSaveDialog = async (...args: [SaveDialogOptions] | [BaseWindow, SaveDialogOptions]) => {
    const opts = args.length === 1 ? args[0] : args[1]
    const file = opts.defaultPath
    assert.ok(file === 'ref-raven.gif' || file === 'ref-raven.mp4' || file === 'ref-raven-frame.png')
    assert.deepEqual(opts.filters?.[0].extensions, [file.slice(-3)])
    return {canceled:cancelDialog, filePath:out(file)}
  }
  const finished = () => until(studio, '!document.querySelector("#sc-export").disabled', 65000)
  await act('#sc-export')
  await finished()
  cancelDialog = false
  const previous = Buffer.from('preserve me')
  await writeFile(out('ref-raven.gif'), previous)
  await act('#sc-export')
  await until(studio, 'document.querySelector("progress").value > 0 || !document.querySelector("#sc-export").disabled')
  await act('#sc-cancel')
  await finished()
  assert.deepEqual(await readFile(out('ref-raven.gif')), previous)
  assert.ok(!(await readdir(app.getPath('userData'))).some(file => file.endsWith('.tmp')))
  console.log('Background, six locales, cancelled save and rollback passed')
  for (const format of ['gif','mp4']) {
    await act('[data-format=' + format + ']')
    await act('#sc-export')
    await finished()
    const status = await evaluate('document.querySelector("#toast").textContent')
    assert.equal(status, '已导出 ' + format.toUpperCase())
    const file = await readFile(out('ref-raven.' + format))
    assert.ok(file.length > 5000)
    if (format === 'gif') {
      assert.equal(file.subarray(0,6).toString(), 'GIF89a')
      assert.ok(file.includes('NETSCAPE2.0'))
      assert.equal(file.at(-1), 0x3b)
    } else {
      assert.equal(file.subarray(4,8).toString(), 'ftyp')
      assert.ok(file.includes('avc1') && file.includes('moov') && file.includes('mdat'))
    }
    console.log(format, file.length)
  }
  assert.equal(await evaluate('document.querySelector("#sc-angle").value'), '0')
  await act('#sc-png')
  await finished()
  const still = nativeImage.createFromBuffer(await readFile(out('ref-raven-frame.png')))
  assert.deepEqual(still.getSize(), {width:1080,height:1080})
  assert.equal(still.toBitmap()[3], 255)
  assert.equal(await evaluate('document.querySelector("#toast").textContent'), '已导出 PNG')
  // 从普通 OBJ 文件切入同一窗口，验证不依赖内置示例或默认尺寸。使用已有的自定义
  // 背景输出反向的竖屏短片，确保真实文件、帧率与时长变更均能进入编码路径。
  await js(main, `(() => {
    const obj = "v 0 1 0\\nv -1 -1 0\\nv 1 -1 0\\nv 0 -1 1\\nf 1 2 3\\nf 1 4 2\\nf 1 3 4\\nf 2 4 3"
    const dt = new DataTransfer()
    dt.items.add(new File([obj], 'test.obj'))
    document.querySelector("#app").dispatchEvent(new DragEvent('drop', {bubbles:true,dataTransfer:dt}))
  })()`)
  await until(main, 'document.querySelector(".filename b").textContent.includes("test.obj")')
  await key('s')
  await until(studio, 'document.querySelector(".sc-name").textContent.includes("test.obj")')
  await act('#sc-play')
  await act('#sc-image')
  await act('[data-fit=cover]')
  await act('[data-dir="-1"]')
  await act('[data-shape=tall]')
  await change('#sc-size','720')
  await change('#sc-rate','24')
  await change('#sc-duration','3','input')
  dialog.showSaveDialog = async () => ({canceled:false, filePath:out('portrait.mp4')})
  await act('#sc-export')
  await finished()
  assert.ok((await readFile(out('portrait.mp4'))).includes('avc1'))
  await verifySettings(main, windows)
  assert.ok(Array.from(windows.values()).every(win => !win.isVisible()))
  clearTimeout(timer)
}

export = run
