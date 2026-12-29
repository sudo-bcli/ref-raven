import { Vector3, Quaternion } from 'three'
import {
  Box, CircleHelp, Clapperboard, Contrast, Copy, Cuboid, Download, FolderOpen,
  GripHorizontal, Image, LayoutGrid, LibraryBig, Lock, Minus, Move, Orbit, Pin,
  Rotate3d, RotateCw, Scan, SlidersHorizontal, SquarePlus, X, createElement, type IconNode
} from 'lucide'
import { Viewer } from './viewer.ts'
import { mountRotation } from './rotation-control.ts'
import { rotationText } from './locales/rotation.ts'
import { mountCopyFeedback } from './copy-feedback.ts'
import './copy-feedback.css'
import { saveBlob } from './document.ts'
import { errorMessage, queryWithin } from './ui.ts'
import { currentShortcuts, displayShortcut, onShortcutsChange, shortcutAction } from './shortcuts.ts'
import { mountShortcutEditor } from './shortcut-editor.ts'
import type { ShortcutAction } from '../shared/shortcuts.ts'
import { exampleName, onLanguageChange, t } from './i18n.ts'
import { overlay } from './locales/overlay.ts'
import { mountNavigationPicker, navigationHint, navigationKeys, onNavigationChange } from './navigation.ts'
import type { CommonServices, Reference, ReferenceFile, SendFiles, Tool } from './types.ts'

const native = window.raven
const svg = (icon: IconNode) => createElement(icon, {'aria-hidden':'true'}).outerHTML
type Label = keyof typeof overlay

// 模板只保存翻译键，译文通过 textContent 写入。切换语言时无需替换按钮、画布或滑块，
// 因而不会重置模型、选中工具、键盘焦点，以及当前展开的帮助和设置面板。
const label = (key: Label) => `<span data-caption="${key}"></span>`
function button(id: Label, icon: IconNode, short?: Label, classes = '') {
  return `<button id="${id}" data-tip="${id}" class="${classes}">
    ${svg(icon)}${short ? label(short) : ''}</button>`
}

function layout(logo: string) {
  return `
  <canvas id="stage"></canvas>
  <div class="controls">
    <header class="bar titlebar">
      <div class="brand">${logo}<b>Ref Raven</b></div>
      <i></i><div class="filename"><span></span><b></b></div>
      <div class="handle">${svg(GripHorizontal)}</div>
      ${button('send', SquarePlus)}
      ${button('board', LayoutGrid, 'boardLabel')}
      ${button('assets', LibraryBig)}
      ${button('showcase', Clapperboard, 'showcaseLabel')}
      <i></i>
      ${button('pin', Pin)}
      <div class="language-slot"></div>
      ${button('help', CircleHelp)}
      <i></i>
      ${button('minimize', Minus)}
      ${button('close', X)}
    </header>
    <nav class="bar tools">
      ${button('orbit', Orbit)}
      <button id="gizmo" aria-pressed="false">${svg(Rotate3d)}</button>
      ${button('pan', Move)}
      ${button('roll', RotateCw)}
      <i></i>
      ${button('reset', Scan)}
      ${button('projection', Cuboid)}
      ${button('settings', SlidersHorizontal)}
    </nav>
    <canvas id="axes" width="192" height="192" data-tip="axes"></canvas>
    <div class="bar display-menu" hidden>
      <label>${label('appearance')}</label>
      <div class="modes">
        <button data-mode="normal">${label('normal')}</button><button data-mode="clay">${label('clay')}</button>
        <button data-mode="wire">${label('wire')}</button><button data-mode="silhouette">${label('silhouette')}</button>
      </div>
      <label for="light">${label('light')} <output id="intensity"></output></label>
      <input type="range" id="light" min="15" max="250" value="100">
      <div class="overlay-navigation"></div>
      <div class="copy-feedback-slot"></div>
      <div class="shortcut-slot"></div>
    </div>
    <div class="bar help-menu" hidden>
      <strong>${label('helpHeading')}</strong>
      <dl>
        <dt>${label('rotateModel')}</dt><dd data-key="orbit"></dd>
        <dt class="gizmo-label"></dt><dd class="gizmo-keys"></dd>
        <dt>${label('move')}</dt><dd data-key="pan"></dd>
        <dt>${label('rotateView')}</dt><dd>${label('shiftDrag')}</dd>
        <dt>${label('zoom')}</dt><dd data-key="zoom"></dd>
        <dt>${label('resetView')}</dt><dd>${label('doubleClick')}</dd>
        <dt>${label('assetsLabel')}</dt><dd data-binding="assets"></dd>
        <dt>${label('showcaseLabel')}</dt><dd data-binding="showcase"></dd>
        <dt>${label('importPaste')}</dt><dd data-binding="open"></dd>
        <dt>${label('copySave')}</dt><dd data-binding="copy"></dd>
        <dt>${label('traceToggle')}</dt><dd data-binding="lock"></dd>
      </dl>
      <p>${label('formats')}</p>
    </div>
    <div class="hint"></div>
    <footer class="bar actions">
      ${button('open', FolderOpen, 'openLabel')}
      <i></i>
      <label for="opacity" class="opacity" data-tip="opacity">
        ${svg(Contrast)}<input id="opacity" type="range" min="5" max="100" value="100"><output>100%</output>
      </label>
      <i></i>
      ${button('copy', Copy, 'copyLabel', 'primary')}
      ${button('save', Download)}
      <i></i>
      ${button('lock', Lock, 'lockLabel')}
    </footer>
    <div class="drop" hidden>${svg(Box)}${label('drop')}</div>
    <div class="loading" hidden></div>
    ${['nw','ne','sw','se','s','w','e','n'].map(d => '<div data-edge="' + d + '"></div>').join('')}
  </div>`
}

