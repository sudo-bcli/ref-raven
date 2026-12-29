import assert = require('node:assert/strict')
import { copyFile, mkdir, mkdtemp, readFile, utimes, writeFile } from 'node:fs/promises'
import path = require('node:path')
import { dialog, type BaseWindow, type BrowserWindow, type OpenDialogOptions } from 'electron'
import type { RavenWindow, WindowKind } from '../electron/bridge.js'
import type { SmokeTools } from './smoke-tools.cjs'
import makePreviewFolder = require('./smoke-models.cjs')

type AssetTools = Pick<SmokeTools, 'board' | 'js' | 'click' | 'until' | 'delay' | 'out'> & {
  main: BrowserWindow
  windows: ReadonlyMap<WindowKind, RavenWindow>
}

/** 用独立目录保证每次测试恰好有三项模型。保留样本便于排查，不清空旧测试目录。 */
async function makeFolder(out: AssetTools['out']) {
  assert.equal(out('library-'), path.resolve('.smoke', 'library-'))
  const folder = await mkdtemp(out('library-'))
  const sub = path.join(folder, '子目录')
  await mkdir(sub)
  await Promise.all([
    writeFile(path.join(folder, 'Pyramid.obj'), 'v -1 0 0\nv 1 0 0\nv 0 0 1\nv 0 2 0\nf 1 2 4\nf 2 3 4\nf 3 1 4\nf 3 2 1\n'),
    writeFile(path.join(sub, 'Triangle.obj'), 'v -1 -1 0\nv 1 -1 0\nv 0 1 0\nf 1 2 3\n'),
    writeFile(path.join(sub, 'Broken.obj'), '# no vertices or faces\n'),
    copyFile(path.resolve(__dirname, '../../electron/icon.png'), path.join(folder, 'Unrelated.png'))
  ])
  return folder
}

// 只替换主进程的原生目录对话框。首次选择测试目录，第二次模拟取消，
// 目录遍历、偏好写入、重新读取和跨窗口加载都经过应用本身的实现。
async function smokeAssets(tools: AssetTools) {
  const folder = await makeFolder(tools.out)
  const original = dialog.showOpenDialog
  const calls: OpenDialogOptions[] = []
  dialog.showOpenDialog = async (...args: [OpenDialogOptions] | [BaseWindow, OpenDialogOptions]) => {
    calls.push(args.length === 1 ? args[0] : args[1])
    return calls.length === 1 ? { canceled: false, filePaths: [folder] } : { canceled: true, filePaths: [] }
  }
  try {
    await checkAssets(tools, folder, calls)
    assert.equal(calls.length, 2, '恢复目录时不应重新弹出选择对话框')
    for (const options of calls) assert.ok(options.properties?.includes('openDirectory'))
  } finally {
    dialog.showOpenDialog = original
  }
}

