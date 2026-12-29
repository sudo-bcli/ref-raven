import { app, type BrowserWindow } from 'electron'
import { readFile } from 'node:fs/promises'
import path = require('node:path')
import assert = require('node:assert/strict')
import { common, translate } from '../shared/language.js'
import type { SmokeTools } from './smoke-tools.cjs'
import smokeNavigation = require('./smoke-navigation.cjs')

type LanguageTools = Pick<SmokeTools, 'board' | 'js' | 'click' | 'until' | 'delay'> & { main: BrowserWindow }

// 从两个窗口交替选择语言。独立列出常用按钮的预期文字，避免翻译键取错时
// 恰好用相同的错误键生成断言。中文放到最后，保证后续测试仍使用默认界面。
const cases = [
  ['ja', 'PNG をコピー', 'ボードを保存'],
  ['en', 'Copy PNG', 'Save board'],
  ['ko', 'PNG 복사', '보드 저장'],
  ['es', 'Copiar PNG', 'Guardar tablero'],
  ['ru', 'Копировать PNG', 'Сохранить доску'],
  ['zh', '复制 PNG', '保存参考板'],
] as const

async function smokeLanguage({ board, main, js, click, until, delay }: LanguageTools) {
  const overlayBounds = main.getBounds(), boardBounds = board.getBounds()
  const settings = path.join(app.getPath('userData'), 'preferences.json')
  const preferences = async () => JSON.parse(await readFile(settings, 'utf8')) as unknown
  const original = await js<string>(board, 'document.querySelector(".rb-item.is-selected img").src')
  const projection = await js<string>(main, 'document.querySelector("#projection").ariaPressed')

  const change = (win: BrowserWindow, selector: string, value: string) => js<void>(win, `(() => {
    const select = document.querySelector(${JSON.stringify(selector)})
    select.value = ${JSON.stringify(value)}
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)

  // 根节点本身设置了 overflow:hidden，只检查文档宽度会漏掉被裁剪的工具栏。
  // 同时检查浮动面板坐标和内部滚动宽度，允许小数像素舍入带来 1px 差异。
  async function fits(win: BrowserWindow, selectors: string, locale: string) {
    const overflow = await js<string[]>(win, `Array.from(document.querySelectorAll(${JSON.stringify(selectors)}))
      .filter(el => {
        const rect = el.getBoundingClientRect()
        return rect.left < -1 || rect.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1
      }).map(el => el.id || el.className || el.textContent)`)
    assert.deepEqual(overflow, [], `工具栏应适应最小窗口（${locale}）`)
  }

  try {
    main.setBounds({...overlayBounds, width: 364, height: 290})
    board.setBounds({...boardBounds, width: 680, height: 450})
    await until(main, 'Math.abs(innerWidth - 364) <= 2')
    await until(board, 'Math.abs(innerWidth - 680) <= 2')
    await click(main, '#settings')
    await until(main, '!document.querySelector(".display-menu").hidden')
    await js(main, 'document.querySelector("#stage").dataset.smokeLanguage = "original"')

    for (const [index, [code, copy, save]] of cases.entries()) {
      await change(index % 2 ? board : main, 'select#language', code)
      const lang = code === 'zh' ? 'zh-CN' : code
      const synced = `document.documentElement.lang === '${lang}' &&
        document.querySelector('#language').value === '${code}'`
      await Promise.all([until(main, synced), until(board, synced)])
      const sample = translate(code, common.example)
      const language = translate(code, common.language)
      const overlayText = await js(main, `[
        document.querySelector('#language').getAttribute('aria-label'),
        document.querySelector('#copy span').textContent,
        document.querySelector('.filename b').textContent,
        document.querySelector('#projection').ariaPressed,
        document.querySelector('#stage').dataset.smokeLanguage,
        document.querySelector('.display-menu').hidden
      ]`)
      assert.deepEqual(overlayText, [language, copy, sample, projection, 'original', false])

      // 选中项、预览地址和实际解码结果都必须保留，不能通过重建整张参考板切换语言。
      const boardText = await js(board, `(() => {
        const image = document.querySelector('.rb-item.is-selected img')
        return [
          document.querySelector('#language').getAttribute('aria-label'),
          document.querySelector('[data-action=save]').title,
          document.querySelector('.rb-title').title,
          document.querySelector('.rb-label').title,
          document.querySelectorAll('.rb-item').length,
          image?.alt, image?.src, image?.naturalWidth > 0
        ]
      })()`)
      assert.deepEqual(boardText, [
        language, save + ' (Ctrl+S)', translate(code, common.board), sample, 1, sample, original, true
      ])
      await fits(main, '.titlebar, .actions, .display-menu, .modes button, .overlay-navigation', code)
      await fits(board, '.rb-top, .rb-tools, .rb-panel', code)
      assert.deepEqual(await preferences(), {language: code, navigation: 'blender'})
    }

    // select.value 在派发 change 之前就已经改变，不能用它判断 IPC 是否完成。
    // 等待主进程广播后才会改变的帮助行，再检查提示、其他手势和偏好文件。
    for (const [mode, orbit, pan, zoom] of [
      ['maya', 'Alt+左键', 'Alt+中键', '滚轮 / Alt+右键'],
      ['max', 'Alt+中键', '中键', '滚轮 / Ctrl+Alt+中键'],
      ['blender', '中键', 'Shift+中键', '滚轮 / Ctrl+中键'],
    ] as const) {
      await change(main, '.navigation-mode', mode)
      await until(main, `document.querySelector('[data-key=orbit]').textContent === '${orbit}'`)
      const controls = await js(main, `[
        document.querySelector('.navigation-mode').value,
        document.querySelector('[data-key=pan]').textContent,
        document.querySelector('[data-key=zoom]').textContent,
        document.querySelector('.hint').textContent
      ]`)
      assert.deepEqual(controls, [mode, pan, zoom, `${orbit}旋转 · ${pan}平移 · 滚轮缩放`])
      assert.deepEqual(await preferences(), {language: 'zh', navigation: mode})
      await smokeNavigation({main, js, click, until}, mode)
    }
    console.log('six languages, compact toolbars, navigation preferences and mouse gestures OK')
  } finally {
    // 即使断言失败，也尽力恢复默认偏好和原始窗口。后续双击、拖动测试依赖
    // 原来的参考板尺寸和焦点，需等渲染层收到 resize 后再继续。
    await Promise.allSettled([
      change(main, 'select#language', 'zh'),
      change(main, '.navigation-mode', 'blender'),
      js(main, `(() => {
        delete document.querySelector('#stage').dataset.smokeLanguage
        window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))
      })()`),
    ])
    main.setBounds(overlayBounds)
    board.setBounds(boardBounds)
    board.focus()
    await delay(180)
  }
}

export = smokeLanguage
