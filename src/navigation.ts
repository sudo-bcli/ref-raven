import { common } from '../shared/language.ts'
import { navigationNames, isNavigation, type Navigation } from '../shared/preferences.ts'
import { t, onLanguageChange, type Messages } from './i18n.ts'
import type { Tool } from './types.ts'

let active: Navigation = 'blender'
const listeners = new Set<() => void>()

export function applyNavigation(value: Navigation) {
  if (active === value) return
  active = value
  for (const refresh of listeners) refresh()
}

export function onNavigationChange(refresh: () => void): () => void {
  listeners.add(refresh)
  return () => { listeners.delete(refresh) }
}

type PointerKeys = Pick<PointerEvent, 'button' | 'ctrlKey' | 'shiftKey' | 'altKey'>
type Action = Tool | 'zoomVertical' | 'zoomDiagonal'

/** 只在按下指针时判定一次。优先识别各预设的组合键，剩余手势沿用工具栏的
 * 当前工具及右键平移，方便触控笔或没有中键的鼠标。图片始终沿用二维交互。
 */
export function dragAction(event: PointerKeys, tool: Tool, image: boolean, preset = active): Action {
  const { button, altKey, ctrlKey, shiftKey } = event
  if (!image) {
    if (preset === 'blender' && button === 1) {
      if (ctrlKey) return 'zoomVertical'
      return shiftKey ? 'pan' : 'orbit'
    }
    if (preset === 'maya' && altKey) {
      if (button === 2) return 'zoomDiagonal'
      return button === 1 ? 'pan' : 'orbit'
    }
    if (preset === 'max' && button === 1 && altKey) {
      return ctrlKey ? 'zoomVertical' : 'orbit'
    }
  }
  if (button !== 0 || ctrlKey) return 'pan'
  return shiftKey ? 'roll' : tool
}

export const gestures = {
  preset: ['操作方式', '操作方法', 'Navigation', '조작 방식', 'Navegación', 'Навигация'],
  left: ['左键', '左', 'LMB', '왼쪽', 'Izq.', 'ЛКМ'],
  middle: ['中键', '中', 'MMB', '가운데', 'Central', 'СКМ'],
  right: ['右键', '右', 'RMB', '오른쪽', 'Der.', 'ПКМ'],
  wheel: ['滚轮', 'ホイール', 'Wheel', '휠', 'Rueda', 'Колесо'],
  hint: [
    '{orbit}旋转 · {pan}平移 · 滚轮缩放',
    '{orbit}で回転 · {pan}で移動 · ホイールでズーム',
    '{orbit} to orbit · {pan} to pan · Scroll to zoom',
    '{orbit} 회전 · {pan} 이동 · 휠 확대/축소',
    '{orbit} para girar · {pan} para desplazar · Rueda para zoom',
    '{orbit} — вращать · {pan} — сдвигать · Колесо — масштаб',
  ],
} satisfies Messages

// 帮助表和编辑弹窗使用同一组本地化手势名称。组合键始终按拖动时需要按下的顺序显示。
export function navigationKeys() {
  const middle = t(gestures.middle)
  const wheel = t(gestures.wheel) + ' / '
  if (active === 'maya') return {
    orbit: 'Alt+' + t(gestures.left), pan: 'Alt+' + middle, zoom: wheel + 'Alt+' + t(gestures.right),
  }
  if (active === 'max') return { orbit: 'Alt+' + middle, pan: middle, zoom: wheel + 'Ctrl+Alt+' + middle }
  return { orbit: middle, pan: 'Shift+' + middle, zoom: wheel + 'Ctrl+' + middle }
}

export const navigationHint = () => t(gestures.hint, navigationKeys())

export function mountNavigationPicker(container: HTMLElement) {
  const label = document.createElement('label')
  label.className = 'navigation-picker'
  const caption = document.createElement('span')
  const select = document.createElement('select')
  select.className = 'navigation-mode'
  for (const [value, name] of Object.entries(navigationNames)) select.add(new Option(name, value))
  label.append(caption, select)
  container.replaceChildren(label)
  function refresh() {
    caption.textContent = t(gestures.preset)
    select.value = active
    select.title = navigationHint()
  }
  refresh()
  select.addEventListener('keydown', e => e.stopPropagation())
  select.addEventListener('change', async () => {
    const next = select.value
    if (!isNavigation(next)) return refresh()
    select.blur()
    try {
      if (!await window.raven.setNavigation(next)) window.alert(t(common.temporary))
    } catch {
      refresh()
      window.alert(t(common.temporary))
    }
  })
  const stopLanguage = onLanguageChange(refresh)
  const stopNavigation = onNavigationChange(refresh)
  return () => { stopLanguage(); stopNavigation() }
}