// 只识别本组件定义的翻译键。图标按钮即使隐藏短标签，也始终提供完整的辅助名称。
function localize(el: HTMLElement) {
  const key = el.dataset.caption ?? el.dataset.tip
  if (!key || !Object.hasOwn(overlay, key)) return
  const id = key === 'toPerspective' ? 'projection' : key === 'doubleClick' ? 'reset' : key
  const bindings = currentShortcuts()
  const value = t(overlay[key as Label], {
    key: Object.hasOwn(bindings, id) ? displayShortcut(bindings[id as ShortcutAction]) : ''
  })
  if (el.dataset.tip) {
    el.title = value
    el.setAttribute('aria-label', value)
  } else el.textContent = value
}

interface AxisPoint {
  x: number
  y: number
  z: number
  vector: Vector3
  label: string
  color: string
}

/** 坐标球将旋转后的六个单位向量投影到 96 × 96 的逻辑画布。
 * 绘制从远到近，点击则反向查找，让前方的轴优先响应。命中后使用旋转前的
 * 单位向量计算绝对朝向，因此无论模型当前怎么摆放，同一轴总能回到同一视角。
 */
function compass(canvas: HTMLCanvasElement, viewer: Viewer) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t(overlay.axesFailed))
  let points: AxisPoint[] = []
  canvas.onclick = event => {
    const x = (event.offsetX / canvas.clientWidth - 0.5) * 96
    const y = (event.offsetY / canvas.clientHeight - 0.5) * 96
    const hit = points.findLast(p => Math.hypot(p.x - x, p.y - y) < 11)
    if (!hit) return
    const orientation = new Quaternion().setFromUnitVectors(hit.vector, new Vector3(0,0,1))
    if (hit.vector.z === -1) orientation.set(0,1,0,0)
    viewer.pivot.quaternion.copy(orientation)
    viewer.draw()
  }
  return (q: Quaternion) => {
    ctx.setTransform(2,0,0,2,96,96)
    ctx.clearRect(-48,-48,96,96)
    points = []
    for (let i = 0; i < 3; i++) {
      for (const sign of [1,-1]) {
        const vector = new Vector3().setComponent(i, sign)
        const {x,y,z} = vector.clone().applyQuaternion(q)
        points.push({x:x*30,y:-y*30,z,vector, label: sign > 0 ? 'XYZ'[i] : '',
          color: ['#ff8382','#8fda98','#75baff'][i]})
      }
    }
    points.sort((a,b) => a.z - b.z)
    for (const {x,y,z,color,label} of points) {
      ctx.strokeStyle = color
      ctx.fillStyle = color
      ctx.lineWidth = label ? 2.1 : 1.5
      ctx.globalAlpha = z < -0.2 ? 0.52 : 1
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(x,y)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x,y,label ? 8 : 3.5,0,Math.PI*2)
      ctx.fill()
      ctx.font = 'bold 10px Arial'
      ctx.fillStyle = '#16171b'
      ctx.textAlign = 'center'
      ctx.fillText(label,x,y+3.6)
    }
  }
}

