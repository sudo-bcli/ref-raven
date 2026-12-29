import entry, * as named from 'gifenc'
import type { MovieSource } from './movie.ts'

// 桌面打包使用 ESM，Node 测试直接加载 gifenc 1.0.3 的 CommonJS 入口。
const { GIFEncoder, quantize } = typeof entry === 'function' ? named : entry

function pixels(source: MovieSource, index: number) {
  source.signal.throwIfAborted()
  const ctx = source.draw(index).getContext('2d')
  if (!ctx) throw new Error('GIF: 2D canvas unavailable')
  return ctx.getImageData(0, 0, source.width, source.height).data
}

/**
 * 固定背景已经在 draw 中合成，不需要用透明色表示模型轮廓。预留索引 0 表示“沿用
 * 上一帧的像素”，其余 255 色在整圈共用，避免某个局部转出画面时背景和材质一起跳色。
 * 各角度只取稀疏网格，并错开采样位置以照顾细线。采样结束后即可释放所有 RGBA 数据。
 */
async function globalPalette(source: MovieSource, pause: () => Promise<void>) {
  const { width, height, frames } = source
  const count = Math.min(frames, 6)
  const step = Math.ceil(Math.max(width, height) / 160)
  const samples = new Uint8Array(count * Math.ceil(width / step) * Math.ceil(height / step) * 4)
  const seen = new Uint8Array(65536)
  let offset = 0, bins = 0
  for (let i = 0; i < count; i++) {
    const rgba = pixels(source, Math.floor(i * frames / count))
    for (let y = 0; y < height; y += step) {
      const row = Math.min(y + (i * 3 + 1) % step, height - 1) * width
      for (let x = 0; x < width; x += step) {
        const p = 4 * (row + Math.min(x + i % step, width - 1))
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2]
        samples[offset++] = r
        samples[offset++] = g
        samples[offset++] = b
        samples[offset++] = 255
        const key = (r >> 3) << 11 | (g >> 2) << 5 | (b >> 3)
        if (!seen[key]) { seen[key] = 1; bins++ }
      }
    }
    await pause()
  }
  // gifenc 的成对合并开销随非空色桶数平方增长。普通模型保留 RGB565 精度，
  // 繁杂贴图用 RGB444 将最坏情况限制在 4096 桶，避免长时间阻塞取消事件。
  const palette = quantize(samples, 255, { format: bins > 4096 ? 'rgb444' : 'rgb565' })
  palette.unshift([0, 0, 0])
  return palette
}

/** 每个色桶在整圈内只匹配一次。逐帧重新建立缓存会使匹配结果受扫描次序影响，
 * 造成静止区域闪烁。每通道保留 7 位，缓存上限 2 MiB，0 同时表示尚未查找。
 */
function colorLookup(palette: number[][]) {
  const cache = new Uint8Array(1 << 21)
  return (r: number, g: number, b: number) => {
    const key = (r >> 1) << 14 | (g >> 1) << 7 | (b >> 1)
    if (cache[key]) return cache[key]
    let nearest = 1, best = Infinity
    for (let i = 1; i < palette.length; i++) {
      const color = palette[i]
      const dr = color[0] - r, dg = color[1] - g, db = color[2] - b
      const distance = dr * dr + dg * dg + db * db
      if (distance < best) { nearest = i; best = distance }
    }
    cache[key] = nearest
    return nearest
  }
}

/** 比较的是播放器已经看到的颜色索引。物体移走后露出的背景也属于变化，必须画回去。
 * 首帧 previous 全为 0，所以天然覆盖完整画布。后续只写变化像素的最小包围矩形。
 */
