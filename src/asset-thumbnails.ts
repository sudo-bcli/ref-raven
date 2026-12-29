import { loadRow, type LibraryRow } from './asset-rows.ts'
import { Viewer, pngBlob } from './viewer.ts'
import { ThumbnailIndex, thumbnailIdentity, type ThumbnailEntry as Entry } from './thumbnail-index.ts'
import { readThumbnail, removeThumbnail, writeThumbnail } from './thumbnail-store.ts'
import type { Rect } from './types.ts'

/** 模型按三维包围盒取景，细长的矛和扁平的道具容易留下大量透明区域。
 * 在小画布上测量可见轮廓，保留少量透明边距，最后由 CSS 等比缩放。
 * 边距允许超出原画布，drawImage 会在新画布对应的位置留下透明像素。
 */
export function thumbnailBounds({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>): Rect | null {
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0, a = y * width * 4 + 3; x < width; x++, a += 4) {
      if (data[a] < 8) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  if (right < 0) return null
  const w = right - left + 1, h = bottom - top + 1
  const pad = Math.ceil(Math.max(w, h) * 0.045)
  return { x: left - pad, y: top - pad, width: w + pad * 2, height: h + pad * 2 }
}

async function modelThumbnail(viewer: Viewer): Promise<Blob | null> {
  const { canvas } = viewer
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = canvas.height
  const ctx = copy.getContext('2d', { willReadFrequently: true })
  if (!ctx) return viewer.snapshot()
  const frame = () => {
    // WebGL 在浏览器合成后可清空绘图缓冲区，重绘和取像必须在同一个任务完成。
    viewer.draw()
    ctx.drawImage(canvas, 0, 0)
    return thumbnailBounds(ctx.getImageData(0, 0, copy.width, copy.height))
  }
  let bounds = frame()
  if (!bounds) {
    // 单面网格可能背向默认相机。只在没有可见像素时尝试双面白模，不改变原模型。
    viewer.mode = 'clay'
    bounds = frame()
  }
  if (!bounds) return null
  const cropped = document.createElement('canvas')
  cropped.width = bounds.width
  cropped.height = bounds.height
  const output = cropped.getContext('2d')
  if (!output) return pngBlob(copy)
  output.drawImage(copy, -bounds.x, -bounds.y)
  return pngBlob(cropped)
}

/**
 * 内置示例和本地模型共享一个离屏渲染器。每次只取一个任务，生成 PNG 后立即
 * 卸载网格、材质与贴图。队列中保存的是卡片和目录索引，不持有一批模型的字节。
 * 预览只写入自己的卡片，不调用发送到悬浮窗或参考板的入口。
 */
export function createAssetThumbnails(list: HTMLElement) {
  const rows = new WeakMap<HTMLElement, LibraryRow>()
  const pending = new Map<HTMLElement, Entry>()
  // 文件对象在筛选时保持不变，而重扫时全部替换。使用对象身份可区分不同目录的
  // 同名模型。null 表示本轮已尝试但未生成图片，避免每次滚动都重试损坏的文件。
  const cache = new Map<LibraryRow, Blob | null>()
  const capacity = 80
  let files: LibraryRow[] = []
  let index = new ThumbnailIndex(files)
  let viewer: Viewer | undefined
  let active: { slot: HTMLElement, controller: AbortController } | undefined
  let scheduled: number | undefined
  let release: number | undefined
  let paused = false

  function releaseViewer() {
    viewer?.dispose()
    viewer = undefined
  }

  async function generate(entry: Entry, signal: AbortSignal) {
    const sample = typeof entry === 'string' ? entry : undefined
    const group = typeof entry === 'string' ? [] : await loadRow(entry, files, signal)
    signal.throwIfAborted()
    if (!viewer) {
      viewer = new Viewer(document.createElement('canvas'), undefined, 512)
      viewer.resize(320, 256, 1)
    }
    try {
      const pose = sample ? { sample, zoom: sample === 'case' ? 1.1 : 1.18 } : undefined
      const asset = await viewer.load(group, undefined, pose)
      signal.throwIfAborted()
      if (!asset) return null
      const png = await (sample ? viewer.snapshot() : modelThumbnail(viewer))
      return png ? { png, requests: asset.requests ?? [] } : null
    } finally {
      viewer.clear()
    }
  }

  async function display(slot: HTMLElement, blob: Blob, signal: AbortSignal, source: 'memory' | 'disk' | 'render') {
    const image = document.createElement('img')
    image.alt = ''
    image.draggable = false
    image.src = URL.createObjectURL(blob)
    try {
      await image.decode()
      signal.throwIfAborted()
      slot.append(image)
      slot.dataset.source = source
      slot.dataset.state = 'ready'
    } finally {
      URL.revokeObjectURL(image.src)
    }
  }

  // 先查同一轮目录扫描的内存结果，再校验跨窗口及跨重启的本地缓存。
  // 只有两层均未命中才访问模型字节或初始化 WebGL。成功的图片可持久保存，
  // 临时读取错误、损坏模型和已取消的请求都不会向磁盘写入失败占位图。
  async function preview(slot: HTMLElement, entry: Entry, signal: AbortSignal): Promise<Blob | null> {
    const memory = typeof entry === 'string' ? undefined : cache.get(entry)
    if (memory !== undefined) {
      if (memory) await display(slot, memory, signal, 'memory')
      return memory
    }

    const identity = thumbnailIdentity(entry)
    if (identity) {
      const saved = await readThumbnail(identity.key)
      signal.throwIfAborted()
      if (saved && index.matches(entry, saved)) {
        try {
          await display(slot, saved.png, signal, 'disk')
          return saved.png
        } catch {
          // 已滚走的卡片无需删除好图。真正的解码失败则只修复这一条缓存。
          signal.throwIfAborted()
          await removeThumbnail(identity.key)
        }
      }
    }
    signal.throwIfAborted()
    const result = await generate(entry, signal)
    signal.throwIfAborted()
    if (!result) return null
    if (identity) {
      const dependencies = index.dependencies(entry, result.requests)
      if (dependencies) await writeThumbnail({ ...identity, dependencies, png: result.png })
    }
    signal.throwIfAborted()
    await display(slot, result.png, signal, 'render')
    return result.png
  }

  function schedule() {
    if (active || scheduled !== undefined || paused || document.hidden || !pending.size) return
    // 每帧之间给搜索、滚动和双击留出处理时间，避免连续解析模型阻塞列表交互。
    scheduled = requestIdleCallback(() => { void next() }, { timeout: 120 })
  }

  async function next() {
    scheduled = undefined
    const job = pending.entries().next()
    if (job.done || paused || document.hidden) return
    const [slot, entry] = job.value
    const controller = new AbortController()
    const { signal } = controller
    active = { slot, controller }
    clearTimeout(release)
    try {
      slot.dataset.state = 'loading'
      // 损坏的条目仅在卡片中显示占位图，不用弹窗打断浏览。用户双击时仍走
      // 正式加载流程，由悬浮窗显示具体的本地化错误。
      const blob = await preview(slot, entry, signal).catch(() => null)
      signal.throwIfAborted()
      if (typeof entry !== 'string') {
        cache.delete(entry)
        cache.set(entry, blob)
        if (cache.size > capacity) cache.delete(cache.keys().next().value!)
      }
      if (!blob) slot.dataset.state = 'failed'
    } catch {
      if (!signal.aborted) slot.dataset.state = 'failed'
    } finally {
      // 隐藏窗口时保留任务，恢复后重试。列表重建或滚出视野时 cancel 已将任务移除。
      if (!signal.aborted) pending.delete(slot)
      active = undefined
      if (document.hidden) releaseViewer()
      else release = window.setTimeout(releaseViewer, 15000)
      schedule()
    }
  }

  function cancel(slot: HTMLElement) {
    pending.delete(slot)
    if (active?.slot === slot) active.controller.abort()
    slot.querySelector('img')?.remove()
    delete slot.dataset.source
    slot.dataset.state = 'waiting'
  }

  const observer = new IntersectionObserver(changes => {
    for (const change of changes) {
      const slot = change.target as HTMLElement
      const row = rows.get(slot)
      // disconnect 后可能还会到达上一轮通知，必须排除已经被筛选掉的旧卡片。
      if (!row || !list.contains(slot)) continue
      if (!change.isIntersecting) cancel(slot)
      else if (slot.dataset.state === 'waiting') pending.set(slot, row)
    }
    schedule()
  }, { root: list, rootMargin: '70px 0px' })

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return schedule()
    active?.controller.abort()
    if (!active) releaseViewer()
  })
  window.addEventListener('pagehide', () => {
    observer.disconnect()
    pending.clear()
    active?.controller.abort()
    cache.clear()
    clearTimeout(release)
    if (scheduled !== undefined) cancelIdleCallback(scheduled)
    if (!active) releaseViewer()
  }, { once: true })

  return {
    watch(slot: HTMLElement, entry: Entry) {
      slot.dataset.state = 'waiting'
      if (typeof entry === 'string') {
        pending.set(slot, entry)
        schedule()
      } else {
        rows.set(slot, entry)
        observer.observe(slot)
      }
    },
    reset(input: LibraryRow[]) {
      observer.disconnect()
      for (const [slot, entry] of pending) if (typeof entry !== 'string') cancel(slot)
      if (files !== input) {
        cache.clear()
        files = input
        index = new ThumbnailIndex(files)
      }
    },
    pause(value: boolean) {
      // 打开选择框只暂停后续调度，保留已经开始的预览。用户可能取消选择，
      // 真正切换目录时 reset 才中止旧任务，避免重复读取同一文件。
      paused = value
      if (!paused) schedule()
    },
  }
}
