import { isImageFile } from '../../shared/asset-files.ts'
import { common } from '../../shared/language.ts'
import { exampleName, onLanguageChange, t } from '../i18n.ts'
import { errors } from '../locales/errors.ts'
import { overlay } from '../locales/overlay.ts'
import { showcaseText as messages } from '../locales/showcase.ts'
import { errorMessage, queryWithin } from '../ui.ts'
import type { CommonServices, Reference, ReferenceFile } from '../types.ts'
import { mountRotation } from '../rotation-control.ts'
import type { Axis } from '../rotation-rings.ts'
import { paintBackdrop, type Backdrop } from './backdrop.ts'
import { pngBlob } from '../viewer.ts'
import { saveExport } from './export.ts'
import { forgetBackground, readBackground, writeBackground } from './background-store.ts'
import { defaults, readSettings, writeSettings, type ShowcaseSettings } from './preferences.ts'
import { layout, playbackIcon, type Label } from './layout.ts'
import { ShowcaseScene } from './scene.ts'
import { formats, frameSize, type FrameShape, type MovieFormat } from './turntable.ts'
import './showcase.css'

export function mountShowcase(root: HTMLElement, {logo, pickFiles, toast}: CommonServices) {
  const native = window.raven
  root.classList.add('showcase')
  root.innerHTML = layout(logo)
  const $ = queryWithin(root)
  $('#close').onclick = native.close
  $('#minimize').onclick = native.minimize
  $('#maximize').onclick = native.maximize

  const model = $<HTMLCanvasElement>('#sc-model')
  const play = $('#sc-play'), loading = $('.sc-loading')
  const angle = $<HTMLInputElement>('#sc-angle'), duration = $<HTMLInputElement>('#sc-duration')
  const size = $<HTMLSelectElement>('#sc-size'), rate = $<HTMLSelectElement>('#sc-rate')
  const color = $<HTMLInputElement>('#sc-color')
  const startExport = $<HTMLButtonElement>('#sc-export')
  const still = $<HTMLButtonElement>('#sc-png')
  const restoreDefaults = $<HTMLButtonElement>('#sc-defaults')
  const present = $<HTMLButtonElement>('#sc-present')
  const progress = $<HTMLProgressElement>('.sc-job progress')
  const cancel = $<HTMLButtonElement>('#sc-cancel')
  let scene: ShowcaseScene
  const initial = readSettings()
  let {shape, format, direction, options} = initial
  let fraction = 0, playing = false, lastTime = 0, animation = 0
  let imageName = '', decoding = true, loadingModel = false
  let imageSaved = false, warned = false
  let job: AbortController | undefined
  let jobType: MovieFormat | 'png' | undefined
  const dimensions = () => frameSize(shape, options[format].size)
  const params = () => ({format: (jobType ?? format).toUpperCase()})
  const pressed = (selector: string, value: string) => {
    for (const el of root.querySelectorAll<HTMLElement>('[' + selector + ']')) {
      el.setAttribute('aria-pressed', String(el.getAttribute(selector) === value))
    }
  }

  function updateName() {
    const asset = scene?.viewer.asset
    $('.sc-name').textContent = asset ? asset.example ? exampleName(asset.sample) : asset.name : ''
  }
  function updateTime() {
    $('output[for="sc-duration"]').textContent = t(messages.seconds, {n: duration.value})
  }
  function updateExport() {
    $('#sc-export span').textContent = t(messages.export, params())
    $('.sc-job [role="status"]').textContent = t(messages.working, params())
    still.disabled = startExport.disabled = !scene?.viewer.asset || loadingModel || decoding || !!job
    present.disabled = startExport.disabled
    restoreDefaults.disabled = decoding || !!job
    $('.sc-inspector').inert = decoding || !!job
  }
  function translate() {
    for (const node of root.querySelectorAll<HTMLElement>('[data-label]')) {
      node.textContent = t(messages[node.dataset.label as Label])
    }
    for (const node of root.querySelectorAll<HTMLElement>('[data-title]')) {
      node.title = t(messages[node.dataset.title as Label])
      node.setAttribute('aria-label', node.title)
    }
    playbackIcon(play, playing)
    $('#sc-image span').textContent = imageName || t(messages.choose)
    updateName()
    updateTime()
    updateExport()
  }
  translate()
  onLanguageChange(translate)
  try {
    scene = new ShowcaseScene(model, $<HTMLCanvasElement>('#sc-bg'))
  } catch (error) {
    console.error(error)
    loading.textContent = t(overlay.unavailable)
    $('.sc-main').inert = true
    return null
  }

  // 手动环操作的是当前模型的局部姿态，环本身按世界朝向绘制。内置模型在 pivot
  // 下还有一层自己的初始旋转，需提供父级姿态；导入模型直接旋转 pivot 即可。
  // 开始调节先暂停，确认后才把当前画面设为转台的新零度。选轴本身不修改自动转轴。
  const rotation = mountRotation(scene.viewer, $('#sc-gizmo'), {
    enabled: () => !job && !loadingModel && !root.classList.contains('presenting'),
    frame: () => scene.rotationFrame(),
    target: () => scene.rotationTarget,
    parent: () => scene.viewer.asset?.sample ? scene.viewer.pivot.quaternion : undefined,
    begin: () => setPlaying(false),
    commit: () => origin()
  })

  // 只在操作结束或滑块更新时写一份小配置。自动旋转的角度和模型本身不属于偏好，
  // 不会跟着动画帧频繁写盘，也不会覆盖下一次从悬浮窗传来的初始视角。
  function remember() {
    const backdrop = scene.backdrop === 'image' && !imageSaved ? 'studio' : scene.backdrop
    const ok = writeSettings({backdrop, color: scene.color, fit: scene.fit,
      duration: duration.valueAsNumber, axis: scene.axis, direction, shape, format, options})
    if (!ok && !warned) toast(t(common.temporary))
    warned = !ok
  }

  // 旋转以真实经过的时间为依据，限制预览刷新频率。导出使用独立的整数帧号，
  // 从不读取 requestAnimationFrame 的时间戳，因此两者没有跳帧或时长耦合。
  function showAngle() {
    angle.valueAsNumber = fraction * 360
    $('output[for="sc-angle"]').textContent = Math.round(angle.valueAsNumber) + '°'
  }
  function tick(now: number) {
    if (!playing) return
    animation = requestAnimationFrame(tick)
    if (now - lastTime < 1000 / 60 - 1) return
    fraction = ((fraction + direction * (now - lastTime) / (1000 * duration.valueAsNumber)) % 1 + 1) % 1
    lastTime = now
    scene.draw(fraction)
    showAngle()
  }
  function setPlaying(value: boolean) {
    cancelAnimationFrame(animation)
    playing = value && !!scene.viewer.asset && !job && !loadingModel
    playbackIcon(play, playing)
    if (playing) {
      // 空格也能启动播放，不一定经过按钮的指针事件。先确认已输入的角度，
      // 再收起旋转环，避免播放第一帧跳回手动操作之前。
      rotation.confirm()
      rotation.hide()
      lastTime = performance.now()
      animation = requestAnimationFrame(tick)
    }
  }
  function resize() {
    if (job) return
    scene.resize($('.sc-space'), $('.sc-frame'), dimensions())
    rotation.refresh()
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe($('.sc-space'))
  play.onclick = () => setPlaying(!playing)
  duration.oninput = () => { updateTime(); remember() }
  angle.oninput = () => {
    const next = angle.valueAsNumber / 360
    setPlaying(false)
    rotation.confirm()
    fraction = next
    scene.draw(fraction)
    showAngle()
  }
  function origin(newModel = false) {
    scene.setOrigin(newModel)
    fraction = 0
    showAngle()
  }
  function selectAxis(axis: Axis) {
    // 同一个非零角度换到另一条轴会导致画面跳动。换轴时沿用当前朝向，从零
    // 重新计时，保持原先的播放/暂停状态；再次选择同一轴则不动时间轴。
    if (scene.axis !== axis && scene.viewer.asset) {
      rotation.confirm()
      origin()
      if (playing) lastTime = performance.now()
    }
    scene.axis = axis
    pressed('data-axis', axis)
  }
  function reset() {
    if (job || loadingModel) return
    setPlaying(false)
    rotation.cancel()
    scene.reset()
    origin()
  }
  $('#sc-reset').onclick = reset
  // 普通导航与旋转环都通过模型画布捕获指针。环在 window 捕获阶段就已接管，
  // 只有普通导航的按下事件会到达这里。按指针编号配对，避免 Esc 回滚拖环时
  // 再次触发 origin，把原先暂停的非零角度意外清零。
  let navigationPointer: number | undefined
  model.addEventListener('pointerdown', event => {
    if (!scene.viewer.asset || event.button > 2 || model.classList.contains('moving')) return
    navigationPointer = event.pointerId
    setPlaying(false)
  }, true)
  model.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== navigationPointer) return
    navigationPointer = undefined
    origin()
  })
  model.ondblclick = reset
  // 保持窗口原来的位置和尺寸，开始录屏后可随时切换为纯画面。退出时不更改时间轴。
  function presentation(enabled: boolean) {
    if (enabled && (present.disabled || model.classList.contains('moving'))) return
    if (enabled) {
      rotation.confirm()
      rotation.hide()
    }
    root.classList.toggle('presenting', enabled)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    resize()
  }
  present.onclick = () => presentation(true)
  $('.sc-space').addEventListener('dblclick', () => {
    if (root.classList.contains('presenting')) presentation(false)
  })
  window.addEventListener('keydown', event => {
    if (job || loadingModel || event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.metaKey) return
    const clean = root.classList.contains('presenting')
    if (event.code === 'F11' || (clean && event.key === 'Escape')) {
      event.preventDefault()
      return presentation(!clean)
    }
    if (event.ctrlKey && !event.shiftKey && event.code === 'KeyS') {
      event.preventDefault()
      return still.click()
    }
    // 滑块调整完仍会保留键盘焦点。允许空格继续播放，方向键仍按浏览器原生规则微调。
    if (event.ctrlKey || event.target instanceof HTMLSelectElement ||
        (event.target instanceof HTMLInputElement && event.target.type !== 'range')) return
    if (event.code === 'Space') {
      if (event.target instanceof HTMLButtonElement && event.target !== play) return
      event.preventDefault()
      play.click()
    } else if (event.code === 'KeyF') reset()
  })

  function selectBackground(kind: Backdrop) {
    scene.backdrop = kind
    pressed('data-bg', kind)
    $('.sc-color').classList.toggle('selected', kind === 'color')
    $('#sc-image').setAttribute('aria-pressed', String(kind === 'image'))
    $('#sc-fit').hidden = kind !== 'image'
    $('#sc-forget').hidden = !scene.image
    $('#sc-image span').textContent = imageName || t(messages.choose)
    scene.paint()
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-bg]')) {
    const kind = button.dataset.bg as Backdrop
    paintBackdrop(button.querySelector('canvas')!, kind, scene.color, undefined, 'cover')
    button.onclick = () => { selectBackground(kind); remember() }
  }
  color.oninput = () => {
    scene.color = color.value
    $('.sc-color').style.backgroundColor = color.value
    selectBackground('color')
    remember()
  }
  $('.sc-color').style.backgroundColor = color.value
  color.onclick = () => { selectBackground('color'); remember() }
  // ImageBitmap 固定动图首帧，让背景在转台播放、GIF 调色取样和 MP4 编码时保持一致。
  // 先解码再替换，坏文件不能销毁当前背景。窗口关闭时也要归还原生像素缓冲。
  async function loadBackground(file?: File) {
    if (!file || job || decoding) return
    if (!isImageFile(file)) return toast(t(errors.readImage))
    decoding = true
    updateExport()
    try {
      const bitmap = await createImageBitmap(file)
      scene.image?.close()
      scene.image = bitmap
      imageName = file.name
      imageSaved = false
      selectBackground('image')
      try {
        await writeBackground(file)
        imageSaved = true
      } catch {
        // 配额不足时仍可使用刚刚解码的背景，不能让下次启动把旧图片误认成新图。
        toast(t(messages.temporary), 5000)
      }
      remember()
    } catch { toast(t(errors.readImage)) }
    finally { decoding = false; updateExport() }
  }
  $('#sc-image').onclick = async () => {
    if (scene.image && scene.backdrop !== 'image') {
      selectBackground('image')
      return remember()
    }
    const [file] = await pickFiles('.png,.jpg,.jpeg,.webp,.bmp,.gif,.avif')
    await loadBackground(file)
  }
  $('#sc-forget').onclick = async () => {
    if (decoding || job) return
    decoding = true
    updateExport()
    try {
      await forgetBackground()
      scene.image?.close()
      scene.image = undefined
      imageName = ''
      imageSaved = false
      selectBackground(scene.backdrop === 'image' ? 'studio' : scene.backdrop)
      remember()
    } catch { toast(t(messages.clearFailed)) }
    finally { decoding = false; updateExport() }
  }
  window.addEventListener('dragover', e => {
    e.preventDefault()
    if (!job && e.dataTransfer?.types.includes('Files')) root.classList.add('drag-over')
  })
  window.addEventListener('dragleave', e => {
    if (!e.relatedTarget) root.classList.remove('drag-over')
  })
  window.addEventListener('drop', e => {
    e.preventDefault()
    root.classList.remove('drag-over')
    void loadBackground(e.dataTransfer?.files[0])
  })
  window.addEventListener('paste', e => { void loadBackground(e.clipboardData?.files[0]) })

  function selectFormat(value: MovieFormat) {
    format = value
    pressed('data-format', format)
    const { sizes, rates } = formats[format]
    size.replaceChildren(...sizes.map(n => {
      const {width, height} = frameSize(shape, n)
      return new Option(width + ' × ' + height, String(n))
    }))
    rate.replaceChildren(...rates.map(n => new Option(n + ' fps', String(n))))
    size.value = String(options[format].size)
    rate.value = String(options[format].fps)
    updateExport()
    resize()
  }
  size.onchange = () => { options[format].size = Number(size.value); resize(); remember() }
  rate.onchange = () => { options[format].fps = Number(rate.value); remember() }
  $('.sc-inspector').addEventListener('click', event => {
    if (job || !(event.target instanceof Element)) return
    const data = event.target.closest('button')?.dataset
    if (!data) return
    if (data.axis === 'x' || data.axis === 'y' || data.axis === 'z') selectAxis(data.axis)
    if (data.dir) {
      direction = data.dir === '-1' ? -1 : 1
      pressed('data-dir', data.dir)
    }
    if (data.fit === 'cover' || data.fit === 'contain') {
      scene.fit = data.fit
      pressed('data-fit', data.fit)
      scene.paint()
    }
    if (data.shape) {
      shape = data.shape as FrameShape
      pressed('data-shape', shape)
      selectFormat(format)
    }
    if (data.format) selectFormat(data.format as MovieFormat)
    if (data.axis || data.dir || data.fit || data.shape || data.format) remember()
  })

  function applySettings(settings: ShowcaseSettings) {
    selectAxis(settings.axis)
    direction = settings.direction
    shape = settings.shape
    options = settings.options
    duration.valueAsNumber = settings.duration
    updateTime()
    scene.color = color.value = settings.color
    $('.sc-color').style.backgroundColor = color.value
    scene.fit = settings.fit
    pressed('data-fit', scene.fit)
    pressed('data-dir', String(direction))
    pressed('data-shape', shape)
    selectFormat(settings.format)
    selectBackground(settings.backdrop === 'image' && !scene.image ? 'studio' : settings.backdrop)
  }
  restoreDefaults.onclick = () => {
    applySettings(defaults())
    remember()
  }
  applySettings(initial)
  // 恢复背景与载入模型并行。直到图片和参数都可用才允许导出，避免恢复慢时把
  // 临时摄影棚误导出。即使正在使用预设，上一张图片也可从侧栏重新选中或清除。
  async function restoreBackground() {
    try {
      const stored = await readBackground()
      if (stored) {
        scene.image = await createImageBitmap(stored.blob)
        imageName = stored.name
        imageSaved = true
        selectBackground(initial.backdrop)
      } else if (initial.backdrop === 'image') toast(t(messages.unavailable))
    } catch {
      if (initial.backdrop === 'image') toast(t(messages.unavailable))
    } finally {
      decoding = false
      updateExport()
    }
  }
  void restoreBackground()

  // 一个窗口只允许一份输出。inert 隔离预览与参数，另外在文件、跨窗和键盘入口检查 job，
  // 防止编码一半时收到另一份模型。关闭窗口后，主进程的事务负责移除未完成的文件。
  function exporting(active: boolean) {
    $('.sc-work').inert = active
    $('.sc-job').hidden = !active
    $('.sc-export-row').hidden = active
    cancel.disabled = false
    updateExport()
  }
  cancel.onclick = () => { cancel.disabled = true; job?.abort() }
  startExport.onclick = () => exportMedia(format)
  still.onclick = () => exportMedia('png')
  async function exportMedia(preset: MovieFormat | 'png') {
    if (job || loadingModel || decoding || !scene.viewer.asset || model.classList.contains('moving')) return
    // Ctrl+S 可直接导出尚在预览的精确角度。只把姿态交给场景，环和读数始终在
    // 独立的 DOM 层，既不进入导出画布，也不在导出期间接收快捷键。
    rotation.confirm()
    rotation.hide()
    const resume = playing
    setPlaying(false)
    const {fps} = options[format], frames = preset === 'png' ? 1 : fps * duration.valueAsNumber
    const size = dimensions()
    const controller = new AbortController()
    job = controller
    jobType = preset
    exporting(true)
    function report(done: number) {
      progress.value = done / frames
      $('.sc-job output').textContent = Math.floor(progress.value * 100) + '%'
    }
    report(0)
    try {
      // 延迟到编码器索取第一帧才分配高分辨率画布，取消保存对话框不会改变预览。
      let draw: ((index: number) => HTMLCanvasElement) | undefined
      const saved = await saveExport(preset, {
        ...size, fps, frames, signal: controller.signal, progress: report,
        draw(index) {
          draw ??= scene.exportFrames(size, format, frames, direction)
          return draw(index)
        }
      }, async source => {
        if (preset === 'png') {
          // 静帧和动画共用取景及合成。这里要输出背景，悬浮窗的透明 PNG 保持原样。
          const blob = await pngBlob(source.draw(0))
          await source.write(new Uint8Array(await blob.arrayBuffer()))
          report(1)
        } else if (preset === 'gif') await (await import('./gif.ts')).encodeGif(source)
        else await (await import('./mp4.ts')).encodeMp4(source)
      })
      if (saved) toast(t(messages.saved, params()))
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error(error)
        toast(t(error instanceof DOMException && error.name === 'NotSupportedError'
          ? messages.unsupported : messages.failed), 5500)
      }
    } finally {
      job = undefined
      jobType = undefined
      exporting(false)
      resize()
      scene.draw(fraction)
      setPlaying(resume)
    }
  }
  window.addEventListener('pagehide', () => {
    job?.abort()
    setPlaying(false)
    resizeObserver.disconnect()
    rotation.dispose()
    scene.image?.close()
    scene.viewer.dispose()
  })

  // 悬浮窗发送的是文件快照和姿态。重新打开同一展示窗口时保留背景与输出选项，
  // 在新模型加载完成以前暂停转台；解析失败仍可继续使用上一份有效的模型。
  let pending: Reference | undefined
  async function addFiles(files: ReferenceFile[], pose?: Reference['pose']): Promise<void> {
    if (job) return toast(t(messages.busy))
    if (loadingModel) { pending = {files, pose}; return }
    if (files[0] && isImageFile(files[0])) return
    let resume = playing
    setPlaying(false)
    rotation.cancel()
    loadingModel = true
    loading.hidden = false
    $('.sc-work').inert = true
    updateExport()
    try {
      const asset = await scene.viewer.load(files, undefined, pose)
      if (asset) {
        updateName()
        origin(true)
        resume = true
        if (asset.warnings?.length) toast(asset.warnings[0])
      }
    } catch (error) { toast(errorMessage(error, t(overlay.loadFailed)), 5000) }
    finally {
      loadingModel = false
      loading.hidden = true
      $('.sc-work').inert = false
      updateExport()
      setPlaying(resume)
      rotation.refresh()
      const next = pending
      pending = undefined
      if (next) await addFiles(next.files, next.pose)
    }
  }
  return {addFiles}
}
