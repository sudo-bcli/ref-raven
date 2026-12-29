import type { RavenBridge } from '../../electron/bridge.js'
import type { MovieFormat } from './turntable.ts'
import type { MovieSource } from './movie.ts'

type Encoder = (source: MovieSource) => Promise<void>
type Source = Omit<MovieSource, 'write'>

/** 先选择保存位置再开始渲染。编码器负责容器与帧，不接触文件名和 IPC。
 * GIF 可以按帧写，MP4 封装结束后可一次交付。两者都受同一个 IPC 分块上限约束。
 * 只有成功开启事务后才可取消，避免失败的第二次请求误删第一个导出的临时文件。
 */
export async function saveExport(format: MovieFormat | 'png', source: Source, encode: Encoder,
  save: RavenBridge['save'] = window.raven.save) {
  const {signal} = source
  signal.throwIfAborted()
  if (!await save(format)) return false
  try {
    signal.throwIfAborted()
    await encode({...source, async write(bytes) {
      const limit = 4 * 1024 * 1024
      for (let i = 0; i < bytes.length; i += limit) {
        signal.throwIfAborted()
        // IPC 序列化 TypedArray 时可能连带底层缓冲区。切成独立小块再发给主进程。
        await save('append', bytes.slice(i, i + limit))
      }
    }})
    signal.throwIfAborted()
    await save('finish')
    return true
  } catch (error) {
    await save('cancel').catch(() => {})
    throw error
  }
}
