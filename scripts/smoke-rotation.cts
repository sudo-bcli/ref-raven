import assert = require('node:assert/strict')
import { setTimeout as wait } from 'node:timers/promises'
import type { RavenWindow } from '../electron/bridge.js'

/** 两个窗口都已载入乌鸦，展示窗口已暂停在零度。只向各自的页面派发事件，
 * 不请求系统焦点，也不需要真实键盘、鼠标或可见的桌面。
 */
export = async function run(main: RavenWindow, studio: RavenWindow) {
  assert.ok(!main.isVisible() && !studio.isVisible(), '旋转测试只能在离屏窗口中运行')
  const js = <T = unknown,>(win: RavenWindow, source: string) =>
    win.webContents.executeJavaScript(source, true) as Promise<T>
  const click = (win: RavenWindow, selector: string) =>
    js(win, `document.querySelector(${JSON.stringify(selector)}).click()`)
  const hidden = (win: RavenWindow) => js<boolean>(win, "document.querySelector('.rotation-gizmo').hidden")

  async function toggle(win: RavenWindow, show: boolean) {
    const visible = !await hidden(win)
    if (visible !== show) await click(win, win === main ? '#gizmo' : '#sc-gizmo')
    assert.equal(await hidden(win), !show, '旋转环开关状态错误')
    if (!show) return
    // 覆盖层从 hidden 恢复后，布局与 Canvas 重绘可能在下一帧完成。
    // 缩小画布读取透明度，避免空白画布只凭尺寸通过测试。
    const ready = `(() => {
      const rings = document.querySelector('canvas.rotation-rings')
      if (!rings?.clientWidth || !rings.clientHeight || !rings.width || !rings.height) return false
      const sample = document.createElement('canvas')
      sample.width = sample.height = 96
      const ctx = sample.getContext('2d')
      ctx.drawImage(rings, 0, 0, 96, 96)
      return ctx.getImageData(0, 0, 96, 96).data.some((value, i) => i % 4 === 3 && value > 0)
    })()`
    const end = Date.now() + 5000
    while (!await js(win, ready)) {
      if (Date.now() > end) throw new Error('旋转环没有绘制到覆盖层')
      await wait(50)
    }
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(await js(win, `document.querySelector('button[data-rotate=${axis}]')?.clientWidth > 0`),
        `缺少 ${axis.toUpperCase()} 轴按钮`)
    }
  }

  // 同步送入完整的按键序列，既提供物理键码，也提供不受键盘布局影响的测试字符。
  const keys = (...sequence: string[]) => js(main, `(() => {
    for (const key of ${JSON.stringify(sequence)}) {
      const code = key.length > 1 ? key : /[0-9]/.test(key) ? 'Digit' + key : 'Key' + key.toUpperCase()
      document.body.dispatchEvent(new KeyboardEvent('keydown', {key, code, bubbles: true, cancelable: true}))
    }
  })()`)
  const compass = () => js<string>(main, "document.querySelector('#axes').toDataURL()")
  const original = await compass()
  assert.ok(await hidden(main) && await hidden(studio), '旋转环应默认关闭')
  await toggle(main, true)
  assert.ok(await compass() === original, '打开旋转环不应改变朝向')
  await keys('r', 'x', '9', '0')
  assert.ok(await js(main, "document.querySelector('.rotation-readout').textContent.includes('90')"),
    '输入角度未显示在读数中')
  assert.ok(await compass() !== original, '角度预览没有更新坐标球')
  await keys('Escape')
  assert.ok(await compass() === original, 'Esc 未恢复操作前的朝向')

  // 只比较同一窗口的坐标球，避开不同显卡或字体造成的跨机器像素差异。
  const poses = new Set([original])
  for (const axis of ['x', 'y', 'z']) {
    await keys('r', axis, '9', '0', 'Enter')
    const pose = await compass()
    assert.ok(!poses.has(pose), `${axis.toUpperCase()} 轴旋转未生效或与其他轴重复`)
    poses.add(pose)
    await click(main, '#reset')
    assert.ok(await compass() === original, '重置没有恢复坐标球')
  }
  await toggle(main, false)

  // 在按键临时唤起的世界坐标系里，Y 环是穿过中心的绿色水平线。
  // 按下、平移和松开都发送给实际画布，确保环优先于 Viewer 的自由旋转。
  const drag = (end: 'pointerup' | 'pointercancel') => js(main, `(() => {
    const stage = document.querySelector('#stage')
    const ring = document.querySelector('.rotation-rings')
    const centerX = ring.clientWidth / 2, centerY = ring.clientHeight / 2
    const send = (type, dx, buttons) => stage.dispatchEvent(new PointerEvent(type, {
      pointerId: 17, button: 0, buttons, bubbles: true, cancelable: true, ctrlKey: true,
      clientX: centerX + dx, clientY: centerY
    }))
    send('pointerdown', 45, 1)
    const dx = Math.min(ring.clientWidth * 0.35, ring.clientHeight * 0.33, ring.clientHeight / 2 - 84)
    send('pointermove', 45 + dx * 0.26, 1)
    const axis = document.querySelector('[data-rotate][aria-pressed=true]')?.dataset.rotate
    const angle = document.querySelector('.rotation-readout').textContent
    send('${end}', 45 + dx * 0.26, 0)
    return [axis, angle, stage.classList.contains('moving')]
  })()`)
  await keys('r')
  assert.deepEqual(await drag('pointercancel'), ['y', '15°', false])
  assert.ok(await compass() === original && await hidden(main), '中断拖环应回滚')
  await keys('r')
  assert.deepEqual(await drag('pointerup'), ['y', '15°', false])
  const worldY = await compass()
  assert.ok(worldY !== original && await hidden(main), '释放指针应提交角度')
  await click(main, '#reset')
  await keys('r','y','1','5','Enter')
  assert.ok(await compass() === worldY, '拖动和键盘输入同一角度时画面应相同')
  await click(main, '#reset')
  await keys('r','y','y','1','5','Enter')
  assert.ok(await compass() !== worldY, '乌鸦有建模倾角，局部 Y 与世界 Y 应不同')
  await click(main, '#reset')

  // WebGL 预览未开启 preserveDrawingBuffer。必须在同一个任务内通过滑块
  // 绘制并采样，否则浏览器提交帧后可能清空缓冲区。仅读模型层轮廓，排除背景与控件。
  const silhouette = (angle: number) => js<string>(studio, `(() => {
    const slider = document.querySelector('#sc-angle')
    slider.valueAsNumber = ${angle}
    slider.dispatchEvent(new Event('input', {bubbles: true}))
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')
    ctx.drawImage(document.querySelector('#sc-model'), 0, 0, 64, 64)
    const pixels = ctx.getImageData(0, 0, 64, 64).data
    return Array.from({length: 64 * 64}, (_, i) => pixels[i * 4 + 3] > 127 ? '1' : '0').join('')
  })()`)
  const checkStudio = async (axis: string) => {
    assert.deepEqual(await js(studio, `(() => {
      const saved = JSON.parse(localStorage.getItem('ref-raven.showcase.v1'))
      return [saved?.axis, saved?.backdrop, document.querySelector('[data-axis][aria-pressed="true"]')?.dataset.axis,
        document.querySelector('#sc-angle').valueAsNumber, document.querySelector('#sc-play').dataset.title]
    })()`), [axis, 'sunset', axis, 0, 'play'], '转台轴、背景、角度或播放状态有误')
  }
  await checkStudio('y')
  const start = await silhouette(0)
  assert.ok(start.includes('1') && start.includes('0'), '未能读取乌鸦轮廓')
  await toggle(studio, true)
  await toggle(studio, false)
  await checkStudio('y')
  assert.ok(await silhouette(0) === start, '显示旋转环不应更改转台起始姿态')

  // 每次先回零再切换轴，防止上一次的 90° 变成下一条轴的起点。
  // 最后测试默认 Y 轴，使后续的导出用例沿用原本的落日背景、旋转轴和暂停状态。
  const frames = new Set([start])
  for (const axis of ['x', 'z', 'y']) {
    await click(studio, `[data-axis=${axis}]`)
    await checkStudio(axis)
    const frame = await silhouette(90)
    assert.ok(frame.includes('1') && !frames.has(frame), `转台 ${axis.toUpperCase()} 轴没有独立的旋转效果`)
    frames.add(frame)
    assert.ok(await silhouette(0) === start, '转台回零后姿态发生漂移')
  }
  await checkStudio('y')
  assert.ok(await hidden(main) && await hidden(studio), '旋转环未收起')
  console.log('Rotation rings, keyboard constraints, cancellation and three turntable axes passed')
}
