import './style.css'
import './navigation.css'
import logo from './logo.svg?raw'
import { filesFromDrop, groupFiles } from './importer.ts'
import { mountBoard } from './board.ts'
import { createPreview, editPreview } from './previews.ts'
import { mountOverlay } from './overlay.ts'
import { mountShowcase } from './showcase/index.ts'
import { saveBlob, encodeBoard, decodeBoard } from './document.ts'
import { queryWithin } from './ui.ts'
import { applyLanguage, onLanguageChange, currentLanguage, t } from './i18n.ts'
import { common as labels, isLanguage } from '../shared/language.ts'
import { mountAssets } from './assets.ts'
import { mountLanguagePicker } from './language-picker.ts'
import { applyNavigation } from './navigation.ts'
import { isNavigation } from '../shared/preferences.ts'
import { applyShortcuts } from './shortcuts.ts'
import type { Reference, ReferenceFile } from './types.ts'

/** batch 表示一批尚未分组的原始文件。单个模型也可能带有多个贴图文件，
 * 因此不能用 files.length 判断接收端要不要重新分组。
 */
interface Transfer extends Reference {
  target: 'board' | 'overlay' | 'showcase'
  paths: string[]
  batch: boolean
}

const native = window.raven
const params = new URLSearchParams(location.search)
const board = params.get('view') === 'board'
const assets = params.get('view') === 'assets'
const showcase = params.get('view') === 'showcase'
const receiver = showcase ? 'showcase' : board ? 'board' : 'overlay'
const initialLanguage = params.get('lang')
if (isLanguage(initialLanguage)) applyLanguage(initialLanguage)
const initialNavigation = params.get('nav')
if (isNavigation(initialNavigation)) applyNavigation(initialNavigation)
const find = queryWithin(document)
const root = find('#app')
const channel = new BroadcastChannel('ref-raven')
const notice = find('#toast')
let timer: number | undefined
function dismissToast() {
  clearTimeout(timer)
  notice.hidden = true
}
function refreshPage() {
  document.documentElement.lang = currentLanguage() === 'zh' ? 'zh-CN' : currentLanguage()
  document.title = board || assets || showcase
    ? t(board ? labels.board : assets ? labels.assets : labels.showcase) + ' · Ref Raven' : 'Ref Raven'
  // 正在显示的提示可能含文件名，切换语言时清除旧提示，不尝试从任意文本反推翻译键。
  dismissToast()
}
refreshPage()
onLanguageChange(refreshPage)
native.onPreferences(({ language, navigation, shortcuts }) => {
  if (isLanguage(language)) applyLanguage(language)
  if (isNavigation(navigation)) applyNavigation(navigation)
  if (shortcuts) applyShortcuts(shortcuts)
})

function toast(message: string, duration = 3000) {
  notice.textContent = message
  notice.hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => notice.hidden = true, duration)
}

// 选择工程时限定为单个 .raven。选择参考素材则允许一次选中主文件及依赖。
// 用户取消也必须完成 Promise，否则等候结果的操作队列会一直被占用。
function pickFiles(accept = ''): Promise<ReferenceFile[]> {
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = !accept
    input.onchange = () => resolve(Array.from(input.files ?? []))
    input.oncancel = () => resolve([])
    input.click()
  })
}

async function sendFiles(files: ReferenceFile[], pose?: Reference['pose'], batch = false,
  target: Transfer['target'] = board || assets ? 'overlay' : 'board') {
  // 先等待对端窗口加载并注册频道。File 的二进制数据由浏览器结构化克隆，
  // 自定义 relativePath 不会随之复制，因此路径单独按相同下标传输。
  if (target === 'showcase') await native.showShowcase()
  else await native.showPeer()
  const paths = files.map(f => f.relativePath || f.webkitRelativePath || f.name)
  // 显式指定收件方，避免替换悬浮窗的同时意外打断展示窗口正在输出的动画。
  channel.postMessage({ target, files, paths, pose, batch } satisfies Transfer)
}

const common = {logo, toast, filesFromDrop, groupFiles, pickFiles}
// 只有参考板接受整批原始文件。两个窗口都能接收已分组的单项参考和可选视角。
const view: {
  addFiles(files: ReferenceFile[], pose?: Reference['pose']): void
  importFiles?(files: ReferenceFile[]): void
} | null = showcase
  ? mountShowcase(root, common)
  : assets
  ? mountAssets(root, { ...common, sendToOverlay: sendFiles })
  : board
  ? mountBoard(root, {
    ...common, ...native, createPreview, editPreview, showOverlay: native.showPeer,
    sendToOverlay: sendFiles,
    saveBoard: data => saveBlob(encodeBoard(data)),
    async openBoard(input) {
      const [file] = input ? [input] : await pickFiles('.raven')
      return file ? decodeBoard(file) : null
    }
  })
  : mountOverlay(root, {...common, sendToBoard: sendFiles,
    startShowcase: params.get('start') === 'showcase',
    sendToShowcase: (files, pose) => sendFiles(files, pose, false, 'showcase')})

mountLanguagePicker(find('.language-slot'), toast)

channel.onmessage = ({data}: MessageEvent<Transfer>) => {
  if (!view || assets || data.target !== receiver) return
  // 上一个操作的发送结果或报错不应遮住刚从资产窗口选中的模型。
  if (!board) dismissToast()
  const {files, paths, pose, batch} = data
  files.forEach((f, i) => { f.relativePath = paths[i] || f.name })
  if (batch && view.importFiles) view.importFiles(files)
  else view.addFiles(files, pose)
}
