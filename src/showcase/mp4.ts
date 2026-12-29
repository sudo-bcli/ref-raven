import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import type { MovieSource } from './movie.ts'

// 1440×1440 的 RGBA 原帧约占 8 MiB。只允许少数帧等候编码，不能把整段
// 动画的像素留在内存。12 秒、18 Mbps 的目标码流约 27 MB，另给动态码率
// 峰值留出余量。上限按编码器实际输出累计，在复制压缩帧和扩展 MP4 缓冲前检查。
const queueLimit = 4
const maxPayload = 48 * 1024 * 1024

async function chooseConfig({ width, height, fps, frames, signal }: MovieSource): Promise<VideoEncoderConfig> {
  signal.throwIfAborted()
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined' ||
      ![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 1440 && n % 2 === 0) ||
      !Number.isInteger(fps) || fps < 1 || fps > 30 ||
      !Number.isInteger(frames) || frames < 1 || frames > 12 * fps) {
    throw new DOMException('Unsupported AVC export settings', 'NotSupportedError')
  }

  // AVC 按 16×16 宏块限制分辨率。Level 3.1 能容纳 3600 个宏块，正方形的
  // 1080 和 1440 需用 Level 4.0。优先 Baseline 避免 B 帧重排，并为只支持
  // Main 的实现保留备选。软件优先可避免和正在渲染场景的 GPU 争用硬件资源。
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const baseline = blocks <= 3600 ? 'avc1.42001f' : 'avc1.420028'
  const bitrate = Math.max(3_000_000, Math.min(18_000_000, Math.round(width * height * fps * 0.32)))
  for (const hardwareAcceleration of ['prefer-software', 'no-preference'] as const) {
    for (const codec of [baseline, 'avc1.4d0028']) {
      const config: VideoEncoderConfig = {
        codec, hardwareAcceleration, width, height, framerate: fps,
        bitrate, bitrateMode: 'variable', latencyMode: 'quality',
        // MP4 需要带长度前缀的 AVC 采样及首帧的 avcC 配置，不能用 Annex B 起始码。
        avc: { format: 'avc' }, alpha: 'discard',
      }
      const supported = await VideoEncoder.isConfigSupported(config).catch(() => null)
      signal.throwIfAborted()
      if (supported?.supported) return config
    }
  }
  throw new DOMException('H.264 encoding is unavailable', 'NotSupportedError')
}

/** 输出一条恒定帧率、无音轨的 MP4 视频。整个文件校验并封装完毕后才交给保存事务。 */
export async function encodeMp4(source: MovieSource): Promise<void> {
  const { width, height, fps, frames, signal } = source
  const config = await chooseConfig(source)
  signal.throwIfAborted()
  const target = new ArrayBufferTarget()
  const muxer = new Muxer({
    target, video: { codec: 'avc', width, height, frameRate: fps },
    // 总帧数已知，预留文件头即可将索引放在媒体数据前，不必再暂存所有压缩帧。
    fastStart: { expectedVideoChunks: frames }
  })

  // WebCodecs 使用整数微秒。每次从帧序号计算相邻时间点，避免将 1/30 秒
  // 四舍五入后不断累加，也让最后一帧在编码器未回传 duration 时仍有正确时长。
  const time = (index: number) => Math.round(index * 1_000_000 / fps)
  let done = 0, bytes = 0
  let failure: unknown
  let wake: (() => void) | undefined
  function resume() {
    wake?.()
    wake = undefined
  }

  // 编码器错误和封装错误都可能发生在异步回调。先记住原始错误再关闭，
  // 唤醒正在等待 dequeue 的循环。若正在 flush，close 会让其立即拒绝。
  function stop(error: unknown) {
    failure ??= error
    resume()
    if (encoder.state !== 'closed') encoder.close()
  }
  const abort = () => stop(signal.reason)
  const encoder = new VideoEncoder({
    error: stop,
    output(chunk, meta) {
      if (signal.aborted || failure) return
      try {
        if (!done && (chunk.type !== 'key' || !meta?.decoderConfig?.description?.byteLength)) {
          throw new DOMException('Missing AVC configuration', 'NotSupportedError')
        }
        // 返回顺序与输入时间轴必须一致，拒绝漏帧、重复帧或无法直接封装的重排帧。
        if (!chunk.byteLength || done >= frames || Math.round(chunk.timestamp * fps / 1_000_000) !== done) {
          throw new DOMException('Unexpected AVC sample', 'EncodingError')
        }
        bytes += chunk.byteLength
        if (bytes > maxPayload) throw new DOMException('MP4 payload too large', 'QuotaExceededError')
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        muxer.addVideoChunkRaw(data, chunk.type, time(done), time(done + 1) - time(done), meta)
        source.progress(++done)
      } catch (error) {
        stop(error)
      }
    }
  })
  encoder.ondequeue = resume
  signal.addEventListener('abort', abort, { once: true })
  try {
    encoder.configure(config)
    for (let i = 0; i < frames; i++) {
      // 按实际排队数量施加背压。快速编码器可能一直不触及上限，也要定期
      // 让出主线程，以便用户点击取消、进度条重绘以及编码回调及时执行。
      if (i && i % queueLimit === 0 && encoder.encodeQueueSize < queueLimit) {
        await new Promise<void>(resolve => setTimeout(resolve, 0))
      }
      while (!failure && encoder.encodeQueueSize >= queueLimit) {
        await new Promise<void>(resolve => { wake = resolve })
      }
      signal.throwIfAborted()
      if (failure) throw failure
      const canvas = source.draw(i)
      signal.throwIfAborted()
      const frame = new VideoFrame(canvas, {
        timestamp: time(i), duration: time(i + 1) - time(i), alpha: 'discard'
      })
      try {
        // 首帧和每两秒的首帧可独立解码，便于播放器定位。encode 接收后就能
        // 释放本地帧引用，下一次 draw 可安全覆盖同一个画布。
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      } finally {
        frame.close()
      }
    }
    await encoder.flush()
    if (failure) throw failure
    if (done !== frames) throw new DOMException('Incomplete AVC output', 'EncodingError')
  } catch (error) {
    signal.throwIfAborted()
    throw failure ?? error
  } finally {
    signal.removeEventListener('abort', abort)
    encoder.ondequeue = null
    if (encoder.state !== 'closed') encoder.close()
  }
  signal.throwIfAborted()
  muxer.finalize()
  await source.write(new Uint8Array(target.buffer))
  signal.throwIfAborted()
}
