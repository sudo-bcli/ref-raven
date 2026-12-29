import { Box, FolderOpen, FolderSync, FolderX, LibraryBig, MousePointer2, RefreshCw, Search, X, createElement } from 'lucide'
import { common } from '../shared/language.ts'
import type { AssetListing } from '../electron/bridge.js'
import { indexModels } from './asset-library.ts'
import { droppedRows, folderRows, loadRow, type LibraryRow } from './asset-rows.ts'
import { filePath } from './import-files.ts'
import { assetsText as labels } from './locales/assets.ts'
import { exampleName, onLanguageChange, t } from './i18n.ts'
import { errorMessage, queryWithin } from './ui.ts'
import { samples, type CommonServices, type Sample, type SendFiles } from './types.ts'
import { createAssetThumbnails } from './asset-thumbnails.ts'
import { clearThumbnails } from './thumbnail-store.ts'
import './assets.css'

type Services = CommonServices & { sendToOverlay: SendFiles }
const icon = (node: typeof Box) => createElement(node, { 'aria-hidden': 'true' })

/** 资产窗口独立生成缩略图，不持有悬浮窗的场景，也不修改参考板。
 * 收起后保留本次会话的搜索状态。再次启动时主进程按上次目录重新生成清单。
 */
export function mountAssets(root: HTMLElement, { sendToOverlay, filesFromDrop, toast }: Services): null {
  root.className = 'asset-panel'
  root.innerHTML = `
    <header class="asset-header">
      ${icon(LibraryBig).outerHTML}<strong></strong><div class="language-slot"></div>
      <button id="asset-close">${icon(X).outerHTML}</button>
    </header>
    <div class="asset-body">
      <h2 id="asset-builtin"></h2>
      <div class="asset-samples"></div>
      <h2 id="asset-local"></h2>
      <div class="asset-location">
        <button id="asset-choose"><span></span></button>
        <button id="asset-refresh" hidden>${icon(RefreshCw).outerHTML}</button>
        <button id="asset-forget" hidden>${icon(FolderX).outerHTML}</button>
      </div>
      <label class="asset-filter" hidden>
        ${icon(Search).outerHTML}<input id="asset-search" type="search" spellcheck="false"><output></output>
      </label>
      <div class="asset-empty">
        ${icon(FolderOpen).outerHTML}
        <strong></strong><span></span><small>GLB · glTF · OBJ · FBX · STL · ZIP</small>
      </div>
      <div class="asset-list"></div>
    </div>
    <footer>${icon(MousePointer2).outerHTML}<span role="status"></span></footer>
    <div class="asset-drop" hidden>${icon(FolderOpen).outerHTML}<span></span></div>`
  const find = queryWithin(root)
  const choose = find<HTMLButtonElement>('#asset-choose')
  const refresh = find<HTMLButtonElement>('#asset-refresh')
  const forget = find<HTMLButtonElement>('#asset-forget')
  const search = find<HTMLInputElement>('#asset-search')
  const list = find('.asset-list')
  const thumbnails = createAssetThumbnails(list)
  const drop = find('.asset-drop')
  let files: LibraryRow[] = []
  let models: LibraryRow[] = []
  let directory = ''
  let folderScope = ''
  let selected: LibraryRow | Sample | null = null
  let request = 0
  let loading = false
  let folderRequest = 0
  let scanning = false
  let unavailable = false

  function status() {
    // 用户主动打开模型或刷新目录时优先处理请求，之后再继续生成附近的预览。
    thumbnails.pause(loading || scanning)
    find('footer span').textContent = t(loading ? labels.loading : scanning ? labels.scanning : labels.tip)
    list.setAttribute('aria-busy', String(scanning))
    refresh.disabled = forget.disabled = scanning
  }

  function updateSelection() {
    for (const btn of root.querySelectorAll<HTMLElement>('[data-sample], .asset-row')) {
      const match = btn.dataset.sample ? selected === btn.dataset.sample : models[Number(btn.dataset.index)] === selected
      btn.setAttribute('aria-pressed', String(match))
    }
  }

  async function open(entry: LibraryRow | Sample) {
    // 读取 OBJ/MTL 文件可能晚于下一次双击完成，只处理最后一次请求。
    // 每次传递一个主文件组，不调用参考板的批量导入入口。
    const ticket = ++request
    loading = true
    status()
    try {
      if (typeof entry === 'string') await sendToOverlay([], {sample: entry})
      else {
        const group = await loadRow(entry, files)
        if (ticket !== request) return
        await sendToOverlay(group)
      }
    } catch (error) {
      if (ticket === request) toast(errorMessage(error))
    } finally {
      if (ticket === request) {
        loading = false
        status()
      }
    }
  }

  function bind(button: HTMLButtonElement, entry: LibraryRow | Sample) {
    button.onclick = event => {
      selected = entry
      updateSelection()
      // 原生 button 的键盘激活（Enter、空格）会产生 detail 为零的 click。
      // 鼠标单击只选中，等待双击再加载，避免扫过文件列表时反复替换当前参考。
      if (!event.detail) void open(entry)
    }
    button.ondblclick = () => {
      selected = entry
      updateSelection()
      void open(entry)
    }
  }

  function thumbnail(entry: LibraryRow | Sample) {
    const slot = document.createElement('div')
    slot.className = 'asset-thumb'
    slot.setAttribute('aria-hidden', 'true')
    slot.append(icon(Box))
    thumbnails.watch(slot, entry)
    return slot
  }

  for (const sample of samples) {
    const button = document.createElement('button')
    button.dataset.sample = sample
    button.append(thumbnail(sample), document.createElement('span'))
    bind(button, sample)
    find('.asset-samples').append(button)
  }

  function listModels() {
    const query = search.value.trim().toLowerCase()
    const matches = models.map((file, index) => ({ file, index, path: filePath(file) }))
      .filter(({ path }) => path.toLowerCase().includes(query))
    find('.asset-filter').hidden = !models.length
    find('.asset-filter output').textContent = query ? matches.length + ' / ' + models.length : String(models.length)
    find('.asset-empty').hidden = matches.length > 0
    localizeList()
    find('.asset-empty small').hidden = !!models.length || unavailable
    list.hidden = !matches.length
    thumbnails.reset(files)
    list.replaceChildren()
    list.scrollTop = 0

    // 大目录按需创建行。每一行保留原索引，筛选后双击同名模型也能得到正确路径。
    let offset = 0
    function appendPage() {
      const rows = document.createDocumentFragment()
      for (const { file, index, path } of matches.slice(offset, offset + 100)) {
        const row = document.createElement('button')
        row.className = 'asset-row'
        row.dataset.index = String(index)
        row.title = path
        const name = document.createElement('strong'), parent = document.createElement('small')
        name.textContent = file.name
        const location = path.slice(0, Math.max(0, path.lastIndexOf('/')))
        parent.textContent = location.startsWith(directory + '/') ? location.slice(directory.length + 1) : location || directory
        const details = document.createElement('span')
        details.append(name, parent)
        row.append(thumbnail(file), details)
        bind(row, file)
        rows.append(row)
      }
      offset += 100
      if (offset < matches.length) {
        const more = document.createElement('button')
        more.className = 'asset-more'
        more.textContent = t(labels.more)
        more.onclick = () => { more.remove(); appendPage() }
        rows.append(more)
      }
      list.append(rows)
      updateSelection()
    }
    appendPage()
  }

  // 切换语言时保留已展开的页数、焦点和滚动位置。文件名和相对路径无需翻译。
  function localizeList() {
    find('.asset-empty strong').textContent = t(unavailable ? labels.unavailable :
      !directory ? labels.prompt : !models.length ? labels.noModels : labels.noMatch)
    find('.asset-empty span').textContent = t(unavailable ? labels.retry : labels.localOnly)
    const more = list.querySelector('.asset-more')
    if (more) more.textContent = t(labels.more)
  }

  function localize() {
    root.style.setProperty('--no-preview', JSON.stringify(t(labels.noPreview)))
    find('.asset-header strong').textContent = t(common.assets)
    find('#asset-builtin').textContent = t(labels.builtin)
    find('#asset-local').textContent = t(labels.local)
    for (const sample of samples) {
      const card = find(`[data-sample="${sample}"]`)
      card.title = exampleName(sample)
      find(`[data-sample="${sample}"] span`).textContent = t(labels[sample])
    }
    const close = find('#asset-close')
    close.title = t(labels.close)
    close.setAttribute('aria-label', close.title)
    refresh.title = t(labels.refresh)
    refresh.setAttribute('aria-label', refresh.title)
    forget.title = t(labels.forget)
    forget.setAttribute('aria-label', forget.title)
    choose.title = t(directory ? labels.change : labels.choose)
    choose.setAttribute('aria-label', directory ? choose.title + ' · ' + directory : choose.title)
    choose.replaceChildren(icon(directory ? FolderSync : FolderOpen), document.createElement('span'))
    find('#asset-choose span').textContent = directory || choose.title
    search.placeholder = t(labels.search)
    search.setAttribute('aria-label', search.placeholder)
    find('.asset-drop span').textContent = t(labels.prompt)
    status()
    localizeList()
  }

  function setFolder(name: string, input: LibraryRow[], remembered: boolean, offline = false) {
    request++
    loading = false
    files = input
    models = indexModels(files)
    directory = name
    unavailable = offline
    refresh.hidden = forget.hidden = !remembered
    if (typeof selected !== 'string') selected = null
    search.value = ''
    listModels()
    localize()
  }

  // 单独给目录操作编号。恢复离线磁盘时用户仍可直接更换目录，较慢的旧扫描
  // 完成后不能覆盖用户的新选择。取消选择不清空已显示的模型和搜索条件。
  async function browse(scan: () => Promise<AssetListing | null>, restoring = false) {
    const ticket = ++folderRequest
    scanning = true
    status()
    try {
      const data = await scan()
      if (!data || ticket !== folderRequest) return
      const offline = data.issue === 'unavailable'
      if (offline && !restoring) return toast(t(labels.unavailable))
      folderScope = data.scope
      setFolder(data.name, folderRows(data, window.raven.readAssetChunk), true, offline)
      if (data.issue && !offline) toast(t(labels[data.issue]))
    } catch {
      if (ticket === folderRequest) toast(t(labels.unavailable))
    } finally {
      if (ticket === folderRequest) {
        scanning = false
        status()
      }
    }
  }
  const restore = () => browse(window.raven.restoreAssetFolder, true)
  choose.onclick = () => browse(window.raven.chooseAssetFolder)
  refresh.onclick = restore
  forget.onclick = async () => {
    const ticket = ++folderRequest
    const scope = folderScope
    scanning = true
    status()
    const cleared = await window.raven.forgetAssetFolder().catch(() => false)
    // 先让旧任务失效，再清除这一目录的磁盘预览。任何情况下都不动模型原件。
    if (cleared && ticket === folderRequest) {
      folderScope = ''
      setFolder('', [], false)
    }
    if (cleared && scope) await clearThumbnails(scope)
    if (ticket !== folderRequest) return
    scanning = false
    status()
    if (!cleared) toast(t(labels.unsaved))
  }
  search.oninput = listModels
  find('#asset-close').onclick = () => window.raven.close()
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !(event.target === search && search.value)) window.raven.close()
  })
  root.ondragover = event => {
    event.preventDefault()
    if (event.dataTransfer?.types.includes('Files')) drop.hidden = false
  }
  root.ondragleave = event => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) drop.hidden = true
  }
  root.ondrop = async event => {
    event.preventDefault()
    drop.hidden = true
    const data = event.dataTransfer
    if (!data) return
    // 只有明确拖入单个目录才更新上次选择。拖入散装文件或多个目录时沿用
    // 临时列表，不能从某个文件反推父目录并获得同级其他文件的访问权。
    const folder = data.files[0]
    if (folder && data.items.length === 1 && data.items[0].webkitGetAsEntry()?.isDirectory) {
      return browse(() => window.raven.dropAssetFolder(folder))
    }
    const ticket = ++folderRequest
    try {
      const input = await filesFromDrop(data)
      if (!input.length || ticket !== folderRequest) return
      const keys = await window.raven.droppedAssetKeys(input).catch(() => [])
      if (ticket !== folderRequest) return
      setFolder(t(labels.local), droppedRows(input, keys), false)
    } catch (error) { toast(errorMessage(error)) }
    finally {
      if (ticket === folderRequest) {
        scanning = false
        status()
      }
    }
  }
  listModels()
  localize()
  onLanguageChange(localize)
  void restore()
  return null
}
