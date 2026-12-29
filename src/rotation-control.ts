import { MathUtils, Quaternion } from 'three'
import { onLanguageChange, t } from './i18n.ts'
import { rotationText as labels } from './locales/rotation.ts'
import { displayShortcut, onShortcutsChange, shortcutFromEvent } from './shortcuts.ts'
import { hitRing, paintRings, ringDelta, type Axis, type RingView } from './rotation-rings.ts'
import { rotationPose } from './rotation-pose.ts'
import type { Viewer } from './viewer.ts'
import './rotation-control.css'

interface Options {
  enabled?: () => boolean
  frame?: () => { x: number, y: number, orientation: Quaternion }
  target?: () => Quaternion
  parent?: () => Quaternion | undefined
  shortcut?: () => string
  begin?: () => void
  commit?: () => void
}

interface Edit {
  pose: ReturnType<typeof rotationPose>
  axis: Axis
  raw: number
  angle: number
  typed: string
  pointer?: number
}

const axes: Axis[] = ['x', 'y', 'z']
function consume(event: Event) {
  event.preventDefault()
  event.stopImmediatePropagation()
}

/**
 * 旋转环放在独立的透明画布上。它没有指针命中区，只有实际点到环的左键操作
 * 才在捕获阶段接管。其余手势继续走 Viewer 的 Blender、Maya、3ds Max 导航。
 * 参考板会反复打开编辑器，所有全局订阅都必须能随对话框一起释放。
 */
