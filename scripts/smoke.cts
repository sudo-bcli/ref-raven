import { app, nativeImage, dialog, type BaseWindow, type BrowserWindow, type SaveDialogOptions } from 'electron'
import { writeFile, readFile } from 'node:fs/promises'
import assert = require('node:assert/strict')
import path = require('node:path')
import smokeDisk = require('./smoke-disk.cjs')
import smokeHistory = require('./smoke-history.cjs')
import smokeLanguage = require('./smoke-language.cjs')
import smokeAssets = require('./smoke-assets.cjs')
import smokeSite = require('./smoke-site.cjs')
import type { RavenWindow, WindowKind } from '../electron/bridge.js'
import type { SmokeTools } from './smoke-tools.cjs'

interface SmokeContext {
  main: RavenWindow
  windows: ReadonlyMap<WindowKind, RavenWindow>
  unlock(): void
  isLocked(): boolean
}

const delay: SmokeTools['delay'] = ms => new Promise(resolve => setTimeout(resolve, ms))

// 由主进程在 --smoke-test 模式调用。覆盖实际 Electron 窗口、渲染结果和 IPC，
// 仅在独立测试目录写入样例。正式应用不会引入这里的对话框替身或页面脚本。
async function run({main, windows, unlock, isLocked}: SmokeContext) {
  const out: SmokeTools['out'] = name => path.join(app.getPath('userData'), name)
  const report = (win: BrowserWindow) => {
    win.webContents.on('console-message', details => {
      if (details.level !== 'info') console.log('renderer:', details.message)
    })
    win.webContents.on('render-process-gone', (_, details) => console.log(details))
  }
  report(main)
  app.on('browser-window-created', (_, win) => report(win))
  // 这里的脚本均由测试自身提供。等待页面状态真正改变，再执行后续操作，
  // 避免机器性能和 WebGL 初始化耗时导致依靠固定延时的断言不稳定。
  const js: SmokeTools['js'] = (win, source) => win.webContents.executeJavaScript(source, true)
  const click: SmokeTools['click'] = (win, selector) => js<void>(win, `document.querySelector(${JSON.stringify(selector)}).click()`)
  const until: SmokeTools['until'] = async (win, source, ms = 12000) => {
    const start = Date.now()
    while (!await js(win, source)) {
      if (Date.now() - start > ms) {
        console.error(await js(win, 'document.body.innerText'))
        throw new Error('Timeout waiting for ' + source)
      }
      await delay(120)
    }
  }
  async function shot(win: BrowserWindow, filename: string) {
    await delay(320)
    const image = await win.webContents.capturePage()
    await writeFile(out(filename + '.png'), image.toPNG())
  }
  const fail = setTimeout(() => {console.error('Smoke timeout'); app.exit(1)}, 110000)
  await main.loaded
  await until(main, 'document.querySelector(".filename b")?.textContent.includes("示例")')
  console.log('loaded', main.getBounds(), await js(main, 'fetch(location.href).then(r=>r.ok).catch(e=>e.message)'))
  await shot(main, 'overlay')
  const start = main.getBounds()
  main.setBounds({...start,width:364,height:290})
  await shot(main, 'small')
  console.log('resized', main.getBounds())
  assert.equal(main.getBounds().width, 364)
  main.setBounds(start)
  await delay(250)
  const compass = () => js<string>(main, 'document.querySelector("#axes").toDataURL()')
  const original = await compass()
  // Electron 不会自动把 mouseDown 的按下状态带入后续 mouseMove。
  // 漏传 leftbuttondown 时 Chromium 会在移动前丢失捕获，实际只测试了点击。
  const input: SmokeTools['input'] = (win, type, x, y, clickCount = 1) =>
    win.webContents.sendInputEvent({
      type, x, y, button: 'left', clickCount,
      modifiers: type === 'mouseMove' ? ['leftbuttondown'] : [],
    })
  input(main,'mouseDown',400,300)
  input(main,'mouseMove',520,385)
  input(main,'mouseUp',520,385)
  await delay(150)
  assert.ok(original !== await compass(), 'mouse drag rotates the model')
  await click(main, '#reset')
  assert.ok(original === await compass(), 'reset restores the original pose')
  await click(main, '#projection')
  await click(main, '#copy')
  await until(main, 'document.querySelector("#toast").textContent.includes("已复制")')
  // 原生对话框有带父窗口和不带父窗口两种调用形式，只接受预期测试文件名。
  dialog.showSaveDialog = async (...args: [SaveDialogOptions] | [BaseWindow, SaveDialogOptions]) => {
    const options = args.length === 1 ? args[0] : args[1]
    const name = options.defaultPath
    assert.ok(name === 'ref-raven.png' || name === '参考板.raven')
    return {filePath: out(name), canceled: false}
  }
  await click(main, '#save')
  await until(main, 'document.querySelector("#toast").textContent.includes("已保存")')
  const png = await readFile(out('ref-raven.png'))
  const raw = nativeImage.createFromBuffer(png)
  const pixels = raw.toBitmap()
  const {width, height} = raw.getSize()
  // 直接检查导出文件的透明通道。角落必须全透明，模型中心应随滑块同步变化。
  assert.equal(pixels[3], 0)
  assert.ok(pixels[(Math.floor(height/2)*width + Math.floor(width/2))*4+3] > 240)
  console.log('alpha PNG', width, height)
  const opacity = (value: number) => js<void>(main, `(() => {
    const slider = document.querySelector('#opacity')
    slider.value = ${value}
    slider.dispatchEvent(new Event('input'))
    document.querySelector('#toast').textContent = ''
  })()`)
  await opacity(40)
  await click(main, '#save')
  await until(main, 'document.querySelector("#toast").textContent.includes("已保存")')
  const faded = nativeImage.createFromBuffer(await readFile(out('ref-raven.png'))).toBitmap()
  assert.ok(Math.abs(faded[(Math.floor(height/2)*width + Math.floor(width/2))*4+3] - 102) < 2)
  await opacity(100)
  // 描图期间始终置顶并透传输入，退出后恢复之前的图钉状态。
  await click(main, '#lock')
  await until(main, 'document.querySelector(".tracing") !== null')
  await delay(200)
  console.log('tracing, on top, focusable, focused:',isLocked(), main.isAlwaysOnTop(), main.isFocusable(),main.isFocused())
  assert.ok(isLocked() && main.isAlwaysOnTop() && !main.isFocusable())
  await shot(main, 'tracing')
  unlock()
  assert.ok(!isLocked() && main.isFocusable())
  await click(main, '#pin')
  await delay(120)
  assert.ok(main.isAlwaysOnTop())
  for (const pinned of [true, false]) {
    if (!pinned) await click(main, '#pin')
    await delay(140)
    await click(main, '#lock')
    await until(main, 'document.querySelector(".tracing") !== null')
    await delay(200)
    assert.ok(isLocked() && main.isVisible() && main.isAlwaysOnTop() && !main.isFocusable())
    unlock()
    await delay(200)
    assert.equal(main.isAlwaysOnTop(), pinned)
    assert.ok(!isLocked() && main.isFocusable())
  }
  await click(main, '#send')
  await delay(800)
  const board = windows.get('board')
  assert.ok(board)
  await board.loaded
  await until(board, 'document.querySelector(".rb-item img")?.naturalWidth > 0')
  await shot(board, 'board')
  await smokeLanguage({board, main, js, click, until, delay})
  await smokeHistory({board, js, click, until, input, delay})
  const {x, y} = await js<{x: number, y: number}>(board, `(() => {
    const b = document.querySelector('.rb-item').getBoundingClientRect()
    return {x:Math.round(b.x+b.width/2), y:Math.round(b.y+b.height/2)}
  })()`)
  for (const count of [1,2]) {
    input(board, 'mouseDown', x, y, count)
    input(board, 'mouseUp', x, y, count)
  }
  await until(board, '!!document.querySelector("dialog[open]")', 4000)
  await shot(board, 'edit')
  // 旋转后应用，分别验证旧、新预览都能通过历史恢复。对已经销毁的预览 URL，
  // 即使 img.src 字符串相同也无法解码，所以还要等待 naturalWidth 大于零。
  const preview = () => js<string>(board, 'document.querySelector(".rb-item img").src')
  const beforeEdit = await preview()
  input(board, 'mouseDown', x, y)
  input(board, 'mouseMove', x + 36, y + 24)
  input(board, 'mouseUp', x + 36, y + 24)
  await click(board, 'dialog .primary')
  await until(board, '!document.querySelector("dialog")')
  const afterEdit = await preview()
  assert.notEqual(afterEdit, beforeEdit)
  for (const [command, expected] of [['undo', beforeEdit], ['redo', afterEdit]]) {
    await click(board, `[data-action=${command}]`)
    await until(board, 'document.querySelector(".rb-item.is-selected img")?.naturalWidth > 0')
    assert.equal(await preview(), expected)
  }
  await click(board, '[data-action=send]')
  await until(main, '!document.querySelector("#projection").hidden && document.querySelector("#projection").ariaPressed === "true"')
  console.log('paired windows and edit dialog OK')
  // 通过真实的 drop 监听器验证多项素材分组、模型与图片互传，以及工程回读。
  const drop = (win: BrowserWindow, files: string) => js<void>(win, `(() => {
    const dt = new DataTransfer()
    for(const file of [${files}]) dt.items.add(file)
    document.querySelector('#app').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}))
  })()`)
  const imageFile = `new File([Uint8Array.from(atob('${png.toString('base64')}'), c => c.charCodeAt(0))], '参考图.png', {type:'image/png'})`
  await drop(board, imageFile)
  await until(board, 'document.querySelectorAll(".rb-item").length === 2')
  // 一次整理涉及多张卡片。撤销必须恢复每张卡片的坐标、顺序和原选择。
  const layout = () => js<string[]>(board, 'Array.from(document.querySelectorAll(".rb-item"), el => el.style.cssText)')
  const mixed = await layout()
  await click(board, '[data-action=arrange]')
  assert.notDeepEqual(await layout(), mixed)
  await click(board, '[data-action=undo]')
  assert.deepEqual(await layout(), mixed)
  assert.equal(await js(board, 'document.querySelector(".rb-item.is-selected img")?.alt'), '参考图.png')
  await shot(board, 'mixed')
  await click(board, '[data-action=send]')
  await until(main, 'document.querySelector(".filename b").textContent === "参考图.png"')
  await shot(main, 'image')
  await js(board, 'document.querySelector("#toast").textContent = ""')
  await click(board,'[data-action=save]')
  await until(board, 'document.querySelector("#toast").textContent.includes("已保存")')
  const archive = await readFile(out('参考板.raven'))
  await drop(board, `new File([Uint8Array.from(atob('${archive.toString('base64')}'), c => c.charCodeAt(0))], 'test.raven')`)
  await until(board, 'document.querySelectorAll(".rb-item img").length === 2 && document.querySelector(".rb-selection").hidden && document.querySelector(".rb-progress").hidden')
  await smokeDisk({board, js, click, until, out})
  await drop(main, 'new File(["v 0 0 0\\nv 1 0 0\\nv 0 1 0\\nf 1 2 3\\n"],"sample.obj")')
  await until(main, 'document.querySelector(".filename b").textContent === "sample.obj"')
  await click(main, '#send')
  await until(board, 'document.querySelectorAll(".rb-item").length === 3')
  await shot(board, 'reopened')
  await drop(main, imageFile + ',' + imageFile)
  await until(board, 'document.querySelectorAll(".rb-item").length === 5')
  await click(board, '[data-action=undo]')
  assert.equal(await js(board, 'document.querySelectorAll(".rb-item").length'), 3)
  await click(board, '[data-action=redo]')
  await until(board, 'document.querySelectorAll(".rb-item").length === 5')
  console.log('drop, board save and reopen OK')
  await smokeAssets({main, board, windows, js, click, until, delay, out})
  // 打开资产窗口后进入描图，右侧窗口也要退出输入区域，解除描图时恢复。
  const panel = windows.get('assets')
  assert.ok(panel && panel.isVisible())
  await click(main, '#lock')
  await until(main, '!!document.querySelector(".tracing")')
  assert.equal(panel.isVisible(), false)
  unlock()
  await until(main, '!document.querySelector(".tracing")')
  assert.equal(panel.isVisible(), true)
  await smokeSite()
  clearTimeout(fail)
}

export = run
