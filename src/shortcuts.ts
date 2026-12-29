import {
  defaultShortcuts, isShortcutKey, isShortcuts, type ShortcutAction, type Shortcuts
} from '../shared/shortcuts.ts'

const actions = Object.keys(defaultShortcuts) as ShortcutAction[]
const listeners = new Set<() => void>()
let active: Readonly<Shortcuts> = defaultShortcuts

export function currentShortcuts(): Readonly<Shortcuts> {
  return active
}

export function onShortcutsChange(refresh: () => void): () => void {
  listeners.add(refresh)
  return () => { listeners.delete(refresh) }
}

export function applyShortcuts(value: Shortcuts) {
  if (!isShortcuts(value) || actions.every(id => value[id] === active[id])) return
  // 必须先复制再冻结。设置窗口可以继续编辑草稿，只有下次完整应用时
  // 才会同时改变悬浮窗的按键匹配、工具提示与快捷键帮助。
  active = Object.freeze({...value})
  for (const refresh of listeners) refresh()
}

const punctuation = new Map([
  ['Backquote', '`'], ['Minus', '-'], ['Equal', '='], ['BracketLeft', '['], ['BracketRight', ']'],
  ['Backslash', '\\'], ['Semicolon', ';'], ['Quote', "'"], ['Comma', ','], ['Period', '.'], ['Slash', '/']
])

function primaryKey({ key, code, shiftKey }: KeyboardEvent): string | undefined {
  // 拉丁字母优先尊重本地布局（例如 AZERTY）。俄语等键盘给出的是本地字符，
  // 此时用物理键回落。大小写本身不代表 Shift，Caps Lock 不应改变触发条件。
  if (/^[A-Za-z0-9]$/.test(key)) return key.toUpperCase()
  if (key === '?') return '/'
  if (key === ' ') return 'Space'
  if (key.length > 1) return isShortcutKey(key) ? key : undefined
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit[0-9]$/.test(code)) return code.slice(5)

  // Shift 会把 “=” 变成 “+” 等字符，存储时始终使用该键的基础键名。
  // code 不可用时仍可识别常见布局上的标点，纯修饰键不会进入此分支。
  const physical = punctuation.get(code)
  if (physical) return physical
  if (isShortcutKey(key)) return key
  if (shiftKey && key) {
    const index = '~!@#$%^&*()_+{}|:"<>?'.indexOf(key)
    if (index >= 0) return "`1234567890-=[]\\;',./"[index]
  }
}

/** 录入和触发走同一路径。这里保留 Ctrl+V 等系统组合供设置页显示冲突原因，
 * 只有经共享白名单验证并保存的组合才可能触发动作。输入法和 Meta 快捷键交给系统。
 */
export function shortcutFromEvent(event: KeyboardEvent): string | undefined {
  if (event.metaKey || event.isComposing || event.getModifierState?.('AltGraph')) return
  const key = primaryKey(event)
  if (!key) return
  // 有的布局可以直接输入问号，沿用原有 “?” 帮助入口，在所有布局下使用相同键名。
  const shift = event.shiftKey || event.key === '?'
  return (event.ctrlKey ? 'Ctrl+' : '') + (event.altKey ? 'Alt+' : '') + (shift ? 'Shift+' : '') + key
}

export function shortcutAction(event: KeyboardEvent): ShortcutAction | undefined {
  if (event.repeat || event.defaultPrevented) return
  const combo = shortcutFromEvent(event)
  // 比较完整组合，包括所有修饰键。默认打开资产库只匹配 Shift+A，
  // 裸 A 和 Ctrl+Shift+A 均不触发，除非用户明确把它们指定给某个动作。
  if (combo) return actions.find(id => active[id] === combo)
}

export function displayShortcut(combo: string): string {
  return combo === 'Shift+/' ? '?' : combo
}