function difference(width: number, height: number, lookup: ReturnType<typeof colorLookup>) {
  const previous = new Uint8Array(width * height)
  const diff = new Uint8Array(width * height)
  return async (rgba: Uint8ClampedArray, pause: () => Promise<void>) => {
    let left = width, top = height, right = -1, bottom = -1
    for (let y = 0, p = 0; y < height; y++) {
      // 高噪声贴图的第一帧可能连续遇到数十万种新颜色。按行检查耗时，
      // 避免必须等整张图都完成最近色搜索才能响应取消。
      if (y % 64 === 0) await pause()
      for (let x = 0; x < width; x++, p++) {
        const color = lookup(rgba[4 * p], rgba[4 * p + 1], rgba[4 * p + 2])
        if (color === previous[p]) { diff[p] = 0; continue }
        diff[p] = previous[p] = color
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = y
      }
    }
    // 完全静止也输出一帧，1×1 透明像素仅占位计时。否则将各行往前紧凑排列，
    // 避免每一帧再分配一张裁剪图。传给 gifenc 的视图长度必须恰好等于区域面积。
    if (right < 0) return { left: 0, top: 0, w: 1, h: 1, data: diff.subarray(0, 1) }
    const w = right - left + 1, h = bottom - top + 1
    if (w !== width || top) {
      for (let y = 0; y < h; y++) {
        const start = (top + y) * width + left
        diff.copyWithin(y * w, start, start + w)
      }
    }
    return { left, top, w, h, data: diff.subarray(0, w * h) }
  }
}

// gifenc 1.0.3 只支持从左上角绘制。手动模式下，后续帧固定以 8 字节图形控制扩展
// 和 0x2c 图像分隔符开头。只修改其后的两个小端坐标，不触碰调色板或压缩数据。
function positionFrame(bytes: Uint8Array<ArrayBuffer>, left: number, top: number) {
  if (bytes[0] !== 0x21 || bytes[1] !== 0xf9 || bytes[8] !== 0x2c) throw new Error('GIF: invalid frame')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  view.setUint16(9, left, true)
  view.setUint16(11, top, true)
}

export async function encodeGif(source: MovieSource): Promise<void> {
  const { signal, width, height, fps, frames } = source
  // 即使 write 立即返回，也定期回到浏览器事件循环，让进度重绘和取消按钮有机会执行。
  let lastYield = performance.now()
  async function pause() {
    if (performance.now() - lastYield >= 16) {
      await new Promise(resolve => setTimeout(resolve, 0))
      lastYield = performance.now()
    }
    signal.throwIfAborted()
  }
  const palette = await globalPalette(source, pause)
  const depth = Math.max(2, Math.ceil(Math.log2(palette.length)))
  const delta = difference(width, height, colorLookup(palette))
  const gif = GIFEncoder({ auto: false })
  // GIF 时间单位是 1/100 秒，gifenc 的 delay 参数是毫秒。相邻时间戳取整后相减，
  // 保证 12、15 fps 的误差不会逐帧累积，整圈时长与相同时间轴的其他格式一致。
  const timestamp = (index: number) => Math.round(index * 100 / fps) * 10
  for (let i = 0; i < frames; i++) {
    await pause()
    const first = i === 0
    const { data, left, top, w, h } = await delta(pixels(source, i), pause)
    gif.reset()
    if (first) gif.writeHeader()
    gif.writeFrame(data, w, h, {
      first, palette: first ? palette : undefined, colorDepth: depth, repeat: 0,
      delay: timestamp(i + 1) - timestamp(i),
      // 保留前帧内容，透明索引表示跳过该像素。首帧完全不透明，循环时重建整张图。
      dispose: 1, transparent: !first, transparentIndex: 0
    })
    if (i === frames - 1) gif.finish()
    const bytes = gif.bytes()
    if (!first) positionFrame(bytes, left, top)
    signal.throwIfAborted()
    // 每次只保留当前帧的压缩结果，等待主进程写完再取下一帧。取消或写入失败时
    // 直接把异常交给上层回滚临时文件，本层没有跨任务持有的画布、计时器或线程。
    await source.write(bytes)
    signal.throwIfAborted()
    source.progress(i + 1)
  }
}
