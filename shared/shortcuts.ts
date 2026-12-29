// 这里只保存悬浮窗命令。参考板有独立的撤销、粘贴等编辑手势，描图解锁则由
// 主进程注册为全局热键。磁盘与 IPC 均使用同一套动作名和组合键，不存本地化文案。
export const defaultShortcuts = Object.freeze({
  assets: 'Shift+A', showcase: 'S', board: 'B', send: 'Ctrl+B',
  open: 'Ctrl+O', copy: 'Ctrl+C', save: 'Ctrl+S', pin: 'P', lock: 'L',
  orbit: 'R', pan: 'M', roll: 'E', projection: 'O', reset: 'F', help: 'Shift+/'
})
export type ShortcutAction = keyof typeof defaultShortcuts
export type Shortcuts = Record<ShortcutAction, string>

const actions = Object.keys(defaultShortcuts) as ShortcutAction[]
const navigation = new Set(['Escape', 'Tab', 'Enter', 'Space', 'Delete', 'Backspace'])
const reserved = new Set([
  'Ctrl+Alt+R', 'Ctrl+V', 'Ctrl+Shift+V', // 全局解锁与原生粘贴
  'Alt+F4', 'Ctrl+F4', 'Ctrl+W', // 关闭窗口
  'F5', 'F12', 'Ctrl+R', 'Ctrl+Shift+R', 'Ctrl+Shift+I', 'Ctrl+Shift+J', 'Ctrl+Shift+C'
])

/** 录入时也要识别保留键，才能解释冲突。标点使用未按下 Shift 的键名，
 * 加号只作分隔符，例如问号存为 Shift+/，加号存为 Shift+=。
 */
export function isShortcutKey(key: string): boolean {
  return /^[A-Z0-9]$/.test(key) || /^F(?:[1-9]|1[0-2])$/.test(key) ||
    (key.length === 1 && "`-=[]\\;',./".includes(key)) || navigation.has(key)
}

export function isReservedShortcut(combo: string): boolean {
  return reserved.has(combo) || navigation.has(combo.slice(combo.lastIndexOf('+') + 1))
}

/** 偏好文件可能损坏或经过手动编辑。只接受全量、自有、互不重复的映射，
 * 不在读取时拼接部分默认值，避免两个动作指向同一个键。固定修饰键次序使
 * Ctrl+Shift+A 和 Shift+Ctrl+A 无法用不同拼写绕过冲突检查。
 */
export function isShortcuts(value: unknown): value is Shortcuts {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== actions.length) return false
  const seen = new Set<string>()
  for (const action of actions) {
    const property = Object.getOwnPropertyDescriptor(value, action)
    if (!property?.enumerable) return false
    const combo: unknown = property.value
    if (typeof combo !== 'string' || seen.has(combo) || isReservedShortcut(combo)) return false
    const start = combo.lastIndexOf('+') + 1
    if (!/^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?$/.test(combo.slice(0, start)) ||
        !isShortcutKey(combo.slice(start))) return false
    seen.add(combo)
  }
  return true
}
