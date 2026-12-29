import {
  Box, FolderOpen, Image, Images, LayoutGrid, LoaderCircle, Minus, PanelsTopLeft,
  PictureInPicture2, Plus, Redo2, Rotate3D, Save, Scan, Square, Trash2, Undo2, X, createElement, type IconNode,
} from 'lucide'
import { arrange, bounds, fit, resize, toWorld, zoomAt } from './board-layout.ts'
import { BoardHistory } from './board-history.ts'
import { exampleName, onLanguageChange, t } from './i18n.ts'
import { board } from './locales/board.ts'
import { errorMessage, queryWithin, shortcutKey } from './ui.ts'
import type { RavenBridge } from '../electron/bridge.js'
import type { createPreview, editPreview } from './previews.ts'
import type {
  BoardData, BoardItem, CommonServices, Point, Preview, Rect, Reference, ReferenceFile, SendFiles,
} from './types.ts'
import './board.css'

interface BoardServices extends CommonServices, Pick<RavenBridge, 'close' | 'minimize' | 'maximize' | 'dirty'> {
  createPreview: typeof createPreview
  editPreview: typeof editPreview
  showOverlay(): Promise<void>
  sendToOverlay: SendFiles
  openBoard(input?: File): Promise<BoardData | null>
  saveBoard(data: BoardData): Promise<boolean>
}

// 只有当前显示的素材持有 DOM。画布平移和素材变换使用不同的起始坐标，
// 用 target 区分后可确保 resize 始终拿到包含宽高的初始矩形。
interface Item extends BoardItem { el: HTMLElement }
type Drag = Point & { id: number, moved: boolean, corner?: string } & (
  { target: Item, start: Rect } | { target: null, start: Point }
)
type Action = () => void | Promise<void>
type Message = keyof typeof board
type HistoryAction = Extract<Message, `history${string}`>
const icon = (node: IconNode) => createElement(node, { 'aria-hidden': 'true' }).outerHTML

function button(action: string, node: IconNode | null, title: Message, shortcut = '', label?: Message, style = '') {
  return `<button class="${style}" data-action="${action}" data-rb-title="${title}" data-shortcut="${shortcut}">
    ${node ? icon(node) : '<span>100%</span>'}${label ? `<span data-rb-text="${label}"></span>` : ''}
  </button>`
}

function isMessage(key?: string): key is Message {
  return !!key && Object.hasOwn(board, key)
}

function setTitle(button: HTMLElement, text: string) {
  const shortcut = button.dataset.shortcut
  button.title = shortcut ? `${text} (${shortcut})` : text
  button.setAttribute('aria-label', button.title)
}

// 模板只插入固定的翻译键。更新叶子节点可以保留图标、键盘焦点、画布和正在拖动的素材。
function translateControls(root: HTMLElement) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-rb-text], [data-rb-title]')) {
    const { rbText, rbTitle } = el.dataset
    if (isMessage(rbText)) el.textContent = t(board[rbText])
    if (isMessage(rbTitle)) setTitle(el, t(board[rbTitle]))
  }
}

