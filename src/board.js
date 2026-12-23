import {
  Box, FolderOpen, Image, Images, LayoutGrid, LoaderCircle, Minus, PanelsTopLeft,
  PictureInPicture2, Plus, Rotate3D, Save, Scan, Square, Trash2, X, createElement,
} from 'lucide'
import { arrange, bounds, fit, resize, toWorld, validRect, zoomAt } from './board-layout.js'
import './board.css'

const icon = node => createElement(node, { 'aria-hidden': 'true' }).outerHTML

function button(action, node, title, label = '', style = '') {
  return `<button class="${style}" data-action="${action}" title="${title}" aria-label="${title}">
    ${node ? icon(node) : ''}${label ? `<span>${label}</span>` : ''}
  </button>`
}

function template(logo) {
  return `
    <header class="rb-top">
      <div class="rb-brand">${logo}Ref Raven</div>
      <i></i>
      <div class="rb-title">${icon(PanelsTopLeft)}参考板 <span class="rb-count"></span></div>
      ${button('open', FolderOpen, '打开参考板 (Ctrl+O)')}
      ${button('save', Save, '保存参考板 (Ctrl+S)')}
      <i></i>
      ${button('overlay', PictureInPicture2, '显示悬浮窗', '悬浮窗', 'rb-overlay')}
      <nav>
        ${button('minimize', Minus, '最小化')}
        ${button('maximize', Square, '最大化或还原')}
        ${button('close', X, '关闭参考板')}
      </nav>
    </header>
    <div class="rb-stage">
      <div class="rb-world"></div>
      <div class="rb-selection" hidden>
        <div class="rb-label"></div>
        ${['nw', 'ne', 'se', 'sw'].map(c => `<b data-corner="${c}"></b>`).join('')}
      </div>
      <div class="rb-empty">
        <div class="rb-cards"><div>${icon(Images)}</div><div>${icon(Box)}</div></div>
        <strong>拖入图片或 3D 模型</strong>
        <p>可一次添加多个文件，也可以用 Ctrl + V 粘贴图片</p>
        <div>
          ${button('add', Plus, '添加参考 (Ctrl+I)', '添加参考', 'rb-primary')}
          ${button('open', FolderOpen, '打开参考板 (Ctrl+O)', '打开参考板')}
        </div>
      </div>
    </div>
    <div class="rb-tools" hidden>
      <div class="rb-panel">
        ${button('add', Plus, '添加参考 (Ctrl+I)', '添加', 'rb-add')}
        ${button('arrange', LayoutGrid, '整理所有参考', '整理')}
        <i></i>
        ${button('out', Minus, '缩小画布 (−)')}
        ${button('reset', null, '恢复到 100% (0)', '100%', 'rb-percent')}
        ${button('in', Plus, '放大画布 (+)')}
        ${button('fit', Scan, '适应全部 (F)')}
      </div>
      <div class="rb-panel rb-actions" hidden>
        ${button('edit', Rotate3D, '调整模型视角 (Enter)', '调整视角')}
        ${button('remove', Trash2, '删除所选参考 (Delete)')}
        <i></i>
        ${button('send', PictureInPicture2, '将所选参考发送到悬浮窗', '送到悬浮窗', 'rb-primary')}
      </div>
      <div class="rb-help">拖动空白处平移 · 滚轮缩放</div>
    </div>
    <div class="rb-progress" role="status" hidden>${icon(LoaderCircle)}<span></span></div>
    <div class="rb-drop" hidden>${icon(Plus)}松开以添加参考</div>`
}

