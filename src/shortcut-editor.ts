import { ChevronRight, Keyboard, RotateCcw, createElement, type IconNode } from 'lucide'
import { common } from '../shared/language.ts'
import {
  defaultShortcuts, isReservedShortcut, isShortcuts, type ShortcutAction, type Shortcuts
} from '../shared/shortcuts.ts'
import { onLanguageChange, t } from './i18n.ts'
import { overlay } from './locales/overlay.ts'
import { shortcuts } from './locales/shortcuts.ts'
import { currentShortcuts, displayShortcut, onShortcutsChange, shortcutFromEvent } from './shortcuts.ts'
import type { CommonServices } from './types.ts'
import { queryWithin } from './ui.ts'
import './shortcut-editor.css'

const actions = Object.keys(defaultShortcuts) as ShortcutAction[]
const svg = (icon: IconNode) => createElement(icon, {'aria-hidden':'true'}).outerHTML

// 设置项描述的是固定动作，不能跟随当前视图显示“改为正交”等单向提示。
// 描图的工具提示还含有退出组合键，直接取短标题。其余动作复用按钮的说明部分。
function actionName(action: ShortcutAction): string {
  if (action === 'projection') return t(shortcuts.projection)
  if (action === 'lock') return t(overlay.lockLabel)
  if (action === 'showcase') return t(overlay.showcaseLabel)
  if (action === 'assets') return t(overlay.assetsLabel)
  return t(overlay[action]).replace(' ({key})', '')
}

/** 菜单和弹窗都随悬浮窗挂载一次。编辑期间只修改草稿，确保按取消或 Esc 后
 * 原来的工具提示和快捷键仍然一致。包括恢复默认在内的所有变更都由“应用”一次提交。
 */
