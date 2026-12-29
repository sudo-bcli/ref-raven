import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeGif } from '../src/showcase/gif.ts'
import type { MovieSource } from '../src/showcase/movie.ts'

/** 复用同一块 RGBA 模拟 draw。红色像素从 (3,2) 移到 (7,2) 后停留，
 * 可同时检查旧位置擦除、局部坐标和没有变化的帧是否占用正确时间。
 */
function scene(fps: number) {
  const controller = new AbortController()
  const chunks: Uint8Array[] = [], progress: number[] = [], draws: number[] = []
  const width = 12, height = 8
  const data = new Uint8ClampedArray(width * height * 4)
  const canvas = {getContext: () => ({getImageData: () => ({data})})} as unknown as HTMLCanvasElement
  const source: MovieSource = {
    width, height, fps, frames: fps * 3, signal: controller.signal,
    draw(i) {
      assert.ok(i >= 0 && i < this.frames)
      draws.push(i)
      data.fill(255)
      data.set([255, 0, 0, 255], (2 * width + (i ? 7 : 3)) * 4)
      return canvas
    },
    async write(bytes) { chunks.push(bytes) },
    progress(n) { progress.push(n) }
  }
  return {source, controller, chunks, progress, draws}
}

for (const fps of [12, 15, 20]) {
  test(`GIF ${fps} fps 共享调色板、局部更新、无限循环且整圈时长精确`, async () => {
    const {source, chunks, progress, draws} = scene(fps)
    await encodeGif(source)
    assert.equal(chunks.length, source.frames)
    assert.deepEqual(progress, Array.from({length: source.frames}, (_, i) => i + 1))
    assert.deepEqual(draws.slice(-source.frames), progress.map(n => n - 1))
    // 从文件头跳过全局颜色表，核对 NETSCAPE2.0 循环扩展。循环次数 0 表示无限。
    const first = Buffer.from(chunks[0])
    assert.equal(first.toString('ascii', 0, 6), 'GIF89a')
    assert.equal(first[10] & 0x80, 0x80)
    const loop = 13 + 3 * (2 << (first[10] & 7))
    assert.equal(first.toString('ascii', loop + 3, loop + 14), 'NETSCAPE2.0')
    assert.equal(first.readUInt16LE(loop + 16), 0)
    let elapsed = 0
    for (const [i, chunk] of chunks.entries()) {
      const frame = Buffer.from(chunk).subarray(i === 0 ? loop + 19 : 0)
      assert.equal(frame[3], i ? 5 : 4) // disposal=1，后续帧开启透明索引 0
      assert.equal(frame[6], 0)
      elapsed += frame.readUInt16LE(4)
      assert.equal(elapsed, Math.round((i + 1) * 100 / fps))
      assert.equal(frame[8], 0x2c)
      const rect = [9, 11, 13, 15].map(p => frame.readUInt16LE(p))
      assert.deepEqual(rect, i === 0 ? [0, 0, 12, 8] : i === 1 ? [3, 2, 5, 1] : [0, 0, 1, 1])
      assert.equal(frame[17] & 0x80, 0) // 没有逐帧的局部调色板
      assert.equal(frame.at(-1), i === source.frames - 1 ? 0x3b : 0)
    }
    assert.equal(elapsed, 300)
  })
}

test('GIF 取消时停止采样或写入，写入未完成前不推进进度', async () => {
  const early = scene(12)
  early.controller.abort()
  await assert.rejects(encodeGif(early.source), {name: 'AbortError'})
  assert.equal(early.draws.length, 0)

  const {source, progress, controller} = scene(12)
  let writes = 0
  source.write = async () => {
    writes++
    await Promise.resolve()
    controller.abort()
  }
  await assert.rejects(encodeGif(source), {name: 'AbortError'})
  assert.equal(writes, 1)
  assert.deepEqual(progress, [])
})

test('GIF 原样传递落盘错误，便于上层回滚临时文件', async () => {
  const {source, progress} = scene(12)
  const failure = new Error('disk full')
  source.write = async () => { throw failure }
  await assert.rejects(encodeGif(source), failure)
  assert.deepEqual(progress, [])
})
