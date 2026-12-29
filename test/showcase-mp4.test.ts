import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { encodeMp4 } from '../src/showcase/mp4.ts'
import type { MovieSource } from '../src/showcase/movie.ts'

// Node 没有浏览器画布。只替换 WebCodecs 的异步输入输出，用真实 MP4 封装器检查
// 时序、写入和资源释放。这里的模拟字节不用于播放，真实 H.264 解码由应用测试覆盖。
function fixture(t: TestContext, mode: 'ok' | 'abort' | 'error' | 'unsupported' | 'oversize') {
  const controller = new AbortController()
  const canvas = { width: 1440, height: 1440 } as HTMLCanvasElement
  const times: number[] = [], durations: number[] = [], progress: number[] = []
  const writes: Uint8Array[] = []
  const counts = { drawn: 0, framesClosed: 0, encodersClosed: 0, maxQueue: 0 }
  const source: MovieSource = {
    width: canvas.width, height: canvas.height, fps: 30, frames: 90, signal: controller.signal,
    draw(index) {
      assert.equal(index, counts.drawn++)
      return canvas
    },
    progress(done) { progress.push(done) },
    async write(bytes) { writes.push(bytes) }
  }

  class Frame {
    readonly timestamp: number
    constructor(input: HTMLCanvasElement, init: VideoFrameInit) {
      assert.equal(input, canvas)
      this.timestamp = init.timestamp ?? -1
      times.push(this.timestamp)
      durations.push(init.duration ?? 0)
    }
    close() { counts.framesClosed++ }
  }

  class Encoder {
    readonly callbacks: VideoEncoderInit
    state: CodecState = 'unconfigured'
    encodeQueueSize = 0
    ondequeue?: () => void
    static async isConfigSupported(config: VideoEncoderConfig) {
      // 强制第一种编码配置不可用，确认还能按实际支持情况选择备选项。
      return { supported: mode !== 'unsupported' && config.codec === 'avc1.4d0028' }
    }
    constructor(callbacks: VideoEncoderInit) { this.callbacks = callbacks }
    configure(config: VideoEncoderConfig) {
      assert.equal(config.codec, 'avc1.4d0028')
      assert.equal(config.avc?.format, 'avc')
      this.state = 'configured'
    }
    encode(frame: Frame, options: VideoEncoderEncodeOptions) {
      counts.maxQueue = Math.max(counts.maxQueue, ++this.encodeQueueSize)
      // 直到调用方真正让出线程后才释放队列位置。取消或失败时不再调用 dequeue，
      // 以验证等待方可以自行退出，而不是依赖下一帧碰巧完成。
      queueMicrotask(() => {
        if (this.state === 'closed') return
        if (mode === 'abort') return controller.abort()
        if (mode === 'error') return this.callbacks.error(new DOMException('codec failed', 'EncodingError'))
        this.callbacks.output({
          byteLength: mode === 'oversize' ? 128 * 1024 * 1024 : 5,
          type: options.keyFrame ? 'key' : 'delta',
          timestamp: frame.timestamp, duration: null,
          copyTo(data) {
            assert.ok(data instanceof Uint8Array)
            data.set([0, 0, 0, 1, 0x65])
          }
        }, frame.timestamp ? undefined : {
          decoderConfig: { codec: 'avc1.4d0028', description: new Uint8Array([1, 77, 0, 40, 255, 224, 0]) }
        })
        this.encodeQueueSize--
        this.ondequeue?.()
      })
    }
    async flush() { await Promise.resolve() }
    close() {
      this.state = 'closed'
      counts.encodersClosed++
    }
  }

  for (const [name, value] of Object.entries({ VideoFrame: Frame, VideoEncoder: Encoder })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  return { source, times, durations, progress, writes, counts }
}

test('MP4 分帧时长无累计误差，编码队列受限，完成后只写入一次', async t => {
  const { source, times, durations, progress, writes, counts } = fixture(t, 'ok')
  await encodeMp4(source)
  assert.equal(counts.maxQueue, 4)
  assert.equal(counts.framesClosed, 90)
  assert.equal(counts.encodersClosed, 1)
  assert.equal(durations.reduce((sum, duration) => sum + duration, 0), 3_000_000)
  assert.deepEqual(times, Array.from({ length: 90 }, (_, index) => Math.round(index * 1_000_000 / 30)))
  assert.deepEqual(progress, Array.from({ length: 90 }, (_, index) => index + 1))
  assert.equal(writes.length, 1)
  const file = Buffer.from(writes[0])
  assert.equal(file.toString('ascii', 4, 8), 'ftyp')
  assert.ok(file.indexOf('moov') > 0 && file.indexOf('moov') < file.indexOf('mdat'))
  assert.ok(file.includes('avcC'))
})

for (const [mode, name] of [['abort', 'AbortError'], ['error', 'EncodingError'],
  ['unsupported', 'NotSupportedError'], ['oversize', 'QuotaExceededError']] as const) {
  test('MP4 不写入半成品并释放帧和编码器 ' + name, async t => {
    const { source, writes, counts } = fixture(t, mode)
    await assert.rejects(encodeMp4(source), { name })
    assert.equal(writes.length, 0)
    assert.equal(counts.drawn, mode === 'unsupported' ? 0 : 4)
    assert.equal(counts.framesClosed, counts.drawn)
    assert.equal(counts.encodersClosed, mode === 'unsupported' ? 0 : 1)
  })
}
