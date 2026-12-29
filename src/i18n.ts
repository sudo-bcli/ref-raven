import { common, translate, type Language, type TextRow } from '../shared/language.ts'
import type { Sample } from './types.ts'
export type { Language, Messages, TextRow } from '../shared/language.ts'

// 每个窗口有自己的 JS 上下文。主进程决定当前语言，此处只缓存该窗口最后收到的值。
// 初始中文也用于无窗口的模型解析和工程读写测试。启动页面时会在挂载前应用首选语言。
let active: Language = 'zh'
const listeners = new Set<() => void>()

export const currentLanguage = () => active
export const t = (row: TextRow, params?: Record<string, string | number>) => translate(active, row, params)
export const exampleName = (sample: Sample = 'case') => t(sample === 'raven' ? common.raven : sample === 'spear' ? common.spear : common.example)

export function applyLanguage(language: Language) {
  if (active === language) return
  active = language
  for (const refresh of listeners) refresh()
}

/** 切换语言只更新文字、标题和辅助属性，不重建画布或清空正在编辑的工程。
 * 临时弹窗应在关闭时调用返回的注销函数，以免监听器一直持有已经移除的 DOM。
 */
export function onLanguageChange(refresh: () => void): () => void {
  listeners.add(refresh)
  return () => { listeners.delete(refresh) }
}