export function mountOverlay(root: HTMLElement, {
  logo, toast, pickFiles, groupFiles, filesFromDrop, sendToBoard, sendToShowcase, startShowcase
}: CommonServices & {sendToBoard: SendFiles, sendToShowcase: SendFiles, startShowcase: boolean}) {
  root.classList.add('overlay')
  root.innerHTML = layout(logo)
  const $ = queryWithin(root)
  const stage = $<HTMLCanvasElement>('#stage'), axes = $<HTMLCanvasElement>('#axes')
  const hint = $('.hint'), loading = $('.loading')
  const opacity = $<HTMLInputElement>('#opacity'), light = $<HTMLInputElement>('#light')
  const menus = {settings: $('.display-menu'), help: $('.help-menu')}
  let files: ReferenceFile[] = [], busy = false, locked = false, saving = false
  let pending: Reference | undefined
  let drawAxes: ReturnType<typeof compass> | undefined
  let viewer: Viewer
  const active = (el: Element, value: boolean) => el.setAttribute('aria-pressed', String(value))
  // 操作预设可从模型编辑窗口切换，语言也能从其他窗口切换。
  // 两种变化都要重算鼠标提示。整页只挂载一次，订阅与悬浮窗同生命周期。
  function updateNavigation() {
    const keys = navigationKeys()
    for (const key of ['orbit', 'pan', 'zoom'] as const) {
      $(`[data-key="${key}"]`).textContent = keys[key]
    }
    hint.textContent = navigationHint()
  }
  mountNavigationPicker($('.overlay-navigation'))
  const feedback = mountCopyFeedback($('.copy-feedback-slot'))
  mountShortcutEditor($('.shortcut-slot'), toast)
  onNavigationChange(updateNavigation)
  function updateName() {
    const asset = viewer?.asset
    if (!asset) return
    // 只有内置示例有多语言名称。即使用户的文件名与示例名称相同，也必须原样显示。
    const name = asset.example ? exampleName(asset.sample) : asset.name
    $('.filename b').textContent = name
    $('.filename').title = name
  }
  function translateControls() {
    for (const node of root.querySelectorAll<HTMLElement>('[data-caption],[data-tip]')) localize(node)
    const keys = currentShortcuts()
    $('.gizmo-label').textContent = t(rotationText.title)
    $('.gizmo-keys').textContent = displayShortcut(keys.orbit) + ' → X / Y / Z'
    const suffix = { open: 'Ctrl+V', copy: displayShortcut(keys.save), lock: 'Ctrl+Alt+R' }
    for (const node of root.querySelectorAll<HTMLElement>('[data-binding]')) {
      const action = node.dataset.binding as ShortcutAction
      const second = Object.hasOwn(suffix, action) ? ' / ' + suffix[action as keyof typeof suffix] : ''
      node.textContent = displayShortcut(keys[action]) + second
    }
    stage.setAttribute('aria-label', t(overlay.stage))
    $('.tools').setAttribute('aria-label', t(overlay.tools))
    opacity.setAttribute('aria-label', t(overlay.opacity))
    light.setAttribute('aria-label', t(overlay.light))
    updateName()
    updateNavigation()
    // 导入期间换语言，下一条具体进度到达前先用本地化的通用提示。
    if (busy) loading.textContent = t(overlay.loading)
  }
  translateControls()
  onLanguageChange(translateControls)
  onShortcutsChange(translateControls)

  // 快捷键复用按钮的点击处理和禁用状态，降级模式也能打开资产库和参考板。
  // 俄语等键盘布局的字母可能不是拉丁字符，此时回退到物理按键位置。
  window.addEventListener('keydown', e => {
    if (locked || e.repeat || e.isComposing || e.defaultPrevented || e.target instanceof HTMLSelectElement ||
        document.querySelector('.shortcut-editor[open]')) return
    if (e.key === 'Escape') return menu()
    const id = shortcutAction(e)
    if (!id) return
    const target = $<HTMLButtonElement>('#' + id)
    if (target.hidden || target.disabled) return
    e.preventDefault()
    target.click()
  })
  try {
    viewer = new Viewer(stage, v => drawAxes?.(v.pivot.quaternion))
    viewer.interactive()
    drawAxes = compass(axes, viewer)
    const resize = () => viewer.resize(innerWidth, innerHeight)
    window.addEventListener('resize', resize)
    resize()
  } catch (err) {
    console.error(err)
    // 初始化失败时仍要保留退出途径和独立参考板。无边框窗口没有系统关闭按钮。
    const unavailable = () => toast(t(overlay.unavailable), 60000)
    unavailable()
    onLanguageChange(unavailable)
    for (const control of root.querySelectorAll<HTMLButtonElement>('button')) {
      control.disabled = !['board', 'assets', 'minimize', 'close'].includes(control.id)
    }
    $('#close').onclick = native.close
    $('#minimize').onclick = native.minimize
    $('#board').onclick = native.showPeer
    $('#assets').onclick = native.showAssets
    return { addFiles: unavailable }
  }
  function menu(id?: string) {
    for (const [key, panel] of Object.entries(menus)) {
      panel.hidden = key !== id || !panel.hidden
      active($('#' + key), !panel.hidden)
    }
  }
  function selectTool(id: Tool) {
    viewer.tool = id
    stage.dataset.tool = id
    for (const key of ['pan','roll','orbit']) active($('#' + key), key === id)
  }
  const rotation = mountRotation(viewer, $('#gizmo'), {
    enabled: () => !busy && !locked,
    shortcut: () => currentShortcuts().orbit,
    begin: () => {
      menu()
      hint.hidden = true
      selectTool('orbit')
    }
  })
  function updateDisplay() {
    for (const el of root.querySelectorAll<HTMLElement>('[data-mode]')) active(el, el.dataset.mode === viewer.mode)
    const ortho = viewer.projection === 'ortho'
    active($('#projection'), ortho)
    $('#projection').dataset.tip = ortho ? 'toPerspective' : 'projection'
    localize($('#projection'))
    light.valueAsNumber = Math.round(viewer.light * 100)
    $<HTMLOutputElement>('#intensity').value = light.value + '%'
  }
  // 同一个 Viewer 只能串行替换场景。模型解析时若从参考板又点选了其他素材，
  // 保留最后一次选择，当前请求无论成功或失败都会在 finally 中接着处理它。
  async function addFiles(group: ReferenceFile[], pose?: Reference['pose']): Promise<void> {
    if (locked) return
    if (busy) { pending = {files: group, pose}; return }
    rotation.hide()
    busy = true
    loading.hidden = false
    loading.textContent = t(overlay.loading)
    menu()
    try {
      const asset = await viewer.load(group, msg => loading.textContent = msg, pose)
      if (!asset) return
      files = group
      $('.filename span').innerHTML = svg(asset.image ? Image : Box)
      updateName()
      for (const el of [axes, $('#orbit'), $('#gizmo'), $('#projection'), $('#showcase')]) el.hidden = !!asset.image
      // 二维参考也应能设置快捷键，仅隐藏对图片无效的材质和灯光控件。
      for (const el of root.querySelectorAll<HTMLElement>('.display-menu > :is(label,.modes,#light)')) el.hidden = !!asset.image
      selectTool(viewer.tool)
      updateDisplay()
      hint.hidden = group.length > 0 || !!pose
      if (asset.warnings?.length) toast(asset.warnings[0], 5000)
    } catch (error) {
      toast(errorMessage(error, t(overlay.loadFailed)), 5000)
    } finally {
      busy = false
      loading.hidden = true
      const next = pending
      pending = undefined
      if (next) await addFiles(next.files, next.pose)
    }
  }
  async function importFiles(list: ReferenceFile[]) {
    if (!list?.length) return
    if (list.length === 1 && /\.raven$/i.test(list[0].name)) return sendToBoard(list, undefined, true)
    const groups = groupFiles(list)
    if (!groups.length) return toast(t(overlay.chooseFile))
    if (groups.length === 1) return addFiles(groups[0])
    await sendToBoard(list, undefined, true)
    toast(t(overlay.sentBatch))
  }
  // 窗口透明度平时由 CSS 实现，不会自动写入画布。导出只截取 WebGL 画布，
  // 将滑块值单独传给 snapshot，避免工具栏、坐标球和下层窗口进入 PNG。
  async function capture(copy: boolean) {
    if (saving || !viewer?.asset) return
    saving = true
    try {
      // 在按钮或快捷键仍有音频激活权限时准备设备。截图、编码和剪贴板写入
      // 任一步失败都会抛出异常，只有主进程确认成功后才允许闪光和播放快门声。
      if (copy) feedback.prepare()
      const blob = await viewer.snapshot(opacity.valueAsNumber / 100)
      if (copy) {
        await native.copy(new Uint8Array(await blob.arrayBuffer()))
        feedback.success()
        toast(t(overlay.copied))
      } else if (await saveBlob(blob)) toast(t(overlay.saved))
    } finally { saving = false }
  }
  const actions: Record<string, () => void | Promise<void>> = {
    open: async () => importFiles(await pickFiles()),
    board: native.showPeer, assets: native.showAssets, send: () => sendToBoard(files, viewer.pose),
    showcase: async () => {
      if (viewer.asset && !viewer.asset.image) await sendToShowcase(files, viewer.pose)
    },
    minimize: native.minimize, close: native.close,
    pin: async () => {
      const value = await native.pin()
      active($('#pin'), value)
      toast(t(value ? overlay.pinned : overlay.unpinned), 1500)
    },
    reset: () => viewer.reset(),
    projection: () => {
      viewer.projection = viewer.projection === 'ortho' ? 'perspective' : 'ortho'
      viewer.draw()
      updateDisplay()
      toast(t(viewer.projection === 'ortho' ? overlay.ortho : overlay.perspective), 1500)
    },
    copy: () => capture(true), save: () => capture(false),
    lock: async () => {
      if (!viewer?.asset) return
      if (!await native.lock()) toast(t(overlay.shortcutBusy), 5000)
    }
  }
  // 主进程注册全局快捷键成功后才会发出 trace。托盘和快捷键退出也走此事件，
  // 避免快捷键被占用时提前隐藏工具栏而无法操作窗口。
  native.onTrace(value => {
    if (value) rotation.hide()
    locked = value
    root.classList.toggle('tracing', value)
    requestAnimationFrame(() => viewer?.draw())
    toast(t(value ? overlay.tracing : overlay.traceEnded), value ? 3800 : 1600)
  })
  async function perform(id: string) {
    if (locked || (busy && !['minimize','close','board','assets'].includes(id))) return
    rotation.confirm()
    if (id in menus) return menu(id)
    menu()
    try {
      if (id === 'orbit' || id === 'pan' || id === 'roll') selectTool(id)
      else if (Object.hasOwn(actions, id)) await actions[id]()
    } catch (err) {
      console.error(err)
      toast(errorMessage(err))
    }
  }
  root.addEventListener('click', e => {
    if (!(e.target instanceof Element)) return
    const button = e.target.closest('button')
    const mode = button?.dataset.mode
    if (mode === 'normal' || mode === 'clay' || mode === 'wire' || mode === 'silhouette') {
      viewer.mode = mode
      updateDisplay()
      viewer.draw()
    } else if (button) perform(button.id)
  })
  root.addEventListener('pointerdown', e => {
    if (e.target instanceof Element && !e.target.closest('.help-menu,.display-menu,#help,#settings,.language-slot')) menu()
    if (e.target === stage) hint.hidden = true
  })
  stage.addEventListener('wheel', () => { hint.hidden = true })
  opacity.oninput = () => {
    stage.style.opacity = String(opacity.valueAsNumber / 100)
    $<HTMLOutputElement>('.opacity output').value = opacity.value + '%'
  }
  light.oninput = () => {
    viewer.light = light.valueAsNumber / 100
    updateDisplay()
    viewer.draw()
  }
  window.addEventListener('paste', e => {
    if (e.clipboardData?.files.length) importFiles(Array.from(e.clipboardData.files)).catch(err => toast(errorMessage(err)))
  })
  const drop = $('.drop')
  root.addEventListener('dragover', e => {
    e.preventDefault()
    if (e.dataTransfer?.types.includes('Files')) drop.hidden = false
  })
  root.addEventListener('dragleave', e => {
    if (!(e.relatedTarget instanceof Node && root.contains(e.relatedTarget))) drop.hidden = true
  })
  root.addEventListener('drop', async e => {
    e.preventDefault()
    drop.hidden = true
    if (locked || !e.dataTransfer) return
    try { await importFiles(await filesFromDrop(e.dataTransfer)) }
    catch (err) { toast(errorMessage(err)) }
  })
  // 捕获指针后即使鼠标滑出细边框也能持续收到移动事件。主进程根据屏幕坐标
  // 计算尺寸，渲染层只负责告知当前边缘、移动和捕获结束。
  for (const edge of root.querySelectorAll<HTMLElement>('[data-edge]')) {
    const direction = edge.dataset.edge
    if (!direction) continue
    edge.onpointerdown = e => {
      edge.setPointerCapture(e.pointerId)
      native.resize(direction)
    }
    edge.onpointermove = e => { if (edge.hasPointerCapture(e.pointerId)) native.resize('move') }
    edge.onlostpointercapture = () => native.resize('end')
  }
  // --showcase 仅使用内置样例，通过与工具栏相同的通道打开展示窗口。
  // 普通启动仍保留探险箱，避免改变现有绘画流程。
  if (startShowcase) void addFiles([], {sample:'raven'}).then(() => perform('showcase'))
  else void addFiles([])
  return {addFiles}
}
