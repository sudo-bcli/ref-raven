import assert = require('node:assert/strict')
import type { BrowserWindow } from 'electron'
import type { Navigation } from '../shared/preferences.js'
import type { SmokeTools } from './smoke-tools.cjs'

type NavigationTools = Pick<SmokeTools, 'js' | 'click' | 'until'> & { main: BrowserWindow }
type Drag = [button: 'left' | 'middle' | 'right', modifiers: ('shift' | 'ctrl' | 'alt')[]]
type Gesture = 'orbit' | 'pan' | 'zoom'
interface Frame { axes: string, width: number, x: number, y: number }

// 独立列出期望手势，不能直接调用渲染层的 dragAction，否则按键映射错误时也会通过。
// 同一个中键在不同预设下分别旋转或平移，缩放也要同时检验方向和修饰键。
const bindings: Record<Navigation, Record<Gesture, Drag>> = {
  blender: {orbit: ['middle', []], pan: ['middle', ['shift']], zoom: ['middle', ['ctrl']]},
  maya: {orbit: ['left', ['alt']], pan: ['middle', ['alt']], zoom: ['right', ['alt']]},
  max: {orbit: ['middle', ['alt']], pan: ['middle', []], zoom: ['middle', ['ctrl', 'alt']]},
}

async function smokeNavigation({ main, js, click, until }: NavigationTools, mode: Navigation) {
  main.focus()
  await until(main, 'document.hasFocus()')
  // 窗口被参考板遮挡时，innerWidth 已经更新，WebGL 画布仍有可能在用旧尺寸。
  // 等 resize 处理完再比较构图，否则首次拖动会叠加窗口缩小带来的投影变化。
  await until(main, `Math.abs(document.querySelector('#stage').width - innerWidth * devicePixelRatio) <= 1 &&
    Math.abs(document.querySelector('#stage').height - innerHeight * devicePixelRatio) <= 1`)
  const {x, y, menu, hint} = await js<{x: number, y: number, menu: boolean, hint: boolean}>(main, `({
    x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2),
    menu: !document.querySelector('.display-menu').hidden,
    hint: document.querySelector('.hint').hidden
  })`)
  if (menu) await click(main, '#settings')

  // WebGL 默认在合成后清除绘图缓冲区。用光照滑块的当前值触发一次同步重绘，
  // 在同一任务内读取透明像素，避免截图混入工具栏、下方程序或系统显示缩放。
  const frame = () => js<Frame>(main, `(() => {
    const source = document.querySelector('#stage')
    const canvas = document.createElement('canvas')
    canvas.width = innerWidth
    canvas.height = innerHeight
    const ctx = canvas.getContext('2d')
    document.querySelector('#light').dispatchEvent(new Event('input'))
    ctx.drawImage(source, 0, 0, innerWidth, innerHeight)
    const data = ctx.getImageData(0, 0, innerWidth, innerHeight).data
    let left = innerWidth, top = innerHeight, right = -1, bottom = -1
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 128) continue
      const index = (i - 3) / 4
      const x = index % innerWidth, y = Math.floor(index / innerWidth)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    return {
      axes: document.querySelector('#axes').toDataURL(),
      width: right - left + 1, x: (left + right) / 2, y: (top + bottom) / 2
    }
  })()`)

  async function drag([button, modifiers]: Drag, dx: number, dy: number) {
    // 等待真实指针捕获被释放，避免在 Chromium 尚未处理输入时就读取上一个画面。
    await js(main, `(() => {
      const stage = document.querySelector('#stage')
      delete stage.dataset.released
      stage.addEventListener('lostpointercapture', () => { stage.dataset.released = 'yes' }, {once: true})
    })()`)
    const pressed = {left: 'leftbuttondown', middle: 'middlebuttondown', right: 'rightbuttondown'} as const
    const start = {button, modifiers, x, y, clickCount: 1}
    const end = {...start, x: x + dx, y: y + dy}
    main.webContents.sendInputEvent({...start, type: 'mouseDown'})
    main.webContents.sendInputEvent({...end, type: 'mouseMove', modifiers: [...modifiers, pressed[button]]})
    main.webContents.sendInputEvent({...end, type: 'mouseUp'})
    await until(main, 'document.querySelector("#stage").dataset.released === "yes"', 3500)
  }

  try {
    for (const gesture of ['orbit', 'pan', 'zoom'] as const) {
      const [dx, dy] = gesture === 'zoom' ? [0, mode === 'maya' ? 24 : -24] : [32, 0]
      const before = await frame()
      assert.ok(before.width > 40, '示例箱子必须可见')
      // 每次从同一锚点反向拖回，保证投影、构图偏移和缩放不依赖重置按钮的默认值。
      await drag(bindings[mode][gesture], dx, dy)
      const after = await frame()
      await drag(bindings[mode][gesture], -dx, -dy)
      const restored = await frame()
      assert.ok(Math.abs(before.width - restored.width) <= 2 && Math.abs(before.x - restored.x) <= 2 &&
        Math.abs(before.y - restored.y) <= 2, `${mode} 的 ${gesture} 反向拖动后应恢复原构图`)
      if (gesture === 'orbit') {
        assert.ok(after.axes !== before.axes, `${mode} 旋转时坐标球应转动`)
      } else {
        assert.ok(after.axes === before.axes, `${mode} 的 ${gesture} 不应改变模型朝向`)
        if (gesture === 'pan') {
          assert.ok(Math.abs(after.x - before.x - dx) <= 2 && Math.abs(after.width - before.width) <= 2,
            `${mode} 平移应跟随指针且保持尺寸`)
        } else {
          assert.ok(after.width > before.width * 1.15, `${mode} 拖动缩放应放大模型`)
        }
      }
    }
  } finally {
    await js(main, `(() => {
      delete document.querySelector('#stage').dataset.released
      document.querySelector('.hint').hidden = ${hint}
    })()`)
    if (menu) await click(main, '#settings')
  }
}

export = smokeNavigation
