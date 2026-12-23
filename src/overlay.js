import { Vector3, Quaternion } from 'three'
import {
  Box, CircleHelp, Contrast, Copy, Cuboid, Download, FolderOpen,
  GripHorizontal, Image, LayoutGrid, Lock, Minus, Move, Orbit, Pin,
  RotateCw, Scan, SlidersHorizontal, SquarePlus, X, createElement
} from 'lucide'
import { Viewer } from './viewer.js'
import { saveBlob } from './document.js'

const native = window.raven
const svg = icon => createElement(icon, {'aria-hidden':'true'}).outerHTML
function button(id, icon, title, text = '', classes = '') {
  return `<button id="${id}" title="${title}" aria-label="${title}" class="${classes}">
    ${svg(icon)}${text && '<span>' + text + '</span>'}</button>`
}

function layout(logo) {
  return `
  <canvas id="stage" aria-label="透明参考窗口"></canvas>
  <div class="controls">
    <header class="bar titlebar">
      <div class="brand">${logo}<b>Ref Raven</b></div>
      <i></i><div class="filename"><span></span><b></b></div>
      <div class="handle">${svg(GripHorizontal)}</div>
      ${button('send', SquarePlus, '将当前参考加入参考板 (Ctrl+B)')}
      ${button('board', LayoutGrid, '打开多图参考板 (B)', '参考板')}
      <i></i>
      ${button('pin', Pin, '保持窗口置顶 (P)')}
      ${button('help', CircleHelp, '操作帮助 (?)')}
      <i></i>
      ${button('minimize', Minus, '最小化')}
      ${button('close', X, '关闭悬浮窗')}
    </header>
    <nav class="bar tools">
      ${button('orbit', Orbit, '旋转模型 (R)')}
      ${button('pan', Move, '平移 (M)')}
      ${button('roll', RotateCw, '在画面内旋转 (E)')}
      <i></i>
      ${button('reset', Scan, '重置构图 (F)')}
      ${button('projection', Cuboid, '切换正交 / 透视 (O)')}
      ${button('settings', SlidersHorizontal, '显示设置')}
    </nav>
    <canvas id="axes" width="192" height="192" title="点击坐标轴切换视图"></canvas>
    <div class="bar display-menu" hidden>
      <label>模型外观</label>
      <div class="modes">
        <button data-mode="normal">原材质</button><button data-mode="clay">白模</button>
        <button data-mode="wire">线框</button><button data-mode="silhouette">剪影</button>
      </div>
      <label for="light">光照强度 <output id="intensity"></output></label>
      <input type="range" id="light" min="15" max="250" value="100">
    </div>
    <div class="bar help-menu" hidden>
      <strong>悬浮窗操作</strong>
      <dl>
        <dt>旋转模型</dt><dd>左键拖动</dd>
        <dt>平移</dt><dd>右键 / 中键拖动</dd>
        <dt>画面内旋转</dt><dd>Shift + 左键</dd>
        <dt>缩放</dt><dd>滚轮</dd>
        <dt>重置构图</dt><dd>双击 / F</dd>
        <dt>导入 / 粘贴</dt><dd>Ctrl + O / V</dd>
        <dt>复制 / 保存 PNG</dt><dd>Ctrl + C / S</dd>
        <dt>进入描图 / 退出</dt><dd>L / Ctrl + Alt + R</dd>
      </dl>
      <p>可直接拖入 GLB、glTF、OBJ、FBX、STL、ZIP 或图片。带贴图的模型请拖入整个文件夹。</p>
    </div>
    <div class="hint">拖入模型或图片 <i></i> 左键旋转 · 右键平移 · 滚轮缩放</div>
    <footer class="bar actions">
      ${button('open', FolderOpen, '导入模型或图片 (Ctrl+O)', '导入')}
      <i></i>
      <label for="opacity" class="opacity" title="调整参考不透明度">
        ${svg(Contrast)}<input id="opacity" type="range" min="5" max="100" value="100"><output>100%</output>
      </label>
      <i></i>
      ${button('copy', Copy, '复制透明 PNG (Ctrl+C)', '复制 PNG', 'primary')}
      ${button('save', Download, '保存透明 PNG (Ctrl+S)')}
      <i></i>
      ${button('lock', Lock, '置顶并穿透鼠标，按 Ctrl+Alt+R 退出 (L)', '描图')}
    </footer>
    <div class="drop" hidden>${svg(Box)}松开以显示参考</div>
    <div class="loading" hidden></div>
    ${['nw','ne','sw','se','s','w','e','n'].map(d => '<div data-edge="' + d + '"></div>').join('')}
  </div>`
}

