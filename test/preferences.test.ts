import assert from 'node:assert/strict'
import test from 'node:test'
import { common, languages, translate, type Messages } from '../shared/language.ts'
import { nativeText } from '../shared/native-messages.ts'
import { readPreferences } from '../shared/preferences.ts'
import { assetsText } from '../src/locales/assets.ts'
import { board } from '../src/locales/board.ts'
import { errors } from '../src/locales/errors.ts'
import { overlay } from '../src/locales/overlay.ts'
import { showcaseText } from '../src/locales/showcase.ts'
import { rotationText } from '../src/locales/rotation.ts'
import { copyFeedbackText } from '../src/locales/copy-feedback.ts'
import { shortcuts } from '../src/locales/shortcuts.ts'
import { applyNavigation, dragAction, gestures, navigationKeys, onNavigationChange } from '../src/navigation.ts'
import { shortcutKey } from '../src/ui.ts'

test('语言优先使用用户选择，否则按系统语言顺序匹配，导航默认 Blender', () => {
  assert.deepEqual(readPreferences(null, ['fr-CA', 'JA-jp', 'es_419']), { language: 'ja', navigation: 'blender' })
  assert.deepEqual(readPreferences([], ['zh-Hans-CN']), { language: 'zh', navigation: 'blender' })
  assert.deepEqual(readPreferences({ navigation: 'constructor', language: 'KO' }, ['fr']), {
    language: 'en', navigation: 'blender'
  })
  const saved = { language: 'ru', navigation: 'max' }
  assert.deepEqual(readPreferences(saved, ['en-US']), saved)
  assert.deepEqual(readPreferences({navigation: 'maya'}, ['es_419']), { language: 'es', navigation: 'maya' })
})

test('主进程和各窗口的六语文案均非空，参数不会缺失或重复', () => {
  const tables: Record<string, Messages> = {
    common, nativeText, assetsText, board, errors, overlay, gestures, showcaseText, shortcuts, rotationText, copyFeedbackText
  }
  const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const [name, rows] of Object.entries(tables)) {
    for (const [key, row] of Object.entries(rows)) {
      assert.equal(row.length, languages.length)
      for (const language of languages) {
        const text = translate(language, row)
        const context = [name, key, language].join('.')
        assert.ok(text.trim(), context)
        assert.deepEqual(tokens(text), tokens(row[0]), context)
      }
    }
  }
  const name = '{name} $&.obj'
  assert.ok(translate('ko', errors.readModel, { name }).includes(name))
})

test('导航切换后帮助和实际组合键同步，单纯更换模型不影响当前预设', () => {
  const mouse = { button: 1, shiftKey: false, altKey: false, ctrlKey: false }
  const updates: string[] = []
  const stop = onNavigationChange(() => updates.push(navigationKeys().orbit))
  try {
    assert.equal(dragAction(mouse, 'roll', false), 'orbit')
    applyNavigation('maya')
    applyNavigation('maya')
    assert.equal(dragAction({ ...mouse, altKey: true, button: 2 }, 'pan', false), 'zoomDiagonal')
    applyNavigation('max')
    assert.equal(dragAction(mouse, 'orbit', false), 'pan')
    assert.equal(dragAction({ ...mouse, altKey: true, ctrlKey: true }, 'pan', false), 'zoomVertical')
  } finally {
    stop()
    applyNavigation('blender')
  }
  assert.deepEqual(updates, ['Alt+左键', 'Alt+中键'])
})

test('二维参考和左键工具在三种预设下保持一致，非拉丁键盘保留快捷键', () => {
  const mouse = { button: 0, shiftKey: false, altKey: false, ctrlKey: false }
  for (const mode of ['blender', 'maya', 'max'] as const) {
    assert.equal(dragAction(mouse, 'pan', false, mode), 'pan')
    assert.equal(dragAction({ ...mouse, shiftKey: true }, 'orbit', false, mode), 'roll')
    assert.equal(dragAction({ ...mouse, button: 1, altKey: true }, 'roll', true, mode), 'pan')
    assert.equal(dragAction({ ...mouse, button: 2, altKey: true }, 'orbit', true, mode), 'pan')
  }
  assert.equal(shortcutKey({ key: 'я', code: 'KeyZ' }), 'z')
  assert.equal(shortcutKey({ key: 'A', code: 'KeyQ' }), 'a')
  assert.equal(shortcutKey({ key: '?', code: 'Slash' }), '?')
})