export function mountShortcutEditor(slot: HTMLElement, toast: CommonServices['toast']): void {
  slot.innerHTML = `<button type="button" id="edit-shortcuts" aria-haspopup="dialog">
    ${svg(Keyboard)}<span></span>${svg(ChevronRight)}</button>`
  const launch = queryWithin(slot)<HTMLButtonElement>('#edit-shortcuts')
  const caption = queryWithin(launch)('span')
  const dialog = document.createElement('dialog')
  dialog.className = 'shortcut-editor'
  dialog.setAttribute('aria-labelledby', 'shortcut-title')
  dialog.setAttribute('aria-describedby', 'shortcut-status')
  dialog.innerHTML = `
    <header>
      ${svg(Keyboard)}<h2 id="shortcut-title"></h2>
      <button type="button" id="shortcut-defaults">${svg(RotateCcw)}<span></span></button>
    </header>
    <p id="shortcut-status" class="shortcut-status" role="status"></p>
    <div class="shortcut-list"></div>
    <footer>
      <button type="button" id="shortcut-cancel"></button>
      <button type="button" id="shortcut-apply" class="primary"></button>
    </footer>`
  const $ = queryWithin(dialog)
  const title = $('#shortcut-title'), status = $('#shortcut-status'), list = $('.shortcut-list')
  const defaults = $<HTMLButtonElement>('#shortcut-defaults'), defaultsLabel = $('#shortcut-defaults span')
  const cancel = $<HTMLButtonElement>('#shortcut-cancel'), apply = $<HTMLButtonElement>('#shortcut-apply')
  let draft: Shortcuts = {...currentShortcuts()}
  let recording: ShortcutAction | undefined
  let saving = false
  // 冲突说明依赖当前语言；保留生成函数而非译文，切换语言时不打断录入。
  let problem: (() => string) | undefined

  const rows = actions.map(action => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.shortcut = action
    const label = document.createElement('span'), key = document.createElement('kbd')
    button.append(label, key)
    button.onclick = () => select(recording === action ? undefined : action)
    list.append(button)
    return { action, button, label, key }
  })
  rows[0].button.autofocus = true

  function refresh() {
    caption.textContent = title.textContent = t(shortcuts.title)
    defaultsLabel.textContent = t(shortcuts.defaults)
    cancel.textContent = t(shortcuts.cancel)
    apply.textContent = t(shortcuts.apply)
    defaults.disabled = cancel.disabled = saving
    apply.disabled = saving || !!recording
    status.dataset.error = String(!!problem)
    status.textContent = problem ? problem() : t(recording ? shortcuts.recording : shortcuts.hint)
    for (const {action, button, label, key} of rows) {
      const active = recording === action
      label.textContent = actionName(action)
      key.textContent = active ? t(shortcuts.waiting) : displayShortcut(draft[action])
      button.setAttribute('aria-pressed', String(active))
      button.dataset.changed = String(draft[action] !== currentShortcuts()[action])
      button.disabled = saving
    }
  }

  function select(action?: ShortcutAction) {
    recording = action
    problem = undefined
    refresh()
  }

  function record(action: ShortcutAction, event: KeyboardEvent) {
    // 修饰键先于主键到达，不应在按下 Ctrl、Shift 时就报错。失败后保持录入，
    // 让用户可以直接重试，而不覆盖原来的值或抢走另一个动作的绑定。
    if (event.repeat || event.isComposing || ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return
    const combo = shortcutFromEvent(event)
    if (!combo) {
      problem = () => t(shortcuts.unsupported)
    } else if (isReservedShortcut(combo)) {
      problem = () => t(combo === 'Ctrl+Alt+R' ? shortcuts.exitTrace : shortcuts.reserved, {key: displayShortcut(combo)})
    } else {
      const owner = actions.find(id => id !== action && draft[id] === combo)
      const candidate = {...draft, [action]: combo}
      if (owner) {
        problem = () => t(shortcuts.conflict, {key: displayShortcut(combo), action: actionName(owner)})
      } else if (isShortcuts(candidate)) {
        draft = candidate
        return select()
      } else {
        problem = () => t(shortcuts.unsupported)
      }
    }
    refresh()
  }

  // 悬浮窗在 window 上监听快捷键和粘贴。模态框只会让底层 DOM 不可交互，
  // 不能隔离 window 监听器，因此在捕获阶段拦截。非录入时仍允许按钮的原生
  // Enter/空格激活；Tab 结束录入并照常移动焦点，Esc 只退出当前一层。
  window.addEventListener('keydown', event => {
    if (!dialog.open) return
    event.stopImmediatePropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      if (saving || event.repeat) return
      if (recording) select()
      else dialog.close()
    } else if (recording) {
      if (event.key === 'Tab') return select()
      event.preventDefault()
      record(recording, event)
    }
  }, true)
  window.addEventListener('paste', event => {
    if (!dialog.open) return
    event.stopImmediatePropagation()
    event.preventDefault()
  }, true)

  launch.onclick = event => {
    // 阻止菜单的按钮代理再次处理这次点击。弹窗挂在 body，避免受菜单的
    // 滚动容器和悬浮窗工具栏的隐藏状态影响；关闭时焦点由浏览器还给入口。
    event.stopPropagation()
    if (dialog.open) return
    draft = {...currentShortcuts()}
    select()
    document.body.append(dialog)
    dialog.showModal()
    list.scrollTop = 0
  }
  dialog.oncancel = event => {
    if (saving || recording) event.preventDefault()
    if (recording) select()
  }
  dialog.onclose = () => { if (!dialog.open) dialog.remove() }
  cancel.onclick = () => dialog.close()
  defaults.onclick = () => {
    draft = {...defaultShortcuts}
    select()
  }
  apply.onclick = async () => {
    if (recording || saving) return
    saving = true
    problem = undefined
    refresh()
    try {
      // 主进程负责广播最终映射。返回 false 表示本次已应用但未能写入磁盘，
      // 而 IPC 本身失败时保留草稿，允许用户直接重试。
      const persisted = await window.raven.setShortcuts({...draft})
      dialog.close()
      if (!persisted) toast(t(common.temporary))
    } catch {
      problem = () => t(shortcuts.failed)
    } finally {
      saving = false
      refresh()
    }
  }
  onLanguageChange(refresh)
  onShortcutsChange(refresh)
  refresh()
}
