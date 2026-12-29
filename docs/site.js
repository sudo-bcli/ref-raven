const $ = selector => document.querySelector(selector)
const $$ = selector => Array.from(document.querySelectorAll(selector))
const languages = window.ravenGuide
const picker = $('#lang')
const images = ['overlay.png', 'krita-paste.jpeg', 'board.png']
let current = 0

// 来自分享链接、浏览器和本地存储的语言都可能包含地区或脚本名，例如 es-MX、zh-Hans。
// 只接受语言表自己的键，未知值统一回退到英语。分享链接只改变本页，不改写已保存的偏好。
function preferredLanguage() {
  let requested = new URLSearchParams(location.search).get('lang')
  try { requested ||= localStorage.getItem('raven-language') } catch { /* 隐私模式可能禁用存储。 */ }
  const code = (requested || navigator.language || 'en').trim().toLowerCase().split(/[-_]/, 1)[0]
  return Object.hasOwn(languages, code) ? code : 'en'
}

// 仅初始化一次固定骨架。翻译内容全部通过 textContent 或属性写入，
// 让语言切换保留原有 DOM、焦点、FAQ 开合状态和截图选择。
function buildGuide() {
  const { steps, shortcuts, faq } = languages.en
  $('#choices').innerHTML = images.map((_, i) =>
    `<button type="button"><span>0${i + 1}</span><strong></strong><small></small></button>`).join('')
  $$('#choices button').forEach((button, i) => button.onclick = () => photo(i))
  $('#steps').innerHTML = '<li><h3></h3><p></p></li>'.repeat(steps.length)
  $('#shortcuts').innerHTML = '<dt></dt><dd><kbd></kbd></dd>'.repeat(shortcuts.length)
  $('#questions').innerHTML =
    '<details><summary><span></span><svg aria-hidden="true"><use href="#chev"/></svg></summary><p></p></details>'.repeat(faq.length)
}

function photo(index) {
  current = index
  const shot = $('#shot')
  const src = './assets/' + images[index]
  if (shot.getAttribute('src') !== src) shot.src = src
  shot.alt = languages[picker.value].photos[index].alt
  $('#lightbox').setAttribute('aria-label', languages[picker.value].photos[index].title)
  $('#lightbox img').alt = shot.alt
  $$('#choices button').forEach((button, i) => button.setAttribute('aria-pressed', i === index))
}

function translate(code) {
  picker.value = code
  const { labels, photos, steps, shortcuts, faq } = languages[code]
  document.documentElement.lang = code === 'zh' ? 'zh-CN' : code
  document.title = labels.title
  $('meta[name=description]').content = labels.description
  $$('[data-t]').forEach(el => el.textContent = labels[el.dataset.t])
  $$('[data-alt]').forEach(el => el.alt = labels[el.dataset.alt])
  $$('[data-label]').forEach(el => {
    el.title = labels[el.dataset.label]
    el.setAttribute('aria-label', el.title)
  })
  $$('#choices button').forEach((button, i) => {
    button.querySelector('strong').textContent = photos[i].title
    button.querySelector('small').textContent = photos[i].body
  })
  photo(current)
  $$('#steps li').forEach((step, i) => {
    step.querySelector('h3').textContent = steps[i].title
    step.querySelector('p').textContent = steps[i].body
  })
  $$('#shortcuts dt').forEach((dt, i) => dt.textContent = shortcuts[i].label)
  $$('#shortcuts kbd').forEach((kbd, i) => kbd.textContent = shortcuts[i].keys)
  $$('#questions details').forEach((detail, i) => {
    detail.querySelector('summary span').textContent = faq[i].q
    detail.querySelector('p').textContent = faq[i].a
  })
}

buildGuide()
translate(preferredLanguage())
picker.onchange = () => {
  const next = picker.value
  translate(next)
  // 两个持久化渠道相互独立。即使禁用存储，也可复制带语言参数的页面链接。
  try { localStorage.setItem('raven-language', next) } catch { /* 当前页面仍能切换语言。 */ }
  try {
    const url = new URL(location.href)
    url.searchParams.set('lang', next)
    history.replaceState(history.state, '', url)
  } catch { /* 本地文件预览时浏览器可能不允许改写 URL。 */ }
}

function toggle(open) {
  $('.mobile').setAttribute('aria-expanded', open)
  $('#navigation').classList.toggle('open', open)
}
$('.mobile').onclick = () => toggle(!$('#navigation').classList.contains('open'))
$('#navigation').onclick = () => toggle(false)
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false) })
$('#preview').onclick = () => {
  $('#lightbox img').src = $('#shot').src
  $('#lightbox img').alt = $('#shot').alt
  $('#lightbox').showModal()
}
$('#lightbox').onclick = () => $('#lightbox').close()
function fallback() {
  $('#case').hidden = true
  $('#fallback').hidden = false
  $('.error').hidden = false
  for (const node of $$('.controls, .hint, .marker, .id')) node.hidden = true
}
try {
  const demo = window.mountCaseDemo($('#case'))
  $$('[data-mode]').forEach(button => button.onclick = () => {
    demo.setMode(button.dataset.mode)
    $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b === button))
  })
  $$('[data-zoom]').forEach(button => button.onclick = () => demo.zoom(Number(button.dataset.zoom)))
  $('#reset').onclick = () => demo.reset()
  $('#export').onclick = async () => {
    try {
      const url = URL.createObjectURL(await demo.exportPng())
      const link = document.createElement('a')
      link.href = url
      link.download = 'Ref-Raven-RF01.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch { fallback() }
  }
} catch { fallback() }

// 录屏与首屏的 WebGL 示例独立，任一媒体不可用时仍能操作另一处。
// 只在初次打开时绑定事件，语言切换仅更新说明，不重载媒体或重置播放位置。
function mountWorkflow() {
  const video = $('#workflow-video')
  const gif = $('#workflow-fallback')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let visible = false, userPaused = false, pagePausing = false

  function pause() {
    if (video.paused) return
    pagePausing = true
    video.pause()
  }
  function update() {
    if (video.hidden) return
    if (!visible || document.hidden) return pause()
    // 浏览器若限制自动播放，保留原生播放键供用户启动。手动暂停或打开声音后，
    // 滚回本区也不擅自恢复播放。
    if (reduced.matches || userPaused || !video.muted || !video.paused) return
    video.play().catch(error => {
      if (error.name === 'NotSupportedError') showGIF()
    })
  }
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
        const entry = entries[entries.length - 1]
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.2
        update()
      }, {threshold: [0, 0.2]})
    : null

  function showGIF() {
    // GIF 无法通过原生视频控件暂停。沿用海报和画幅，只有用户直接打开或下载
    // 才会请求动图，避免同时下载两套大文件，也尊重减少动态效果的设置。
    observer?.disconnect()
    pause()
    video.hidden = true
    gif.hidden = false
  }
  video.addEventListener('error', showGIF)
  if (video.error || !video.canPlayType?.('video/mp4')) return showGIF()
  video.addEventListener('play', () => { userPaused = false })
  video.addEventListener('pause', () => {
    if (!pagePausing) userPaused = true
    pagePausing = false
  })
  reduced.addEventListener('change', () => reduced.matches ? pause() : update())
  document.addEventListener('visibilitychange', update)
  observer?.observe(video)
}
mountWorkflow()