export function mountBoard(root, services) {
  root.classList.add('rb')
  root.innerHTML = template(services.logo)
  const find = selector => root.querySelector(selector)
  const stage = find('.rb-stage'), world = find('.rb-world'), selection = find('.rb-selection')
  const progress = find('.rb-progress'), drop = find('.rb-drop')
  let view = { x: 0, y: 0, scale: 1 }, autoFit = true
  let items = [], selected = null, drag = null
  let dirty = false, busy = false, space = false

  function setDirty(value = true) {
    if (dirty === value) return
    dirty = value
    services.dirty(value)
    find('.rb-title').classList.toggle('is-dirty', value)
  }

  function drawItem(item) {
    const { x, y, width, height } = item
    item.el.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px`
  }

  function drawSelection() {
    selection.hidden = !selected
    if (!selected) return
    const { x, y, width, height } = selected
    selection.style.cssText = `left:${view.x + x * view.scale}px;top:${view.y + y * view.scale}px;
      width:${width * view.scale}px;height:${height * view.scale}px`
  }

  function drawView() {
    const { x, y, scale } = view
    world.style.transform = `translate(${x}px,${y}px) scale(${scale})`
    world.style.setProperty('--rb-inverse', Math.min(3, 1 / scale))
    const spacing = 24 * 2 ** (Math.log2(scale) - Math.round(Math.log2(scale)))
    stage.style.backgroundSize = `${spacing}px ${spacing}px`
    stage.style.backgroundPosition = `${x}px ${y}px`
    find('.rb-percent span').textContent = Math.max(1, Math.round(scale * 100)) + '%'
    drawSelection()
  }

  function select(item) {
    selected?.el.classList.remove('is-selected')
    selected = item
    if (item) {
      item.el.classList.add('is-selected')
      const label = find('.rb-label')
      label.replaceChildren(createElement(item.preview.is3D ? Box : Image), item.preview.name)
      label.title = item.preview.name
    }
    drawSelection()
    find('.rb-count').textContent = items.length
    find('.rb-empty').hidden = items.length > 0
    find('.rb-tools').hidden = !items.length
    find('.rb-actions').hidden = !item
    find('.rb-help').hidden = !!item
    find('[data-action=edit]').hidden = !item?.preview.is3D
    find('[data-action=save]').disabled = !items.length
  }

  function center() {
    return { x: stage.clientWidth / 2, y: (stage.clientHeight - 72) / 2 }
  }

  function fitAll() {
    if (!items.length || stage.clientHeight <= 144) return
    view = fit(items, { width: stage.clientWidth - 80, height: stage.clientHeight - 144 })
    view.x += 40
    view.y += 36
    autoFit = true
    drawView()
  }

  function zoom(scale, point = center()) {
    if (!items.length) return
    view = zoomAt(view, point, scale)
    autoFit = false
    drawView()
  }

  function position(event) {
    const rect = stage.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function showProgress(message) {
    progress.hidden = !message
    progress.querySelector('span').textContent = message
  }

  // Previews share one renderer, including imports sent from the other window.
  let queue = Promise.resolve()
  function run(action) {
    queue = queue.then(async () => {
      busy = true
      try {
        await action()
      } catch (error) {
        services.toast(error.message || '操作失败')
      } finally {
        busy = false
        showProgress('')
      }
    })
    return queue
  }

  async function createItem({ files, pose }, index, total) {
    const status = text => showProgress(total > 1 ? `${index + 1} / ${total} · ${text}` : text)
    status('正在添加参考…')
    const preview = await services.createPreview(files, status, pose)
    const el = document.createElement('div')
    el.className = 'rb-item'
    el.title = preview.name + (preview.is3D ? ' · 双击调整视角' : '') + ' · Ctrl + 滚轮调整大小'
    const img = document.createElement('img')
    img.src = preview.src
    img.alt = preview.name
    img.draggable = false
    el.append(img)
    if (preview.is3D) {
      const tag = document.createElement('span')
      tag.innerHTML = icon(Box) + '3D'
      el.append(tag)
    }
    const ratio = 340 / Math.max(preview.width, preview.height)
    return { el, files, preview, width: preview.width * ratio, height: preview.height * ratio }
  }

  async function add(entries, point) {
    if (!entries.length) throw new Error('请添加图片、3D 模型或模型压缩包')
    const added = [], failures = []
    for (const [index, entry] of entries.entries()) {
      try {
        added.push(await createItem(entry, index, entries.length))
      } catch (error) {
        failures.push(error.message)
      }
    }
    if (failures.length) {
      services.toast((entries.length > 1 ? `${failures.length} 项导入失败 · ` : '') + failures[0])
    }
    if (!added.length) return
    arrange(added, stage.clientWidth / (stage.clientHeight - 72))
    const group = bounds(added)
    const old = items.length && bounds(items)
    const target = point || (old
      ? { x: old.x + old.width + 20 + group.width / 2, y: old.y + group.height / 2 }
      : { x: 0, y: 0 })
    for (const item of added) {
      item.x += target.x - group.x - group.width / 2
      item.y += target.y - group.y - group.height / 2
      drawItem(item)
      world.append(item.el)
      items.push(item)
    }
    select(added.length === 1 ? added[0] : null)
    if (!old || !point) fitAll()
    else autoFit = false
    setDirty()
  }

  function importFiles(files, point) {
    if (files.length === 1 && /\.raven$/i.test(files[0].name)) return open(files[0])
    return add(services.groupFiles(files).map(group => ({ files: group })), point)
  }

  async function open(file) {
    const data = await services.openBoard(file)
    if (!data) return
    if (!data.items?.length || !data.items.every(item => item && validRect(item))) {
      throw new Error('参考板中的布局无效')
    }
    if (dirty && !window.confirm('当前参考板有未保存的改动，确定要打开其他参考板并放弃这些改动吗？')) return
    // Commit only when all previews have loaded. A broken reference must never
    // discard the existing board or leave a partially loaded document behind.
    const next = []
    try {
      for (const [index, entry] of data.items.entries()) {
        const item = await createItem(entry, index, data.items.length)
        const { x, y, width, height } = entry
        Object.assign(item, { x, y, width, height })
        drawItem(item)
        next.push(item)
      }
    } catch (error) {
      next.forEach(item => item.preview.dispose())
      throw error
    }
    world.replaceChildren(...next.map(item => item.el))
    items.forEach(item => item.preview.dispose())
    items = next
    select(null)
    fitAll()
    setDirty(false)
  }

  async function save() {
    if (!items.length) return
    showProgress('正在保存参考板…')
    const data = items.map(({ x, y, width, height, files, preview }) => ({
      x, y, width, height, files, pose: preview.pose,
    }))
    if (await services.saveBoard({ items: data })) {
      setDirty(false)
      services.toast('参考板已保存')
    }
  }

  async function edit() {
    if (!selected?.preview.is3D) return
    const preview = await services.editPreview(selected.files, selected.preview.pose)
    if (!preview) return
    selected.el.querySelector('img').src = preview.src
    selected.preview.dispose()
    selected.preview = preview
    setDirty()
  }

  function remove() {
    if (!selected) return
    items.splice(items.indexOf(selected), 1)
    selected.el.remove()
    selected.preview.dispose()
    select(null)
    setDirty(items.length > 0)
  }

  const actions = {
    open, save, edit, remove, fit: fitAll,
    in: () => zoom(view.scale * 1.2), out: () => zoom(view.scale / 1.2), reset: () => zoom(1),
    async add() {
      const files = await services.pickFiles()
      if (files?.length) await importFiles(files)
    },
    async send() {
      if (selected) await services.sendToOverlay(selected.files, selected.preview.pose)
    },
    arrange() {
      arrange(items, stage.clientWidth / (stage.clientHeight - 72))
      items.forEach(drawItem)
      fitAll()
      setDirty()
    },
  }

  root.addEventListener('click', event => {
    const action = event.target.closest('[data-action]')?.dataset.action
    if (!action) return
    if (action === 'overlay') services.showOverlay()
    else if (['minimize', 'maximize', 'close'].includes(action)) services[action]()
    else if (!busy && !drag) run(actions[action])
  })

  stage.addEventListener('wheel', event => {
    event.preventDefault()
    if (drag || busy) return
    const factor = Math.exp(-event.deltaY * 0.0015)
    if (event.ctrlKey && selected) {
      const { width, height } = selected
      const scaled = resize(selected, 'se', (factor - 1) * width, (factor - 1) * height)
      selected.x += (width - scaled.width) / 2
      selected.y += (height - scaled.height) / 2
      selected.width = scaled.width
      selected.height = scaled.height
      drawItem(selected)
      drawSelection()
      setDirty()
      autoFit = false
    } else zoom(view.scale * factor, position(event))
  }, { passive: false })

  stage.addEventListener('pointerdown', event => {
    if (!items.length || busy || drag || event.button > 1) return
    event.preventDefault()
    const pan = space || event.button === 1
    const corner = event.target.dataset.corner
    const element = event.target.closest('.rb-item')
    const item = corner ? selected : items.find(entry => entry.el === element)
    if (!pan) select(item || null)
    const target = !pan && item
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, corner,
      target, start: { ...(target || view) },
    }
    stage.setPointerCapture(event.pointerId)
    stage.classList.add('is-dragging')
  })

  stage.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    const { target, start, corner } = drag
    if (!drag.moved && Math.hypot(dx, dy) < 2) return
    drag.moved = true
    autoFit = false
    if (!target) {
      view.x = start.x + dx
      view.y = start.y + dy
      drawView()
      return
    }
    const index = items.indexOf(target)
    if (index !== items.length - 1) {
      items.push(...items.splice(index, 1))
      world.append(target.el)
    }
    if (corner) Object.assign(target, resize(start, corner, dx / view.scale, dy / view.scale))
    else {
      target.x = start.x + dx / view.scale
      target.y = start.y + dy / view.scale
    }
    drawItem(target)
    drawSelection()
    setDirty()
  })

  stage.addEventListener('lostpointercapture', () => {
    drag = null
    stage.classList.remove('is-dragging')
  })

  stage.addEventListener('dblclick', event => {
    // Pointer capture can retarget the click to the stage.
    const target = document.elementFromPoint(event.clientX, event.clientY)
    if (!busy && selected && selected.el.contains(target)) run(edit)
  })

  function setPan(active) {
    space = active
    stage.classList.toggle('is-panning', active)
  }

  window.addEventListener('keydown', event => {
    if (busy || drag || event.altKey || event.defaultPrevented) return
    if (event.code === 'Space') {
      setPan(true)
      event.preventDefault()
      return
    }
    const key = event.key.toLowerCase()
    const action = event.ctrlKey || event.metaKey
      ? { o: open, i: actions.add, s: save }[key]
      : { f: fitAll, '0': actions.reset, '+': actions.in, '=': actions.in, '-': actions.out,
          escape: () => select(null), delete: remove, backspace: remove, enter: edit }[key]
    if (action && !event.repeat) {
      event.preventDefault()
      run(action)
    }
  })
  window.addEventListener('keyup', event => { if (event.code === 'Space') setPan(false) })
  window.addEventListener('blur', () => setPan(false))
  window.addEventListener('paste', event => {
    const files = Array.from(event.clipboardData.files)
    if (!busy && files.length) {
      event.preventDefault()
      run(() => importFiles(files))
    }
  })
  root.addEventListener('dragover', event => {
    event.preventDefault()
    if (!busy && event.dataTransfer.types.includes('Files')) drop.hidden = false
  })
  root.addEventListener('dragleave', event => {
    if (!root.contains(event.relatedTarget)) drop.hidden = true
  })
  root.addEventListener('drop', event => {
    event.preventDefault()
    drop.hidden = true
    if (busy) return
    const files = services.filesFromDrop(event.dataTransfer)
    const point = toWorld(view, position(event))
    run(async () => importFiles(await files, point))
  })

  let previousCenter = center()
  new ResizeObserver(() => {
    const nextCenter = center()
    if (autoFit) fitAll()
    else {
      view.x += nextCenter.x - previousCenter.x
      view.y += nextCenter.y - previousCenter.y
      drawView()
    }
    previousCenter = nextCenter
  }).observe(stage)
  select(null)
  return {
    addFiles: (files, pose) => run(() => add([{ files, pose }])),
    importFiles: files => run(() => importFiles(files))
  }
}