// Draw only on view changes. Hit targets follow the projected axes.
function compass(canvas, viewer) {
  const ctx = canvas.getContext('2d')
  let points = []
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
  return q => {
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

export function mountOverlay(root, {logo, toast, pickFiles, groupFiles, filesFromDrop, sendToBoard}) {
  root.classList.add('overlay')
  root.innerHTML = layout(logo)
  const $ = selector => root.querySelector(selector)
  const stage = $('#stage'), axes = $('#axes')
  const hint = $('.hint'), loading = $('.loading')
  const opacity = $('#opacity'), light = $('#light')
  const menus = {settings: $('.display-menu'), help: $('.help-menu')}
  let files = [], busy = false, locked = false, saving = false
  let drawAxes
  let viewer
  try {
    viewer = new Viewer(stage, v => drawAxes?.(v.pivot.quaternion))
    viewer.interactive()
    drawAxes = compass(axes, viewer)
    const resize = () => viewer.resize(innerWidth, innerHeight)
    window.addEventListener('resize', resize)
    resize()
  } catch (err) {
    console.error(err)
    toast('无法启动 WebGL 2，请检查显卡驱动后重试', 60000)
  }
  const active = (el, value) => el.setAttribute('aria-pressed', String(value))
  function menu(id) {
    for (const [key, panel] of Object.entries(menus)) {
      panel.hidden = key !== id || !panel.hidden
      active($('#' + key), !panel.hidden)
    }
  }
  function selectTool(id) {
    viewer.tool = id
    stage.dataset.tool = id
    for (const key of ['pan','roll','orbit']) active($('#' + key), key === id)
  }
  function updateDisplay() {
    for (const el of root.querySelectorAll('[data-mode]')) active(el, el.dataset.mode === viewer.mode)
    const ortho = viewer.projection === 'ortho'
    active($('#projection'), ortho)
    $('#projection').title = (ortho ? '正交视图 · 切换为透视' : '透视视图 · 切换为正交') + ' (O)'
    light.value = Math.round(viewer.light * 100)
    $('#intensity').value = light.value + '%'
  }
  async function addFiles(group, pose) {
    if (!viewer || locked) return
    if (busy) { toast('请等待当前参考载入完成'); return }
    busy = true
    loading.hidden = false
    loading.textContent = '正在加载…'
    menu()
    try {
      const asset = await viewer.load(group, msg => loading.textContent = msg, pose)
      if (!asset) return
      files = group
      const title = $('.filename')
      title.querySelector('span').innerHTML = svg(asset.image ? Image : Box)
      title.querySelector('b').textContent = asset.name
      title.title = asset.name
      for (const el of [axes, $('#orbit'), $('#settings'), $('#projection')]) el.hidden = !!asset.image
      selectTool(viewer.tool)
      updateDisplay()
      hint.hidden = group.length > 0 || !!pose
      if (asset.warnings?.length) toast(asset.warnings[0], 5000)
    } catch (error) {
      toast(error.message, 5000)
    } finally {
      busy = false
      loading.hidden = true
    }
  }
  async function importFiles(list) {
    if (!list?.length) return
    if (list.length === 1 && /\.raven$/i.test(list[0].name)) return sendToBoard(list, undefined, true)
    const groups = groupFiles(list)
    if (!groups.length) return toast('请选择图片、3D 模型或模型 ZIP')
    if (groups.length === 1) return addFiles(groups[0])
    await sendToBoard(list, undefined, true)
    toast('多项参考已发送到参考板')
  }
  async function capture(copy) {
    if (saving || !viewer?.asset) return
    saving = true
    try {
      const blob = await viewer.snapshot(opacity.valueAsNumber / 100)
      if (copy) {
        await native.copy(new Uint8Array(await blob.arrayBuffer()))
        toast('已复制透明 PNG · 在 Krita 中按 Ctrl + V 粘贴')
      } else if (await saveBlob(blob)) toast('已保存透明 PNG')
    } finally { saving = false }
  }
  const actions = {
    open: async () => importFiles(await pickFiles()),
    board: native.showPeer, send: () => sendToBoard(files, viewer.pose),
    minimize: native.minimize, close: native.close,
    pin: async () => {
      const value = await native.pin()
      active($('#pin'), value)
      toast(value ? '窗口已置顶' : '已取消置顶', 1500)
    },
    reset: () => viewer.reset(),
    projection: () => {
      viewer.projection = viewer.projection === 'ortho' ? 'perspective' : 'ortho'
      viewer.draw()
      updateDisplay()
      toast(viewer.projection === 'ortho' ? '正交视图' : '透视视图', 1500)
    },
    copy: () => capture(true), save: () => capture(false),
    lock: async () => {
      if (!viewer?.asset) return
      if (!await native.lock()) toast('Ctrl + Alt + R 已被占用，无法进入描图模式', 5000)
    }
  }
  native.onTrace(value => {
    locked = value
    root.classList.toggle('tracing', value)
    requestAnimationFrame(() => viewer?.draw())
    toast(value ? '描图中 · 按 Ctrl + Alt + R 或单击托盘图标退出' : '已退出描图', value ? 3800 : 1600)
  })
  async function perform(id) {
    if (locked || (busy && !['minimize','close','board'].includes(id))) return
    if (id in menus) return menu(id)
    menu()
    try {
      if (['orbit','pan','roll'].includes(id)) selectTool(id)
      else await actions[id]?.()
    } catch (err) {
      console.error(err)
      toast(err.message || '操作失败')
    }
  }
  root.addEventListener('click', e => {
    const button = e.target.closest('button')
    if (button?.dataset.mode) {
      viewer.mode = button.dataset.mode
      updateDisplay()
      viewer.draw()
    } else if (button) perform(button.id)
  })
  root.addEventListener('pointerdown', e => {
    if (!e.target.closest('.help-menu,.display-menu,#help,#settings')) menu()
    if (e.target === stage) hint.hidden = true
  })
  stage.addEventListener('wheel', () => { hint.hidden = true })
  opacity.oninput = () => {
    stage.style.opacity = opacity.valueAsNumber / 100
    $('.opacity output').value = opacity.value + '%'
  }
  light.oninput = () => {
    viewer.light = light.valueAsNumber / 100
    updateDisplay()
    viewer.draw()
  }
  window.addEventListener('keydown', e => {
    if (locked || e.repeat || e.altKey) return
    if (e.key === 'Escape') return menu()
    const key = e.key.toLowerCase()
    const id = e.ctrlKey || e.metaKey
      ? {o:'open',c:'copy',s:'save',b:'send'}[key]
      : {p:'pin',b:'board',r:'orbit',m:'pan',e:'roll',o:'projection',f:'reset',l:'lock','?':'help'}[key]
    if (id && !$('#'+id).hidden) {
      e.preventDefault()
      perform(id)
    }
  })
  window.addEventListener('paste', e => {
    if (e.clipboardData.files.length) importFiles(Array.from(e.clipboardData.files)).catch(err => toast(err.message))
  })
  const drop = $('.drop')
  root.addEventListener('dragover', e => {
    e.preventDefault()
    if (e.dataTransfer.types.includes('Files')) drop.hidden = false
  })
  root.addEventListener('dragleave', e => {
    if (!root.contains(e.relatedTarget)) drop.hidden = true
  })
  root.addEventListener('drop', async e => {
    e.preventDefault()
    drop.hidden = true
    if (busy || locked) return
    try { await importFiles(await filesFromDrop(e.dataTransfer)) }
    catch (err) { toast(err.message) }
  })
  for (const edge of root.querySelectorAll('[data-edge]')) {
    edge.onpointerdown = e => {
      edge.setPointerCapture(e.pointerId)
      native.resize(edge.dataset.edge)
    }
    edge.onpointermove = e => { if (edge.hasPointerCapture(e.pointerId)) native.resize('move') }
    edge.onlostpointercapture = () => native.resize('end')
  }
  addFiles([])
  return {addFiles}
}
