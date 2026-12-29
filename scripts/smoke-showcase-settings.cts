import assert = require('node:assert/strict')
import { setTimeout as wait } from 'node:timers/promises'
import type { RavenWindow, WindowKind } from '../electron/bridge.js'

/** 紧接竖屏 MP4 导出运行。只使用已有的离屏窗口、内存 PNG 和测试用户目录，
 * 不打开任何系统对话框。重建展示窗口以排除沿用旧 DOM 和内存图片的情况。
 */
export = async function run(main: RavenWindow, windows: ReadonlyMap<WindowKind, RavenWindow>) {
  function current() {
    const win = windows.get('showcase')
    assert.ok(win && !win.isDestroyed() && !win.isVisible(), '展示窗口必须在离屏模式下运行')
    return win
  }
  let studio = current()
  const evaluate = (source: string): Promise<unknown> => studio.webContents.executeJavaScript(source, true)
  const click = (selector: string) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const change = (selector: string, value: number) => evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    input.value = '${value}'
    input.dispatchEvent(new Event('change', {bubbles: true}))
  })()`)

  async function until(check: () => boolean | Promise<unknown>, message: string) {
    const deadline = Date.now() + 15000
    while (!await check()) {
      if (Date.now() > deadline) throw new Error('等待超时：' + message)
      await wait(65)
    }
  }
  // 背景图解码、保存和移除均为异步操作。只等文件名出现可能读到尚未更新的画布。
  const ready = () => until(() => evaluate(`
    document.querySelector('.sc-name')?.textContent.includes('test.obj') &&
    document.querySelector('#sc-export')?.disabled === false`), '展示模型与背景就绪')
  const stored = `JSON.parse(localStorage.getItem('ref-raven.showcase.v1'))`
  async function reopen(background: 'image' | 'sunset') {
    await ready()
    await until(() => evaluate(`${stored}?.backdrop === '${background}'`), '背景设置落盘')
    const previous = studio
    await click('#close').catch(error => {
      // 关闭命令可能在 executeJavaScript 的返回值送达前就已销毁旧页面。
      if (!previous.isDestroyed()) throw error
    })
    await until(() => previous.isDestroyed() && !windows.has('showcase'), '旧展示窗口销毁')
    await main.webContents.executeJavaScript('document.querySelector("#showcase").click()', true)
    await until(() => windows.has('showcase'), '从悬浮窗重新打开展示窗口')
    studio = current()
    assert.notEqual(studio, previous)
    await studio.loaded
    await ready()
  }

  const controls = () => evaluate(`(() => {
    const active = key => document.querySelector('[data-' + key + '][aria-pressed="true"]')?.dataset[key]
    return [active('format'), Number(document.querySelector('#sc-size').value),
      Number(document.querySelector('#sc-rate').value), active('shape'), Number(active('dir')),
      Number(document.querySelector('#sc-duration').value)]
  })()`)
  const portrait = ['mp4', 720, 24, 'tall', -1, 3]
  const gif = ['gif', 960, 12, 'tall', -1, 3]
  const imageName = 'document.querySelector("#sc-image span").textContent'
  const background = () => evaluate(`document.querySelector('[data-bg][aria-pressed="true"]')?.dataset.bg`)

  await ready()
  assert.deepEqual(await controls(), portrait)
  await click('[data-axis=z]')
  await click('[data-format=gif]')
  await change('#sc-size', 960)
  await change('#sc-rate', 12)
  await click('[data-fit=contain]')
  assert.deepEqual(await controls(), gif)
  await click('[data-format=mp4]')
  assert.deepEqual(await controls(), portrait)
  await until(() => evaluate(`(() => {
    const saved = ${stored}
    return saved?.format === 'mp4' && saved.fit === 'contain' &&
      saved.options.gif.size === 960 && saved.options.gif.fps === 12
  })()`), '分别保存 GIF、MP4 参数与适应方式')

  await reopen('image')
  assert.equal(await evaluate("document.querySelector('[data-axis=z]').ariaPressed"), 'true')
  assert.deepEqual(await controls(), portrait)
  assert.equal(await evaluate(imageName), 'test.png')
  assert.ok(await evaluate(`document.querySelector('#sc-image').ariaPressed === 'true' &&
    !document.querySelector('#sc-fit').hidden &&
    document.querySelector('[data-fit=contain]').ariaPressed === 'true'`))
  // 背景与 WebGL 分层，直接读取背景像素不受转台角度、显卡抗锯齿或系统缩放影响。
  // 2:1 橙色测试图在竖屏的适应模式下应居中，角落露出默认的青灰色底。
  assert.deepEqual(await evaluate(`(() => {
    const canvas = document.querySelector('#sc-bg')
    const ctx = canvas.getContext('2d')
    const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data)
    return [pixel(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)), pixel(1, 1)]
  })()`), [[229, 81, 38, 255], [105, 148, 145, 255]])
  await click('[data-format=gif]')
  assert.deepEqual(await controls(), gif)
  await click('[data-format=mp4]')

  await click('#sc-present')
  await until(() => evaluate('!!document.querySelector("#app.presenting")'), '进入展示模式')
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Escape', code: 'Escape', bubbles: true, cancelable: true
  }))`)
  await until(() => evaluate('!document.querySelector("#app.presenting")'), 'Esc 退出展示模式')
  assert.deepEqual(await controls(), portrait)

  await click('#sc-forget')
  await ready()
  assert.equal(await background(), 'studio')
  assert.notEqual(await evaluate(imageName), 'test.png')
  await click('[data-bg=sunset]')
  await reopen('sunset')
  assert.equal(await background(), 'sunset')
  assert.notEqual(await evaluate(imageName), 'test.png')
  assert.deepEqual(await controls(), portrait)

  await click('#sc-defaults')
  await ready()
  assert.equal(await evaluate("document.querySelector('[data-axis=y]').ariaPressed"), 'true')
  assert.deepEqual(await controls(), ['gif', 480, 15, 'square', 1, 6])
  assert.equal(await background(), 'studio')
  assert.ok(Array.from(windows.values()).every(win => !win.isVisible()))
  console.log('Showcase settings, custom background, presentation mode and defaults passed')
}