export function mountRotation(viewer: Viewer, button: HTMLElement, options: Options = {}) {
  const stage = viewer.canvas
  const root = document.createElement('div')
  root.className = 'rotation-gizmo'
  root.hidden = true
  root.innerHTML = `<canvas class="rotation-rings" aria-hidden="true"></canvas>
    <div class="rotation-hud" role="group">
      <button class="rotation-space" type="button"></button>
      <button data-rotate="x" type="button">X</button>
      <button data-rotate="y" type="button">Y</button>
      <button data-rotate="z" type="button">Z</button>
      <output class="rotation-readout"></output>
    </div>`
  stage.after(root)
  const rings = root.querySelector('canvas')!
  const ctx = rings.getContext('2d')!
  const hud = root.querySelector<HTMLElement>('.rotation-hud')!
  const space = root.querySelector<HTMLButtonElement>('.rotation-space')!
  const readout = root.querySelector('output')!
  const controls = root.querySelectorAll<HTMLButtonElement>('[data-rotate]')
  const lifetime = new AbortController()
  const capture = {capture: true, signal: lifetime.signal}
  const available = () => !!viewer.asset && !viewer.asset.image && (options.enabled?.() ?? true)
  const shortcut = () => options.shortcut?.() ?? 'R'

  // 图标开关控制常驻显示，按 R 则临时显示到本次操作结束。常驻环默认跟随模型，
  // 键盘按照 Blender 的顺序先用世界轴，再按一次同名轴键改用局部轴。
  let pinned = false, armed = false, local = true, preferredLocal = true
  let view: RingView | undefined, hover: Axis | undefined, edit: Edit | undefined
  let previous: {x: number, y: number} | undefined

  function frame() {
    if (options.frame) return options.frame()
    // 悬浮窗绕模型包围盒中心旋转。内置乌鸦、长矛自身有建模倾角，要把倾角
    // 计入局部轴方向，同时保留 pivot 作为姿态存储节点，保证工程能重放。
    const node = viewer.asset?.sample ? viewer.asset.object : viewer.pivot
    return {...viewer.projectOrigin(viewer.pivot), orientation: node.getWorldQuaternion(new Quaternion())}
  }

  function translate() {
    button.title = t(labels.toggle, {key: displayShortcut(shortcut())})
    button.setAttribute('aria-label', button.title)
    hud.setAttribute('aria-label', t(labels.title))
    space.title = t(labels.space)
    for (const control of controls) {
      control.title = t(labels.axis, {axis: control.textContent ?? ''})
      control.setAttribute('aria-label', control.title)
    }
    refresh()
  }

  function refresh() {
    const hidden = !(pinned || armed || edit) || !available()
    if (root.hidden !== hidden) {
      root.hidden = hidden
      button.setAttribute('aria-pressed', String(!hidden))
    }
    if (hidden) {
      if (!view) return
      view = undefined
      previous = undefined
      stage.classList.remove('rotation-hot')
      return
    }
    const w = root.clientWidth, h = root.clientHeight
    if (!w || !h) return
    // Canvas 绘图和鼠标命中均以 CSS 像素为单位，只在最终绘制时放大像素密度。
    const dpr = Math.min(2, devicePixelRatio)
    const width = Math.round(w * dpr), height = Math.round(h * dpr)
    if (rings.width !== width || rings.height !== height) {
      rings.width = width
      rings.height = height
    }
    const {x, y, orientation} = frame()
    const overlay = stage.id === 'stage'
    const radius = Math.max(24, Math.min(w * 0.35, h * (overlay ? 0.33 : 0.35), h / 2 - (overlay ? 84 : 26)))
    view = {cx: x * w, cy: y * h, radius, orientation: local ? orientation : new Quaternion()}
    ctx.setTransform(width / w, 0, 0, height / h, 0, 0)
    ctx.clearRect(0, 0, w, h)
    paintRings(ctx, view, edit?.axis, hover)
    stage.classList.toggle('rotation-hot', !!(edit || hover))
    space.textContent = t(local ? labels.local : labels.world)
    for (const control of controls) {
      control.setAttribute('aria-pressed', String(control.dataset.rotate === edit?.axis))
      control.classList.toggle('over', control.dataset.rotate === hover)
    }
    readout.hidden = !edit
    if (edit) {
      readout.textContent = (edit.typed || String(Math.round(edit.angle * 10) / 10)) + '°'
      readout.title = t(labels.axis, {axis: edit.axis.toUpperCase()})
    }
  }

  function finish(accept: boolean) {
    const current = edit
    edit = undefined
    armed = false
    hover = undefined
    local = preferredLocal
    if (current?.pointer !== undefined && stage.hasPointerCapture(current.pointer)) {
      stage.releasePointerCapture(current.pointer)
    }
    if (current && !accept) {
      current.pose.restore()
      viewer.draw()
    } else {
      if (current) options.commit?.()
      refresh()
    }
  }
  const cancel = () => finish(false)
  const confirm = () => finish(true)
  function hide() {
    pinned = false
    cancel()
  }

  function preview(snap = false) {
    if (!edit) return
    // 数字输入优先于鼠标，未输完的负号或小数点只改变读数，避免产生 NaN。
    const value = edit.typed ? Number(edit.typed) : snap ? Math.round(edit.raw / 15) * 15 : edit.raw
    edit.angle = Number.isFinite(value) ? value : 0
    edit.pose.apply(edit.axis, local, edit.angle)
    viewer.draw()
  }

  function constrain(axis: Axis, useLocal: boolean, pointer?: number) {
    local = useLocal
    hover = undefined
    if (edit) {
      edit.axis = axis
    } else {
      const target = options.target?.() ?? viewer.pivot.quaternion
      const pose = rotationPose(target, frame().orientation, options.parent?.())
      edit = {pose, axis, raw: 0, angle: 0, typed: '', pointer}
    }
    preview()
  }

  button.addEventListener('click', event => {
    event.stopPropagation()
    if (!root.hidden) return hide()
    if (!available()) return
    options.begin?.()
    pinned = true
    refresh()
  }, {signal: lifetime.signal})
  hud.onclick = event => {
    event.stopPropagation()
    if (!available() || !(event.target instanceof Element)) return
    if (event.target === space) {
      preferredLocal = local = !local
      if (edit) preview()
      else refresh()
      return
    }
    const axis = event.target.closest('button')?.dataset.rotate as Axis | undefined
    if (axis) constrain(axis, local)
  }

  window.addEventListener('keydown', event => {
    const target = event.target
    if (!available() || event.isComposing || event.defaultPrevented || stage.classList.contains('moving') ||
        document.querySelector('.shortcut-editor[open]') || target instanceof HTMLSelectElement ||
        (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox') ||
        (target instanceof HTMLElement && target.isContentEditable) || target instanceof HTMLTextAreaElement) return

    const key = shortcutFromEvent(event)
    if ((armed || edit || pinned) && event.key === 'Escape') {
      consume(event)
      if (armed || edit) cancel()
      else hide()
      return
    }
    if (edit?.pointer !== undefined) return
    if ((edit || armed) && event.key === 'Enter') {
      consume(event)
      confirm()
      return
    }
    if (edit || armed) {
      const axis = key?.toLowerCase() as Axis | undefined
      if (axis && axes.includes(axis)) {
        consume(event)
        if (!event.repeat) constrain(axis, edit?.axis === axis ? !local : false)
        return
      }
    }
    if (edit && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const char = event.key
      let value = edit.typed
      if (char === 'Backspace') value = value.slice(0, -1)
      else if (char === '-' || char === '+') value = value.startsWith('-') || char === '+' ? value.replace(/^-/, '') : '-' + value
      else if (char === '.' || char === ',') {
        if (!value.includes('.')) value += '.'
      } else if (/^\d$/.test(char)) {
        if (value.length < 9) value += char
      } else return
      consume(event)
      edit.typed = value
      edit.raw = 0
      preview()
      return
    }
    if (key === shortcut()) {
      consume(event)
      if (event.repeat) return
      cancel()
      options.begin?.()
      armed = true
      local = false
      refresh()
    }
  }, capture)

  const point = (e: PointerEvent) => {
    const rect = stage.getBoundingClientRect()
    return {x: e.clientX - rect.left, y: e.clientY - rect.top}
  }
  window.addEventListener('pointerdown', e => {
    if (!view || !available()) return
    if ((armed || edit) && e.button === 2) {
      consume(e)
      cancel()
      return
    }
    if (e.target !== stage) {
      if (e.target instanceof Node && !root.contains(e.target) && !button.contains(e.target) && (armed || edit)) confirm()
      return
    }
    if (edit) {
      consume(e)
      if (e.button === 0 && edit.pointer === undefined) confirm()
      return
    }
    const p = point(e)
    const axis = e.button === 0 && !e.altKey && hitRing(view, p.x, p.y)
    if (!axis) {
      if (armed) cancel()
      return
    }
    consume(e)
    previous = p
    // 浏览器只有在按下真实指针后才允许捕获。离屏合成事件仍能通过窗口监听器走完整流程。
    if (e.isTrusted) stage.setPointerCapture(e.pointerId)
    constrain(axis, local, e.pointerId)
  }, capture)
  window.addEventListener('pointermove', e => {
    if (!view || !available() || (edit?.pointer !== undefined && edit.pointer !== e.pointerId)) return
    const p = point(e)
    const from = previous ?? {x: p.x - e.movementX, y: p.y - e.movementY}
    previous = p
    if (edit) {
      if (edit.typed) return
      // 环拖动沿投影切线走，键盘锁轴可在画布任意位置左右移动。
      // 累计未吸附角度，松开 Ctrl 后仍能接着精细调整，不丢失小幅移动。
      const increment = edit.pointer === undefined ? (p.x - from.x - p.y + from.y) * 0.5
        : MathUtils.radToDeg(ringDelta(view, edit.axis, from, p))
      edit.raw += increment * (e.shiftKey ? 0.1 : 1)
      preview(e.ctrlKey)
    } else {
      const next = e.target === stage && !e.buttons ? hitRing(view, p.x, p.y) : undefined
      if (next === hover) return
      hover = next
      refresh()
    }
  }, capture)
  window.addEventListener('pointerup', e => {
    if (edit?.pointer === e.pointerId) {
      consume(e)
      confirm()
    }
  }, capture)
  // 连续两次短拖也可能生成 dblclick。只在环上拦截，空白处和未启用环时仍双击复位。
  stage.addEventListener('dblclick', event => {
    if (!view) return
    const rect = stage.getBoundingClientRect()
    if (hitRing(view, event.clientX - rect.left, event.clientY - rect.top)) consume(event)
  }, capture)
  function interrupted(event: PointerEvent) {
    if (edit?.pointer === event.pointerId) cancel()
  }
  stage.addEventListener('lostpointercapture', interrupted, capture)
  window.addEventListener('pointercancel', interrupted, capture)
  window.addEventListener('blur', () => {
    previous = undefined
    if (edit || armed) cancel()
  }, {signal: lifetime.signal})

  const observer = new ResizeObserver(refresh)
  observer.observe(stage)
  const off = [viewer.onDraw(refresh), onLanguageChange(translate), onShortcutsChange(translate)]
  translate()
  return {hide, cancel, confirm, refresh, dispose() {
    hide()
    lifetime.abort()
    observer.disconnect()
    for (const release of off) release()
    root.remove()
  }}
}
