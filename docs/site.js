const $ = selector => document.querySelector(selector)
const $$ = selector => Array.from(document.querySelectorAll(selector))
const labels = {
  title: ['Ref Raven · 透明 3D 绘画参考窗', 'Ref Raven · A transparent 3D overlay for artists'],
  features: ['功能展示', 'Features'], install:['下载安装', 'Install'], guide:['使用指南', 'Guide'],
  faq:['常见问题', 'FAQ'], home:['个人主页','Homepage'], back:['返回个人主页','Back to homepage'],
  menu:['导航菜单','Navigation menu'], tagline:['把 3D 参考叠在画布上','3D references over your canvas'],
  intro:['拖入模型，转到合适的角度。复制透明 PNG 到 Krita，或锁定悬浮窗，直接沿着轮廓描线。','Drop in a model and find your angle. Paste a transparent PNG into Krita, or lock the overlay and trace the silhouette on your canvas.'],
  download:['下载 Windows 版','Download for Windows'], source:['查看源码','View source'],
  live:['实时预览','LIVE PREVIEW'], drag:['拖动箱子，试试不同角度','Drag the case to rotate'],
  canvas:['示例箱子，可拖动旋转','Interactive 3D case, drag to rotate'],
  normal:['原材质','Color'], clay:['白模','Clay'], wire:['线框','Wire'],
  less:['缩小','Zoom out'], more:['放大','Zoom in'], reset:['重置角度和缩放','Reset view'],
  export:['下载当前视角的透明 PNG','Download this view as a transparent PNG'],
  error:['当前浏览器无法启动 3D 预览，已切换为软件截图。','3D preview unavailable. Showing an app screenshot.'],
  featureTitle:['从摆放参考到落笔','From reference to first stroke'],
  enlarge:['放大查看截图','Enlarge screenshot'], close:['关闭','Close'],
  requirements:['Windows x64 · 需要支持 WebGL 2 的显卡驱动。','Windows x64 · Requires a graphics driver with WebGL 2 support.'],
  release:['查看 GitHub Release','View GitHub release'], portable:['解压后直接运行','Unzip and launch'],
  unpack:['下载 Windows 压缩包，解压整个文件夹，双击 win-unpacked 中的 Ref Raven.exe。移动时请保留同目录下的所有文件。','Extract the entire Windows ZIP. Open win-unpacked and double-click Ref Raven.exe. Keep the folder together if you move it.'],
  access:['此版本未签名。请从项目的 GitHub Releases 页面获取压缩包。','This build is unsigned. Download it from the project’s GitHub Releases page.'],
  build:['从源码启动','Run from source'],
  buildNote:['准备好 Node.js 22.12+ 和 npm，在仓库根目录依次运行以下命令。','Install Node.js 22.12+ and npm, then run these commands in the repository root.'],
  pack:['要重新生成 Windows 应用目录，运行 npm run package。','Run npm run package to build the Windows application folder.'],
  guideTitle:['第一次在 Krita 中使用','Your first session in Krita'], hotkeys:['快捷键速查','Keyboard shortcuts']
}
const photos = [
  ['overlay.png', ['透明悬浮窗','Transparent overlay'],
    ['自由旋转、平移和缩放。切换正交视图检查比例，或用白模、线框和剪影看清结构。','Rotate, pan and zoom. Check proportions in orthographic view, or study the form in clay, wireframe or silhouette mode.']],
  ['krita-paste.jpeg', ['粘贴到 Krita','Paste into Krita'],
    ['复制 PNG 后在 Krita 按 Ctrl+V。图中已隐藏白色背景层，棋盘格标出了粘贴图层的透明区域。','Copy a PNG and press Ctrl+V in Krita. With the white layer hidden, the checkerboard shows the transparent area around the pasted model.']],
  ['board.png', ['多图参考板','Reference board'],
    ['在另一个窗口排放图片和模型。双击模型调整角度，再把选中的参考送回悬浮窗。用 .raven 文件保存整组素材与排版。','Arrange images and models in a second window. Double-click a model to edit its view, then send it to the overlay. Save the assets and layout together in a .raven file.']]
]
let lang = 0, current = 0
const get = name => labels[name][lang]
function photo(index) {
  current = index
  const [file, title, body] = photos[index]
  $('#shot').src = './assets/' + file
  $('#shot').alt = title[lang] + ' · ' + body[lang]
  $$('#choices button').forEach((button,i) => button.setAttribute('aria-pressed', i === index))
}
function translate(code) {
  lang = code === 'en' ? 1 : 0
  document.documentElement.lang = lang ? 'en' : 'zh-CN'
  document.title = get('title')
  $('meta[name=description]').content = get('intro')
  $('#lang span').textContent = lang ? '中文' : 'EN'
  $('#lang').setAttribute('aria-label', lang ? '切换为中文' : 'Switch to English')
  $$('[data-t]').forEach(el => el.textContent = get(el.dataset.t))
  $$('[data-label]').forEach(el => {
    el.title = get(el.dataset.label)
    el.setAttribute('aria-label', el.title)
  })
  $('#choices').innerHTML = photos.map(([,title,description],i) =>
    `<button type="button"><span>0${i+1}</span><strong>${title[lang]}</strong><small>${description[lang]}</small></button>`).join('')
  $$('#choices button').forEach((btn,i) => btn.onclick = () => photo(i))
  photo(current)
  const {steps, shortcuts, faq} = window.ravenGuide[lang ? 'en' : 'zh']
  $('#steps').innerHTML = steps.map(({title,body})=>`<li><h3>${title}</h3><p>${body}</p></li>`).join('')
  $('#shortcuts').innerHTML = shortcuts.map(({label,keys})=>`<dt>${label}</dt><dd><kbd>${keys}</kbd></dd>`).join('')
  const opened = $$('#questions details').map(d => d.open)
  $('#questions').innerHTML = faq.map(({q,a},i)=>`<details ${opened[i]?'open':''}><summary>${q}<svg><use href="#chev"/></svg></summary><p>${a}</p></details>`).join('')
}
let chosen = new URLSearchParams(location.search).get('lang')
try { chosen ||= localStorage.getItem('raven-language') } catch {}
translate(chosen || (navigator.language.startsWith('zh') ? 'zh' : 'en'))
$('#lang').onclick = () => {
  const next = lang ? 'zh' : 'en'
  translate(next)
  try {
    localStorage.setItem('raven-language', next)
    const url = new URL(location.href)
    url.searchParams.set('lang', next)
    history.replaceState(null, '', url)
  } catch {}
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
