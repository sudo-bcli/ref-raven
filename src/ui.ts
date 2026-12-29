import { t } from './i18n.ts'
import { errors } from './locales/errors.ts'

// 非拉丁键盘布局下，event.key 可能是俄文字母等本地字符；沿用对应物理键，
// 保证 Ctrl+Z、A 等快捷键可用。拉丁布局优先尊重用户的本地字母位置。
export function shortcutKey({ key, code }: Pick<KeyboardEvent, 'key' | 'code'>): string {
  return !/^[a-z]$/i.test(key) && /^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : key.toLowerCase()
}

/**
 * 这些选择器只指向组件自身模板中必有的元素。模板重构漏掉节点时，
 * 在挂载时给出具体选择器，避免等用户操作后才出现难定位的空指针错误。
 * 可选元素（如点击事件的 closest）仍由调用方显式处理 null。
 */
export function queryWithin(root: ParentNode) {
  return <T extends Element = HTMLElement>(selector: string): T => {
    const node = root.querySelector<T>(selector)
    if (!node) throw new Error(t(errors.missingElement, { selector }))
    return node
  }
}

export function errorMessage(error: unknown, fallback = t(errors.operation)): string {
  return error instanceof Error && error.message ? error.message : fallback
}