async function checkAssets({ main, board, windows, js, click, until, delay, out }: AssetTools,
  folder: string, calls: OpenDialogOptions[]) {
  const boardCount = () => js<number>(board, 'document.querySelectorAll(".rb-item").length')
  assert.equal(await boardCount(), 5)
  const boardState = () => js<string[][]>(board, `Array.from(document.querySelectorAll('.rb-item'),
    item => [item.querySelector('img').src, item.style.cssText])`)
  const initialBoard = await boardState()
  const title = 'document.querySelector(".filename b").textContent'
  const ready = 'document.querySelector(".loading").hidden'
  const stage = 'document.querySelector("#stage")'
  const previous = await js<string>(main, title)
  await js(main, `${stage}.dataset.beforeLibrary = 'true'`)

  // 第一次打开需要异步创建子窗口。关闭按钮应只隐藏窗口，之后仍复用同一实例。
  async function waitPanel(visible: boolean) {
    const start = Date.now()
    while (Date.now() - start < 8000) {
      const panel = windows.get('assets')
      if (panel && !panel.isDestroyed() && panel.isVisible() === visible) return panel
      await delay(50)
    }
    throw new Error(visible ? '等待资产窗口打开超时' : '等待资产窗口隐藏超时')
  }
  const chooserReady = `!document.querySelector("#asset-choose").disabled &&
    document.querySelector(".asset-list").getAttribute("aria-busy") === "false"`
  const chosenName = 'document.querySelector("#asset-choose span").textContent'
  const preference = out('asset-folder.json')
  assert.equal(preference, path.resolve('.smoke', 'asset-folder.json'))
  async function checkPreference(expected: string) {
    assert.deepEqual(JSON.parse(await readFile(preference, 'utf8')), { folder: expected })
  }
  async function openPanel() {
    await click(main, '#assets')
    const panel = await waitPanel(true)
    await panel.loaded
    await until(panel, `${chooserReady} &&
      document.querySelectorAll('[data-sample] .asset-thumb[data-state=ready] img').length === 3`)
    return panel
  }
  let panel = await openPanel()
  async function recreatePanel() {
    // 与隐藏后再次显示区分开来。必须先销毁整个渲染进程页面，排除沿用旧列表的可能。
    const previous = panel
    previous.destroy()
    for (let i = 0; i < 100 && windows.has('assets'); i++) await delay(20)
    assert.ok(!windows.has('assets'), '旧的资产窗口尚未释放')
    panel = await openPanel()
    assert.notEqual(panel, previous)
  }
  async function chooseFolder() {
    const before = calls.length
    await click(panel, '#asset-choose')
    // 取消后列表没有变化，必须确认按钮确实已触发原生对话框，并等待异步处理完成。
    for (let i = 0; i < 100 && calls.length === before; i++) await delay(20)
    assert.equal(calls.length, before + 1)
    await until(panel, chooserReady)
  }
  assert.equal(await js(main, title), previous)

  async function shot(win: BrowserWindow, file: string) {
    await delay(220)
    const image = await win.webContents.capturePage()
    assert.ok(!image.isEmpty(), file)
    await writeFile(out(file), image.toPNG())
  }
  async function doubleClick(element: string) {
    await js(panel, `${element}.dispatchEvent(new MouseEvent('dblclick', {
      bubbles: true, cancelable: true, detail: 2, button: 0
    }))`)
  }
  async function checkModel(name: string) {
    await until(main, `${ready} && ${title}.includes(${JSON.stringify(name)})`)
    assert.ok(await js(main, `${stage}.dataset.beforeLibrary === 'true' &&
      ${stage}.width > 0 && ${stage}.height > 0 && !document.querySelector('#projection').hidden`))
    assert.equal(await boardCount(), 5, '资产双击只应替换当前模型，不能同时加入参考板')
    assert.deepEqual(await boardState(), initialBoard, '生成缩略图或切换资产不能改变参考板预览与排版')
  }
  await shot(panel, 'library.png')
  for (const [id, name] of [['case', '探险箱'], ['raven', '乌鸦'], ['spear', '长矛']]) {
    await doubleClick(`document.querySelector('[data-sample="${id}"]')`)
    await checkModel(name)
    if (id !== 'case') await shot(main, id + '.png')
  }

  const rows = `Array.from(document.querySelectorAll('.asset-row:not([data-sample])'))
    .filter(el => el.getClientRects().length)`
  const row = (name: string) => `${rows}.find(el => el.textContent.includes(${JSON.stringify(name)}))`

  // 缩略图只在可见区域渲染。先滚动目标行，再等待对应图片解码，不能要求整个目录
  // 同时存在 img。失败行也必须保留图标和可用的双击入口。
  async function showThumbnail(name: string) {
    const thumb = `${row(name)}?.querySelector('.asset-thumb')`
    await until(panel, `!!${thumb}`)
    await js(panel, `${thumb}.scrollIntoView({ block: 'nearest', inline: 'nearest' })`)
    return thumb
  }
  async function checkFallback() {
    const thumb = await showThumbnail('Broken')
    await until(panel, `${thumb}?.dataset.state === 'failed' &&
      ${thumb}.querySelector('svg')?.getClientRects().length > 0`)
    assert.ok(await js(panel, `!${thumb}.querySelector('img') && !${row('Broken')}.disabled`))
  }
  async function thumbnailInfo(name: string) {
    const thumb = await showThumbnail(name)
    const image = `${thumb}?.querySelector('img')`
    try {
      await until(panel, `${thumb}?.dataset.state === 'ready' && ${image}?.naturalWidth > 0 &&
        ${image}.getBoundingClientRect().width > 0`)
    } catch (error) {
      console.log('thumbnail diagnostics', name, await js(panel, `[document.visibilityState,
        ...Array.from(document.querySelectorAll('.asset-row .asset-thumb'), el =>
          [el.parentElement.title,el.dataset.state,el.dataset.source,el.clientWidth,el.clientHeight,el.querySelector('img')?.naturalWidth])]`))
      await shot(panel, 'thumbnail-debug.png')
      throw error
    }
    // 临时 URL 即使对应相同图片也可能不同。读取实际像素，把透明度缩成 32×32 的
    // 轮廓，既能发现空白缩略图，也能识别不同文件错误地共用了同一个缓存。
    // 同一任务内读取来源和像素。统计不透明部分的平均红蓝通道差，材质由暖色
    // 改为蓝色后，即使模型轮廓没变也能验证拿到的新图确实应用了材质。
    const info = await js<{ mask: string, tint: number, source: string }>(panel, `(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 32
      const ctx = canvas.getContext('2d')
      ctx.drawImage(${image}, 0, 0, 32, 32)
      const pixels = ctx.getImageData(0, 0, 32, 32).data
      let mask = '', tint = 0, count = 0
      for (let i = 3; i < pixels.length; i += 4) {
        const visible = pixels[i] >= 128
        mask += visible ? '1' : '0'
        if (visible) {
          tint += pixels[i - 3] - pixels[i - 1]
          count++
        }
      }
      return { mask, tint: tint / count, source: ${thumb}.dataset.source }
    })()`)
    assert.ok(info.mask.includes('0') && info.mask.includes('1'), name + ' 缩略图应有可见模型及透明背景')
    return info
  }
  async function thumbnail(name: string): Promise<string> {
    return (await thumbnailInfo(name)).mask
  }
  // 允许极少量边界像素受显卡抗锯齿影响。两种测试几何体的外形差异明显大于该范围。
  function sameShape(a: string, b: string) {
    let different = 0
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) different++
    return different <= a.length * 0.01
  }

  await chooseFolder()
  await until(panel, `${rows}.length === 3 && ${chosenName} === ${JSON.stringify(path.basename(folder))}`)
  await checkPreference(folder)
  for (const name of ['Pyramid', 'Triangle', 'Broken']) assert.ok(await js(panel, `!!${row(name)}`))
  assert.equal(await js(panel, `!!${row('Unrelated')}`), false)
  assert.ok(await js(panel, `${row('Triangle')}.title.includes('子目录/')`))
  await chooseFolder()
  assert.equal(await js(panel, chosenName), path.basename(folder))
  assert.ok(await js(panel, `${rows}.length === 3 && !!${row('Triangle')} && !!${row('Pyramid')} && !!${row('Broken')}`))
  await checkPreference(folder)
  const pyramid = await thumbnail('Pyramid')
  const triangle = await thumbnail('Triangle')
  assert.ok(!sameShape(pyramid, triangle), '不同 OBJ 的缩略图轮廓不应相同')
  await checkFallback()
  await checkModel('长矛')
  await shot(panel, 'assets.png')

  async function search(value: string) {
    await js(panel, `(() => {
      const input = document.querySelector('#asset-search')
      input.value = ${JSON.stringify(value)}
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
  }
  await search('triangle')
  await until(panel, `${rows}.length === 1 && !!${row('Triangle')}`)
  assert.ok(sameShape(await thumbnail('Triangle'), triangle))
  await checkModel('长矛')
  // 从子窗口修改语言。筛选条件、行节点、已加载的模型和两个对端的状态都要保留。
  await js(panel, `${row('Triangle')}.dataset.keepRow = 'yes'`)
  for (const [language, spear] of [['ja', '投げ槍'], ['en', 'Spear'], ['ko', '투창'],
    ['es', 'Lanza'], ['ru', 'Копьё'], ['zh', '长矛']]) {
    await js(panel, `(() => {
      const select = document.querySelector('#language')
      select.value = '${language}'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
    const lang = language === 'zh' ? 'zh-CN' : language
    await Promise.all([main, board, panel].map(win => until(win, `document.documentElement.lang === '${lang}'`)))
    await checkModel(spear)
    assert.ok(await js(panel, `${rows}.length === 1 && ${row('Triangle')}.dataset.keepRow === 'yes'
      && document.querySelector('[data-sample=spear] span').textContent === '${spear}'
      && document.querySelector('.asset-header').scrollWidth <= innerWidth`))
  }
  await doubleClick(row('Triangle'))
  await checkModel('Triangle.obj')
  await search('')
  await until(panel, `${rows}.length === 3`)
  assert.ok(sameShape(await thumbnail('Pyramid'), pyramid))
  await checkModel('Triangle.obj')
  await doubleClick(row('Pyramid'))
  await checkModel('Pyramid.obj')

  // 等待新的错误提示，防止加载尚未开始时就把旧模型误判为已正确保留。
  await checkFallback()
  await js(main, 'document.querySelector("#toast").textContent = ""')
  await doubleClick(row('Broken'))
  await until(main, `${ready} && !!document.querySelector('#toast').textContent`)
  await checkModel('Pyramid.obj')
  await click(panel, '#asset-close')
  assert.equal(await waitPanel(false), panel)
  await click(main, '#assets')
  assert.equal(await waitPanel(true), panel)
  await until(panel, `${rows}.length === 3 && !!${row('Triangle')}`)
  assert.equal(await js(panel, chosenName), path.basename(folder))
  await checkModel('Pyramid.obj')

  // 原目录在窗口销毁前新增文件。重建后必须重新扫描，不能只恢复旧文件名或缓存列表。
  await copyFile(path.join(folder, 'Pyramid.obj'), path.join(folder, '子目录', 'Fresh.obj'))
  await recreatePanel()
  await until(panel, `${rows}.length === 4 && !!${row('Fresh')}`)
  assert.equal(await js(panel, chosenName), path.basename(folder))
  await checkPreference(folder)
  assert.ok(sameShape(await thumbnail('Fresh'), pyramid))
  await checkModel('Pyramid.obj')
  await doubleClick(row('Fresh'))
  await checkModel('Fresh.obj')

  // 模拟移动硬盘未连接。只改写 .smoke 内的测试偏好，不移动或删除任何源文件。
  // 目录稍后出现时，应无需重新选择就能自动读到其中的模型。
  const offline = path.join(folder, '暂时离线')
  await writeFile(preference, JSON.stringify({ folder: offline }))
  await recreatePanel()
  await until(panel, `${chooserReady} && ${rows}.length === 0 &&
    document.querySelector('.asset-empty').getClientRects().length > 0 &&
    document.querySelector('.asset-empty strong').textContent.includes('无法访问')`)
  await checkPreference(offline)
  await checkModel('Fresh.obj')
  await mkdir(offline)
  await copyFile(path.join(folder, '子目录', 'Triangle.obj'), path.join(offline, 'Recovered.obj'))
  await recreatePanel()
  await until(panel, `${rows}.length === 1 && !!${row('Recovered')}`)
  assert.equal(await js(panel, chosenName), path.basename(offline))
  await checkPreference(offline)
  assert.ok(sameShape(await thumbnail('Recovered'), triangle))
  await checkModel('Fresh.obj')
  await doubleClick(row('Recovered'))
  await checkModel('Recovered.obj')
  await copyFile(path.join(offline, 'Recovered.obj'), path.join(offline, 'Refreshed.obj'))
  await click(panel, '#asset-refresh')
  await until(panel, `${rows}.length === 2 && !!${row('Refreshed')}`)
  await checkPreference(offline)
  const original = await thumbnail('Refreshed')
  assert.ok(sameShape(original, triangle))
  await checkModel('Recovered.obj')

  // 保持路径、文件名、列表长度和排序完全不变，仅覆盖当前没有打开的测试文件。
  // 刷新后新图必须对应替换后的几何体，第二张未改动的图片及主窗口仍应显示三角形。
  await copyFile(path.join(folder, 'Pyramid.obj'), path.join(offline, 'Refreshed.obj'))
  await click(panel, '#asset-refresh')
  await until(panel, `${chooserReady} && ${rows}.length === 2 && !!${row('Refreshed')}`)
  const replaced = await thumbnail('Refreshed')
  assert.ok(!sameShape(replaced, original) && sameShape(replaced, pyramid), '刷新后仍沿用覆盖前的缩略图')
  assert.ok(sameShape(await thumbnail('Recovered'), triangle))
  await checkModel('Recovered.obj')

  // 走 Chromium 的本地目录拖放路径，校验隔离预加载脚本能从真实的目录 File
  // 提取位置，且拖入新目录后下次启动不再恢复旧目录。
  async function dropFolder(dir: string) {
    const protocol = panel.webContents.debugger
    protocol.attach()
    try {
      for (const type of ['dragEnter', 'dragOver', 'drop']) {
        await protocol.sendCommand('Input.dispatchDragEvent', {
          type, x: 135, y: 240, data: { items: [], files: [dir], dragOperationsMask: 1 }
        })
      }
    } finally { protocol.detach() }
  }
  await dropFolder(folder)
  await until(panel, `${chosenName} === ${JSON.stringify(path.basename(folder))} && !!${row('Fresh')}`)
  await checkPreference(folder)
  assert.ok(sameShape(await thumbnail('Fresh'), pyramid))
  // 两个子目录使用相同的 OBJ、MTL 文件名。只有按实际文件区分缩略图才不会串图。
  const gallery = await makePreviewFolder(out)
  await dropFolder(gallery)
  await until(panel, `${rows}.length === 4 && !!${row('Ceramics')} && !!${row('Forest')}`)
  const originalVase = await thumbnailInfo('Ceramics')
  const vase = originalVase.mask
  const crystal = await thumbnail('Crystal')
  const tree = await thumbnail('Forest')
  const star = await thumbnail('Star')
  assert.ok(!sameShape(vase, tree), '不同目录下的同名模型应生成各自的缩略图')
  assert.ok(!sameShape(crystal, star))
  await js(panel, 'document.querySelector(".asset-list").scrollTop = 0')
  await shot(panel, 'thumbnails.png')
  // 在批量更换卡片时收起窗口。恢复后只有最新查询的结果可见，图像仍需和
  // 当前模型匹配，不能把晚到的同名文件、旧目录或上一个查询的结果贴到新节点。
  await search('Ceramics')
  await search('Crystal')
  await search('Forest')
  await click(panel, '#asset-close')
  await waitPanel(false)
  await click(main, '#assets')
  assert.equal(await waitPanel(true), panel)
  await until(panel, `${rows}.length === 1 && !!${row('Forest')}`)
  assert.ok(sameShape(await thumbnail('Forest'), tree))
  await search('Ceramics')
  assert.ok(sameShape(await thumbnail('Ceramics'), vase))
  await search('')
  await checkPreference(gallery)
  await checkModel('Recovered.obj')

  // 每次重建窗口都会丢弃渲染层内存缓存。按列表顺序逐行滚入视野再取样，
  // 避免在较矮窗口里反复滚回已经卸载的行，误把二次内存命中当成首次来源。
  async function checkGallery(vaseSource: 'disk' | 'render', blue: boolean) {
    await until(panel, `${chooserReady} && ${rows}.length === 4 && !!${row('Ceramics')} && !!${row('Forest')}`)
    for (const id of ['case', 'raven', 'spear']) {
      const sample = `document.querySelector('[data-sample="${id}"] .asset-thumb')`
      assert.equal(await js(panel, `${sample}.dataset.source`), 'disk', '内置示例缓存未命中 ' + id)
    }
    const shapes = { Ceramics: vase, Crystal: crystal, Forest: tree, Star: star }
    for (const [name, mask] of Object.entries(shapes)) {
      const info = await thumbnailInfo(name)
      const expected = name === 'Ceramics' ? vaseSource : 'disk'
      assert.equal(info.source, expected, `${name} 预期来源 ${expected}，实际为 ${info.source}`)
      assert.ok(sameShape(info.mask, mask), name + ' 的缓存图片轮廓不符')
      if (name === 'Ceramics') {
        assert.ok(blue ? info.tint < -10 : info.tint > 10, `花瓶材质颜色不符，红蓝差值为 ${info.tint}`)
      }
    }
    await checkPreference(gallery)
    await checkModel('Recovered.obj')
  }
  async function refreshGallery() {
    // 刷新前后文件名、数量与位置完全相同，必须等旧节点退出后才检查新结果。
    await js(panel, `${rows}.forEach(el => el.dataset.beforeRefresh = 'yes')`)
    await click(panel, '#asset-refresh')
    await until(panel, `${chooserReady} && !document.querySelector('[data-before-refresh]') && ${rows}.length === 4`)
  }
  await recreatePanel()
  await checkGallery('disk', false)
  await refreshGallery()
  await checkGallery('disk', false)

  // 只改本轮 makePreviewFolder 生成的材质，不改 OBJ。回拨修改时间，确保在
  // 文件系统时间精度较低的机器上也能稳定识别变化。另一个同名 MTL 不受影响。
  const ceramicMaterial = path.join(gallery, 'Ceramics', 'Prop.mtl')
  const material = await readFile(ceramicMaterial, 'utf8')
  const blue = material.replace(/^Kd .+$/gm, 'Kd 0.02 0.1 1')
  assert.notEqual(blue, material)
  await writeFile(ceramicMaterial, blue)
  const earlier = new Date('2000-01-01T00:00:00Z')
  await utimes(ceramicMaterial, earlier, earlier)
  await refreshGallery()
  await checkGallery('render', true)
  await recreatePanel()
  await checkGallery('disk', true)

  await click(panel, '#asset-forget')
  await until(panel, `${chooserReady} && ${rows}.length === 0 && document.querySelector('#asset-forget').hidden`)
  await recreatePanel()
  assert.equal(await js(panel, chosenName), '选择文件夹')
  assert.deepEqual(JSON.parse(await readFile(preference, 'utf8')), { folder: null })
  // 忘记文件夹后再次选择，应重建这个目录的缩略图，内置模型仍能复用缓存。
  await dropFolder(gallery)
  await until(panel, `${chooserReady} && ${rows}.length === 4`)
  for (const name of ['Ceramics', 'Crystal', 'Forest', 'Star']) {
    assert.equal((await thumbnailInfo(name)).source, 'render', '忘记目录后仍读到了旧记录 ' + name)
  }
  assert.equal(await js(panel, 'document.querySelector("[data-sample=case] .asset-thumb").dataset.source'), 'disk')
  await click(panel, '#asset-forget')
  await until(panel, `${chooserReady} && ${rows}.length === 0 && document.querySelector('#asset-forget').hidden`)
  assert.ok((await readFile(path.join(offline, 'Recovered.obj'))).length > 0)
  await checkModel('Recovered.obj')
  assert.ok(panel.isVisible())
  await js(main, `delete ${stage}.dataset.beforeLibrary`)
  console.log('sample models, thumbnail disk cache and material refresh, search, failed import, folder persistence and recovery OK')
}

export = smokeAssets
