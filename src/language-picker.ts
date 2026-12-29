import { Globe, createElement } from 'lucide'
import { common, isLanguage, languageNames, languages } from '../shared/language.ts'
import { currentLanguage, onLanguageChange, t } from './i18n.ts'
import type { CommonServices } from './types.ts'
import './language-picker.css'

/** 用原生 select 提供键盘和读屏支持。语言名称始终用本地文字，
 * 用户即使误选了陌生语言，也能通过地球图标和熟悉的文字切回。
 */
export function mountLanguagePicker(slot: HTMLElement, toast: CommonServices['toast']) {
  const select = document.createElement('select')
  select.id = 'language'
  for (const code of languages) {
    const option = new Option(languageNames[code], code)
    option.lang = code === 'zh' ? 'zh-CN' : code
    select.add(option)
  }
  slot.replaceChildren(createElement(Globe, { 'aria-hidden': 'true' }), select)

  function refresh() {
    select.value = currentLanguage()
    select.title = t(common.language) + ' · ' + languageNames[currentLanguage()]
    select.setAttribute('aria-label', t(common.language))
  }
  refresh()
  onLanguageChange(refresh)

  // 输入语言首字母和按空格展开下拉框时，不应触发描图、平移等全局操作。
  select.addEventListener('keydown', event => event.stopPropagation())
  select.addEventListener('change', async () => {
    const code = select.value
    if (!isLanguage(code)) return refresh()
    select.blur()
    try {
      // 主进程统一通知所有窗口。如果写入偏好失败，仍允许本次会话使用所选语言。
      if (!await window.raven.setLanguage(code)) toast(t(common.temporary))
    } catch {
      refresh()
      toast(t(common.temporary))
    }
  })
}
