import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultShortcuts, isReservedShortcut, isShortcuts } from '../shared/shortcuts.ts'
import {
  applyShortcuts, currentShortcuts, displayShortcut, onShortcutsChange, shortcutAction, shortcutFromEvent
} from '../src/shortcuts.ts'

// 这些用例只检查键值、修饰键和按键状态，Node 环境无需启动 Electron。
function press(key: string, code: string, options: Partial<KeyboardEvent> = {}) {
  return {key, code, ...options} as KeyboardEvent
}
const shift = {shiftKey: true}
const ctrl = {ctrlKey: true}
const alt = {altKey: true}

test('只接受完整且无冲突的快捷键，拒绝未知命令、别名和非规范排序', () => {
  assert.equal(isShortcuts(defaultShortcuts), true)
  for (const assets of ['A', 'Ctrl+Shift+A', 'Ctrl+Alt+Shift+9', 'F11', 'Alt+F12', 'Shift+=', ';', '\\']) {
    assert.equal(isShortcuts({...defaultShortcuts, assets}), true, assets)
  }
  for (const assets of ['S', 'Ctrl+B', 'Shift+/', 'Shift+Ctrl+A', 'Ctrl+Ctrl+A', 'Meta+A', 'Control+A',
    '', 'Alt', '+', 'Shift++', 'a', '?', 'F0', 'F13', 'KeyA', 'A ', 'A\n', 'constructor', 5, null]) {
    assert.equal(isShortcuts({...defaultShortcuts, assets}), false, String(assets))
  }
  for (const value of [null, [], {}, {assets: 'A'}, Object.create(defaultShortcuts),
    {...defaultShortcuts, extra: 'X'}, {...defaultShortcuts, [Symbol()]: 'X'}]) {
    assert.equal(isShortcuts(value), false)
  }
})

test('保留键可录入以显示原因，不能写入偏好', () => {
  for (const combo of ['Ctrl+Alt+R', 'Ctrl+V', 'Ctrl+Shift+V', 'Alt+F4', 'Ctrl+F4', 'Ctrl+W',
    'Ctrl+R', 'Ctrl+Shift+R', 'Ctrl+Shift+I', 'Ctrl+Shift+J', 'Ctrl+Shift+C', 'F5', 'F12',
    'Escape', 'Enter', 'Tab', 'Space', 'Backspace', 'Delete', 'Shift+Tab']) {
    assert.equal(isReservedShortcut(combo), true, combo)
    assert.equal(isShortcuts({...defaultShortcuts, assets: combo}), false, combo)
  }
  assert.equal(shortcutFromEvent(press('r', 'KeyR', {...ctrl, ...alt})), 'Ctrl+Alt+R')
  assert.equal(shortcutFromEvent(press('v', 'KeyV', ctrl)), 'Ctrl+V')
  assert.equal(shortcutFromEvent(press('F4', 'F4', alt)), 'Alt+F4')
  assert.equal(shortcutFromEvent(press(' ', 'Space')), 'Space')
  assert.equal(shortcutFromEvent(press('Tab', 'Tab', shift)), 'Shift+Tab')
})

test('默认资产库只响应 Shift+A，展示与保存、参考板与发送互不干扰', () => {
  assert.equal(shortcutAction(press('a', 'KeyA')), undefined)
  assert.equal(shortcutAction(press('A', 'KeyA')), undefined) // 仅打开 Caps Lock
  assert.equal(shortcutAction(press('A', 'KeyA', shift)), 'assets')
  assert.equal(shortcutAction(press('A', 'KeyA', {...ctrl, ...shift})), undefined)
  assert.equal(shortcutAction(press('s', 'KeyS')), 'showcase')
  assert.equal(shortcutAction(press('s', 'KeyS', ctrl)), 'save')
  assert.equal(shortcutAction(press('b', 'KeyB')), 'board')
  assert.equal(shortcutAction(press('b', 'KeyB', ctrl)), 'send')
  assert.equal(shortcutAction(press('b', 'KeyB', {repeat: true})), undefined)
  assert.equal(shortcutAction(press('b', 'KeyB', {defaultPrevented: true})), undefined)
})

test('俄语布局回落到物理键，拉丁布局按字母识别，问号保留帮助入口', () => {
  assert.equal(shortcutAction(press('Ф', 'KeyA', shift)), 'assets')
  assert.equal(shortcutAction(press('ы', 'KeyS', ctrl)), 'save')
  assert.equal(shortcutAction(press('A', 'KeyQ', shift)), 'assets')
  assert.equal(shortcutAction(press('?', 'Slash', shift)), 'help')
  assert.equal(shortcutAction(press('?', 'Digit7', shift)), 'help')
  assert.equal(shortcutAction(press('?', 'Slash')), 'help')
  assert.equal(shortcutAction(press('/', 'Slash')), undefined)
  assert.equal(displayShortcut('Shift+/'), '?')
  assert.equal(displayShortcut('Shift+A'), 'Shift+A')
})

test('标点、数字和功能键采用统一顺序，修饰键本身和输入法事件不生成快捷键', () => {
  const all = {...ctrl, ...alt, ...shift}
  assert.equal(shortcutFromEvent(press('!', 'Digit1', all)), 'Ctrl+Alt+Shift+1')
  assert.equal(shortcutFromEvent(press('+', 'Equal', shift)), 'Shift+=')
  assert.equal(shortcutFromEvent(press(':', '', shift)), 'Shift+;')
  assert.equal(shortcutFromEvent(press('F8', 'F8', all)), 'Ctrl+Alt+Shift+F8')
  for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'Dead', 'Process']) {
    assert.equal(shortcutFromEvent(press(key, key + 'Left', all)), undefined)
  }
  assert.equal(shortcutFromEvent(press('s', 'KeyS', {metaKey: true})), undefined)
  assert.equal(shortcutFromEvent(press('s', 'KeyS', {isComposing: true})), undefined)
})

test('应用完整设置后才启用自定义组合，重复设置和后续草稿修改均不触发通知', () => {
  const updates: string[] = []
  const stop = onShortcutsChange(() => updates.push(currentShortcuts().assets))
  try {
    const draft = {...defaultShortcuts, assets: 'Ctrl+Shift+A'}
    applyShortcuts(draft)
    applyShortcuts({...draft})
    draft.assets = 'A'
    assert.equal(currentShortcuts().assets, 'Ctrl+Shift+A')
    assert.equal(shortcutAction(press('A', 'KeyA', shift)), undefined)
    assert.equal(shortcutAction(press('A', 'KeyA', {...ctrl, ...shift})), 'assets')
    applyShortcuts({...draft, assets: 'Ctrl+V'})
    assert.equal(currentShortcuts().assets, 'Ctrl+Shift+A')
  } finally {
    stop()
    applyShortcuts(defaultShortcuts)
  }
  assert.deepEqual(updates, ['Ctrl+Shift+A'])
})
