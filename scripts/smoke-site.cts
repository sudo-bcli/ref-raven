import assert = require('node:assert/strict')
import { stat } from 'node:fs/promises'
import path = require('node:path')
import { pathToFileURL } from 'node:url'
import { BrowserWindow } from 'electron'

// 单独列出语言控件与主按钮的期望值。即使翻译表错位，仍能发现页面实际显示的语言不对。
const labels = [
  ['zh', '网站语言', '下载 Windows 版'],
  ['ja', 'サイトの言語', 'Windows 版をダウンロード'],
  ['en', 'Site language', 'Download for Windows'],
  ['ko', '사이트 언어', 'Windows용 다운로드'],
  ['es', 'Idioma del sitio', 'Descargar para Windows'],
  ['ru', 'Язык сайта', 'Скачать для Windows'],
] as const

interface SiteState {
  language: string
  picker: string
  download: string
  saved: string | null
  translated: boolean
  workflow: boolean
  photo: boolean
  faq: boolean
  width: number
  overflow: number
}

/** 在隔离的内存分区测试真实静态页面。不使用应用的预加载脚本、用户偏好或外部站点。 */
async function smokeSite() {
  const page = path.resolve(__dirname, '../../docs/index.html')
  const directory = new URL('.', pathToFileURL(page)).href
  const win = new BrowserWindow({
    width: 360, height: 760, frame: false, show: false, useContentSize: true,
    webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, partition: 'smoke-site' }
  })
  const contents = win.webContents
  function js<T>(source: string): Promise<T> {
    return contents.executeJavaScript(source)
  }
  try {
    // 三个文件都应随着静态站点一起提交。直接查文件元数据，不为测试强制播放
    // H.264 或下载 GIF，兼容没有对应解码器的 Electron 发行版。
    const media = 'assets/ref-raven-workflow'
    for (const ext of ['mp4', 'gif', 'jpg']) {
      const file = media + '.' + ext
      const info = await stat(path.resolve(path.dirname(page), file))
      assert.ok(info.isFile() && info.size > 0, file)
      if (ext === 'mp4') assert.ok(info.size < 20_000_000, '主页演示视频应小于 20 MB')
    }
    let gifRequests = 0
    // 仅放行本地 docs 资源及页面内嵌数据。测试只读取下载按钮文字，不点击外链或导出按钮。
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', event => event.preventDefault())
    contents.session.webRequest.onBeforeRequest(({ url }, done) => {
      if (url === directory + media + '.gif') gifRequests++
      done({ cancel: !url.startsWith(directory) && !/^(data|blob):/.test(url) })
    })
    await win.loadFile(page, { query: { lang: 'zh-CN' } })
    assert.deepEqual(await js<string[]>('Array.from(document.querySelector("#lang").options, o => o.value)'),
      labels.map(([code]) => code))
    assert.ok(await js<boolean>(`(() => {
      const video = document.querySelector('#workflow-video')
      const base = new URL(${JSON.stringify(media)}, location.href).href
      const links = Array.from(document.querySelectorAll('.workflow-links a'))
      const download = ext => links.some(a => a.hasAttribute('download') && a.href === base + ext)
      return video.src === base + '.mp4' && video.poster === base + '.jpg' &&
        video.controls && video.muted && video.loop && video.playsInline &&
        !video.autoplay && video.preload === 'none' && video.paused &&
        download('.mp4') && download('.gif') &&
        links.some(a => !a.hasAttribute('download') && a.href === base + '.gif')
    })()`), '录屏源、海报、播放属性或下载链接不正确')
    // 先选第三张截图、展开非首个问题和移动导航，再切换语言。重建整个页面、重新
    // 初始化图库或清空 FAQ 的实现都会丢掉当前状态。等待图片解码也能检查资源路径。
    await js<void>(`(async () => {
      document.querySelectorAll('#choices button')[2].click()
      document.querySelectorAll('#questions summary')[1].click()
      document.querySelector('.mobile').click()
      await document.querySelector('#shot').decode()
      await document.fonts.ready
    })()`)
    for (const [code, picker, download] of labels) {
      const state = await js<SiteState>(`(() => {
        const find = selector => document.querySelector(selector)
        const lang = find('#lang')
        lang.value = ${JSON.stringify(code)}
        lang.dispatchEvent(new Event('change', { bubbles: true }))
        const { labels, photos, faq } = window.ravenGuide[lang.value]
        const shot = find('#shot')
        const question = document.querySelectorAll('#questions details')[1]
        const workflow = find('#workflow')
        const player = find('.workflow-player').getBoundingClientRect()
        const caption = find('#workflow figcaption').getBoundingClientRect()
        const html = document.documentElement
        return {
          language: html.lang,
          picker: lang.getAttribute('aria-label'),
          download: find('[data-t=download]').textContent,
          saved: localStorage.getItem('raven-language'),
          translated: document.title === labels.title &&
            find('meta[name=description]').content === labels.description &&
            Array.from(document.querySelectorAll('[data-t]')).every(el =>
              el.textContent && el.textContent === labels[el.dataset.t]) &&
            Array.from(document.querySelectorAll('[data-label]')).every(el =>
              el.title && el.title === labels[el.dataset.label] && el.getAttribute('aria-label') === el.title),
          workflow: player.width > 0 && Math.abs(player.height * 1.6 - player.width) < 1 &&
            caption.top >= player.bottom && workflow.scrollWidth <= workflow.clientWidth &&
            find('#workflow-title').textContent === labels.workflowTitle &&
            find('#workflow-description').textContent.includes('Ctrl+V'),
          photo: shot.src.endsWith('/assets/board.png') && shot.naturalWidth > 0 &&
            shot.alt === photos[2].alt && find('#lightbox img').alt === shot.alt &&
            document.querySelectorAll('#choices button')[2].getAttribute('aria-pressed') === 'true',
          faq: question.open && question.querySelector('summary span').textContent === faq[1].q &&
            question.querySelector('p').textContent === faq[1].a,
          width: html.clientWidth,
          overflow: html.scrollWidth - html.clientWidth
        }
      })()`)
      assert.equal(state.language, code === 'zh' ? 'zh-CN' : code)
      assert.equal(state.picker, picker)
      assert.equal(state.download, download)
      assert.equal(state.saved, code)
      assert.ok(state.translated && state.workflow && state.photo && state.faq, JSON.stringify(state))
      assert.ok(state.width > 0 && state.width <= 375 && state.overflow === 0, JSON.stringify(state))
    }
    // 有无 H.264 解码器都模拟一次媒体错误。只检查备用海报与链接，不打开新标签页。
    assert.ok(await js<boolean>(`(async () => {
      const video = document.querySelector('#workflow-video')
      video.dispatchEvent(new Event('error'))
      const link = document.querySelector('#workflow-fallback')
      const image = link.querySelector('img')
      image.loading = 'eager'
      await image.decode()
      return video.hidden && !link.hidden && link.clientWidth > 0 &&
        link.href === new URL(${JSON.stringify(media + '.gif')}, location.href).href &&
        link.textContent.trim() === window.ravenGuide.ru.labels.workflowOpen &&
        image.src === video.poster && image.naturalWidth > 0 && image.naturalWidth * 10 === image.naturalHeight * 16
    })()`), '视频无法播放时未显示 GIF 入口或海报比例异常')
    assert.equal(gifRequests, 0, '未点击 GIF 链接时不应自动加载动图')
    // 最后手动选择了俄语。地区参数应覆盖当次显示语言，但不能改写下次访问的偏好。
    await win.loadFile(page, { query: { lang: 'ja_JP' } })
    assert.equal(await js<string>('document.documentElement.lang'), 'ja')
    assert.equal(await js<string>('localStorage.getItem("raven-language")'), 'ru')
    await win.loadFile(page)
    assert.equal(await js<string>('document.documentElement.lang'), 'ru')
    assert.equal(await js<string>('document.querySelector("#lang").value'), 'ru')
    console.log('site languages, workflow media, narrow layout, gallery, FAQ and preferences OK')
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

export = smokeSite