function template(logo: string) {
  return `
    <header class="rb-top">
      <div class="rb-brand">${logo}Ref Raven</div>
      <i></i>
      <div class="rb-title" data-rb-title="title">${icon(PanelsTopLeft)}
        <span data-rb-text="title"></span><span data-rb-text="shortTitle"></span><span class="rb-count"></span>
      </div>
      ${button('undo', Undo2, 'undo', 'Ctrl+Z')}
      ${button('redo', Redo2, 'redo', 'Ctrl+Y / Ctrl+Shift+Z')}
      <i></i>
      ${button('open', FolderOpen, 'open', 'Ctrl+O')}
      ${button('save', Save, 'save', 'Ctrl+S')}
      <i></i>
      ${button('overlay', PictureInPicture2, 'showOverlay', '', 'overlay', 'rb-overlay')}
      <div class="language-slot"></div>
      <nav>
        ${button('minimize', Minus, 'minimize')}
        ${button('maximize', Square, 'maximize')}
        ${button('close', X, 'close')}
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
        <strong data-rb-text="empty"></strong>
        <p data-rb-text="emptyHint"></p>
        <div>
          ${button('add', Plus, 'add', 'Ctrl+I', 'add', 'rb-primary')}
          ${button('open', FolderOpen, 'open', 'Ctrl+O', 'open')}
        </div>
      </div>
    </div>
    <div class="rb-tools" hidden>
      <div class="rb-panel">
        ${button('add', Plus, 'add', 'Ctrl+I', 'shortAdd', 'rb-add')}
        ${button('arrange', LayoutGrid, 'arrange', '', 'shortArrange')}
        <i></i>
        ${button('out', Minus, 'zoomOut', '−')}
        ${button('reset', null, 'zoomReset', '0', undefined, 'rb-percent')}
        ${button('in', Plus, 'zoomIn', '+')}
        ${button('fit', Scan, 'fit', 'F')}
      </div>
      <div class="rb-panel rb-actions" hidden>
        ${button('edit', Rotate3D, 'edit', 'Enter', 'shortEdit')}
        ${button('remove', Trash2, 'remove', 'Delete')}
        <i></i>
        ${button('send', PictureInPicture2, 'send', '', 'shortSend', 'rb-primary')}
      </div>
      <div class="rb-help" data-rb-text="help"></div>
    </div>
    <div class="rb-progress" role="status" hidden>${icon(LoaderCircle)}<span></span></div>
    <div class="rb-drop" hidden>${icon(Plus)}<span data-rb-text="drop"></span></div>`
}

export function mountBoard(root: HTMLElement, services: BoardServices) {
  root.classList.add('rb')
  root.innerHTML = template(services.logo)
  const find = queryWithin(root)
  const history = new BoardHistory()
  const undoButton = find<HTMLButtonElement>('[data-action=undo]')
  const redoButton = find<HTMLButtonElement>('[data-action=redo]')
  const saveButton = find<HTMLButtonElement>('[data-action=save]')
  const stage = find('.rb-stage'), world = find('.rb-world'), selection = find('.rb-selection')
  const progress = find('.rb-progress'), drop = find('.rb-drop')
  let view = { x: 0, y: 0, scale: 1 }, autoFit = true
  let items: Item[] = [], selected: Item | null = null, drag: Drag | null = null
  let dirty = false, busy = false, space = false

  // 标题栏和原生关闭确认共享同一个未保存标记。拖动过程中先标记为有改动，
  // 松手后再由历史记录校正，避免拖回原位也产生无意义的关闭提示。
  function setDirty(value: boolean) {
    if (dirty === value) return
    dirty = value
    services.dirty(value)
    find('.rb-title').classList.toggle('is-dirty', value)
  }

  // 切换语言时只更新标题，避免拖动还没落入历史时提前改写未保存标记。
  function translateHistory() {
    const undo = history.undoLabel, redo = history.redoLabel
    setTitle(undoButton, isMessage(undo) ? t(board.undoAction, { action: t(board[undo]) }) : t(board.undo))
    setTitle(redoButton, isMessage(redo) ? t(board.redoAction, { action: t(board[redo]) }) : t(board.redo))
  }

  function syncHistory() {
    setDirty(history.dirty)
    undoButton.disabled = !history.undoLabel
    redoButton.disabled = !history.redoLabel
    translateHistory()
    // 已删除最后一项的空板也可保存，只有未修改的空板无需写盘。
    saveButton.disabled = !items.length && !history.dirty
  }

  function commit(label: HistoryAction, next: Item | null = selected, wheelTime?: number) {
    history.record(items, next ? items.indexOf(next) : -1, label, wheelTime)
    if (selected !== next || !next) select(next)
    syncHistory()
  }

  function restore(direction: -1 | 1) {
    const state = history.step(direction)
    if (!state) return
    // 按快照顺序恢复遮挡关系。对没有变化的预览复用现有元素，只在恢复已删除
    // 的素材或替换模型视角时才创建新图片。复制坐标以隔离下一次拖拽与旧快照。
    const visible = new Map(items.map(item => [item.preview, item.el]))
    const wasEmpty = !items.length
    items = state.items.map(entry => {
      const el = visible.get(entry.preview) ?? elementFor(entry.preview)
      const item = { ...entry, el }
      translateItem(item)
      drawItem(item)
      return item
    })
    world.replaceChildren(...items.map(item => item.el))
    select(items[state.selected] ?? null)
    if (autoFit || wasEmpty) fitAll()
    syncHistory()
  }

  function drawItem(item: Item) {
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
    // 随视口反向缩放 3D 标签。网点间距在每次缩放一倍时循环，避免极端缩放
    // 让网格过密或消失。选框独立于 world，手柄在任意倍率下保持相同像素大小。
    world.style.setProperty('--rb-inverse', String(Math.min(3, 1 / scale)))
    const spacing = 24 * 2 ** (Math.log2(scale) - Math.round(Math.log2(scale)))
    stage.style.backgroundSize = `${spacing}px ${spacing}px`
    stage.style.backgroundPosition = `${x}px ${y}px`
    find('.rb-percent span').textContent = Math.max(1, Math.round(scale * 100)) + '%'
    drawSelection()
  }

  // 示例没有源文件。正常文件名即使与示例同名，也必须保留用户原文。
  function itemName(item: Item) {
    return item.files.length ? item.preview.name : exampleName(item.preview.pose?.sample)
  }

  function translateItem(item: Item) {
    const name = itemName(item)
    item.el.title = name + (item.preview.is3D ? ' · ' + t(board.editHint) : '') + ' · ' + t(board.resizeHint)
    queryWithin(item.el)<HTMLImageElement>('img').alt = name
  }

  function translateSelection(item: Item) {
    const label = find('.rb-label')
    label.replaceChildren(createElement(item.preview.is3D ? Box : Image), itemName(item))
    label.title = itemName(item)
  }

  function select(item: Item | null) {
    selected?.el.classList.remove('is-selected')
    selected = item
    history.select(item ? items.indexOf(item) : -1)
    if (item) {
      item.el.classList.add('is-selected')
      translateSelection(item)
    }
    drawSelection()
    find('.rb-count').textContent = String(items.length)
    find('.rb-empty').hidden = items.length > 0
    find('.rb-tools').hidden = !items.length
    find('.rb-actions').hidden = !item
    find('.rb-help').hidden = !!item
    find('[data-action=edit]').hidden = !item?.preview.is3D
  }

  function center() {
    return { x: stage.clientWidth / 2, y: (stage.clientHeight - 72) / 2 }
  }

  function fitAll() {
    if (stage.clientHeight <= 144 || stage.clientWidth <= 80) return
    view = fit(items, { width: stage.clientWidth - 80, height: stage.clientHeight - 144 })
    view.x += 40
    view.y += 36
    autoFit = true
    drawView()
  }

  function zoom(scale: number, point = center()) {
    if (!items.length) return
    view = zoomAt(view, point, scale)
    autoFit = false
    drawView()
  }

  function position(event: MouseEvent) {
    const rect = stage.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  // 模型解析器的进度是即时字符串。切换语言时保留条目序号，直到下一次
  // 解析回调到达前使用本地化的通用提示，避免重新加载素材。
  let progressKey: 'opening' | 'adding' | 'saving' | undefined
  let progressPrefix = ''
  function showProgress(key?: typeof progressKey, prefix = '', message?: string) {
    progressKey = key
    progressPrefix = prefix
    progress.hidden = !key
    find('.rb-progress span').textContent = key ? prefix + (message ?? t(board[key])) : ''
  }

  // 包括从悬浮窗发来的请求在内，所有异步操作都串行执行，避免争用同一个预览
  // 渲染器。外部请求可能在拖动时到达，先提交这次手势，避免把两项操作混在一起。
  let queue = Promise.resolve()
  function run(action: Action) {
    queue = queue.then(async () => {
      if (drag) finishDrag()
      busy = true
      try {
        await action()
      } catch (error) {
        services.toast(errorMessage(error))
      } finally {
        busy = false
        showProgress()
      }
    })
    return queue
  }

  function elementFor(preview: Preview) {
    const el = document.createElement('div')
    el.className = 'rb-item'
    const img = document.createElement('img')
    img.src = preview.src
    img.draggable = false
    el.append(img)
    if (preview.is3D) {
      const tag = document.createElement('span')
      tag.innerHTML = icon(Box) + '3D'
      el.append(tag)
    }
    return el
  }

  async function createItem({ files, pose }: Reference, index: number, total: number): Promise<Item> {
    const prefix = total > 1 ? `${index + 1} / ${total} · ` : ''
    const status = (text?: string) => showProgress('adding', prefix, text)
    status()
    const preview = await services.createPreview(files, status, pose)
    const ratio = 340 / Math.max(preview.width, preview.height)
    return {
      el: elementFor(preview), files, preview, x: 0, y: 0,
      width: preview.width * ratio, height: preview.height * ratio,
    }
  }

  // 普通批量导入允许部分成功。整批成功的素材只记录一步，撤销时一并移除。
  async function add(entries: Reference[], point?: Point) {
    if (!entries.length) throw new Error(t(board.unsupported))
    const added: Item[] = [], failures: string[] = []
    for (const [index, entry] of entries.entries()) {
      try {
        added.push(await createItem(entry, index, entries.length))
      } catch (error) {
        failures.push(errorMessage(error))
      }
    }
    if (failures.length) {
      services.toast((entries.length > 1 ? t(board.failed, { count: failures.length }) + ' · ' : '') + failures[0])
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
      translateItem(item)
      drawItem(item)
      world.append(item.el)
      items.push(item)
    }
    commit('historyAdd', added.length === 1 ? added[0] : null)
    if (!old || !point) fitAll()
    else autoFit = false
  }

  function importFiles(files: ReferenceFile[], point?: Point) {
    if (files.length === 1 && /\.raven$/i.test(files[0].name)) return open(files[0])
    return add(services.groupFiles(files).map(group => ({ files: group })), point)
  }

  // 使用浏览器原生 dialog 的焦点约束和 Escape 取消行为。按钮文案跟随应用
  // 语言，确认期间另一窗口切换语言也能同步刷新。默认焦点始终落在取消按钮。
  async function confirmDiscard() {
    const dialog = document.createElement('dialog')
    dialog.className = 'rb-confirm'
    dialog.setAttribute('aria-labelledby', 'rb-confirm-title')
    dialog.setAttribute('aria-describedby', 'rb-confirm-question')
    dialog.innerHTML = `
      <form method="dialog">
        <strong id="rb-confirm-title" data-rb-text="unsaved"></strong>
        <p id="rb-confirm-question" data-rb-text="discardQuestion"></p>
        <footer>
          <button value="cancel" autofocus data-rb-text="cancel"></button>
          <button value="discard" data-rb-text="discard"></button>
        </footer>
      </form>`
    translateControls(dialog)
    root.append(dialog)
    try {
      dialog.showModal()
      await new Promise<void>(resolve => { dialog.onclose = () => resolve() })
      return dialog.returnValue === 'discard'
    } finally {
      dialog.remove()
    }
  }

  async function open(file?: File) {
    showProgress('opening')
    const data = await services.openBoard(file)
    showProgress()
    if (!data) return
    if (dirty && !await confirmDiscard()) return
    // decodeBoard 已校验布局。打开工程必须等所有预览加载成功后才一次性替换，
    // 任一素材损坏只释放临时预览，当前排版、历史和保存点都仍可使用。
    const next: Item[] = []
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
    next.forEach(translateItem)
    world.replaceChildren(...next.map(item => item.el))
    items = next
    history.reset(items)
    select(null)
    fitAll()
    syncHistory()
  }

  async function save() {
    if (saveButton.disabled) return
    showProgress('saving')
    const data = items.map(({ x, y, width, height, files, preview }) => ({
      x, y, width, height, files, pose: preview.pose,
    }))
    if (await services.saveBoard({ items: data })) {
      history.markSaved()
      syncHistory()
      services.toast(t(board.saved))
    }
  }

  async function edit() {
    if (!selected?.preview.is3D) return
    const preview = await services.editPreview(selected.files, selected.preview.pose)
    if (!preview) return
    queryWithin(selected.el)<HTMLImageElement>('img').src = preview.src
    selected.preview = preview
    translateItem(selected)
    translateSelection(selected)
    commit('historyEdit')
  }

  function remove() {
    if (!selected) return
    items.splice(items.indexOf(selected), 1)
    selected.el.remove()
    commit('historyRemove', null)
  }

  const actions: Record<string, Action> = {
    open, save, edit, remove, fit: fitAll,
    undo: () => restore(-1), redo: () => restore(1),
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
      commit('historyArrange')
    },
  }

  root.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const action = event.target.closest<HTMLElement>('[data-action]')?.dataset.action
    if (!action) return
    if (action === 'overlay') services.showOverlay()
    else if (action === 'minimize' || action === 'maximize' || action === 'close') services[action]()
    else if (!busy && !drag && Object.hasOwn(actions, action)) run(actions[action])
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
      commit('historyResize', selected, event.timeStamp)
      autoFit = false
    } else zoom(view.scale * factor, position(event))
  }, { passive: false })

  stage.addEventListener('pointerdown', event => {
    if (!items.length || busy || drag || event.button > 1) return
    if (!(event.target instanceof Element)) return
    event.preventDefault()
    const pan = space || event.button === 1
    const corner = event.target.closest<HTMLElement>('[data-corner]')?.dataset.corner
    const element = event.target.closest('.rb-item')
    const item = corner ? selected : items.find(entry => entry.el === element)
    if (!pan) select(item || null)
    const pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, corner }
    drag = !pan && item
      ? { ...pointer, target: item, start: { ...item } }
      : { ...pointer, target: null, start: { ...view } }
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
    // 到达拖动阈值才把素材移到顶层，单击选中不改变工程的图层顺序。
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
    setDirty(true)
  })

  // 一次手势只写入一份历史。正常松手、系统取消或跨窗口请求打断拖动时，
  // 都在这里完成收尾，避免每个 pointermove 都占用一个撤销步骤。
  function finishDrag() {
    if (!drag) return
    const { id, moved, target, corner } = drag
    drag = null
    if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id)
    stage.classList.remove('is-dragging')
    if (moved && target) commit(corner ? 'historyResize' : 'historyMove')
  }
  stage.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) finishDrag()
  })

  stage.addEventListener('dblclick', event => {
    // 指针捕获可能使点击事件的 target 指向画布，按屏幕坐标重新命中实际素材。
    const target = document.elementFromPoint(event.clientX, event.clientY)
    if (!busy && selected && selected.el.contains(target)) run(edit)
  })

  function setPan(active: boolean) {
    space = active
    stage.classList.toggle('is-panning', active)
  }

  window.addEventListener('keydown', event => {
    if (busy || drag || event.altKey || event.isComposing || event.defaultPrevented || event.target instanceof HTMLSelectElement) return
    if (event.code === 'Space') {
      setPan(true)
      event.preventDefault()
      return
    }
    const key = shortcutKey(event)
    const action = event.ctrlKey || event.metaKey
      ? { o: open, i: actions.add, s: save, z: event.shiftKey ? actions.redo : actions.undo, y: actions.redo }[key]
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
    const files = Array.from(event.clipboardData?.files ?? [])
    if (!busy && !drag && files.length) {
      event.preventDefault()
      run(() => importFiles(files))
    }
  })
  root.addEventListener('dragover', event => {
    event.preventDefault()
    if (!busy && event.dataTransfer?.types.includes('Files')) drop.hidden = false
  })
  root.addEventListener('dragleave', event => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) drop.hidden = true
  })
  root.addEventListener('drop', event => {
    event.preventDefault()
    drop.hidden = true
    if (busy || !event.dataTransfer) return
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
  translateControls(root)
  onLanguageChange(() => {
    translateControls(root)
    translateHistory()
    items.forEach(translateItem)
    if (selected) translateSelection(selected)
    showProgress(progressKey, progressPrefix)
  })
  select(null)
  syncHistory()
  return {
    addFiles: (files: ReferenceFile[], pose?: Reference['pose']) => run(() => add([{ files, pose }])),
    importFiles: (files: ReferenceFile[]) => run(() => importFiles(files))
  }
}
