import { MAX_SIDE, validRect } from './board-layout.ts'
import { t } from './i18n.ts'
import { errors } from './locales/errors.ts'
import { samples } from './types.ts'
import type { BoardData, BoardEntry, Pose, ReferenceFile } from './types.ts'

// .raven 的顺序为 8 字节签名、4 字节小端无符号清单长度、UTF-8 JSON 清单、
// 按清单顺序拼接的素材原始字节。清单长度以字节计，中文路径的字符数不能代替它。
const signature = 'RAVEN01\n'
const prefixSize = 12
const maxHeader = 16 * 1024 * 1024
const chunkSize = 4 * 1024 * 1024

interface Asset {
  name: string
  size: number
  type: string
  path: string
}

// 磁盘中只保存素材编号。同一贴图可以被多个模型引用，内置示例的编号列表为空。
interface Manifest {
  items: (Omit<BoardEntry, 'files'> & { files: number[] })[]
  assets: Asset[]
}

/** 写入前检查尺寸、坐标、示例和视角，避免生成当前版本无法重新打开的工程。 */
export function encodeBoard({ items }: BoardData): Blob {
  if (!items.every(validRect)) throw new Error(t(errors.invalidLayoutForSave))
  if (items.some(item => item.pose !== undefined && !validPose(item.pose))) throw new Error(t(errors.invalidPose))
  const ids = new Map<ReferenceFile, number>()
  const assets: Asset[] = []
  const blobs: ReferenceFile[] = []
  const entries: Manifest['items'] = items.map(({ files, pose, x, y, width, height }) => ({
    x, y, width, height, pose,
    files: files.map(file => {
      // 按 File 实例去重。不同目录下同名、同大小的文件也可能有不同内容。
      const known = ids.get(file)
      if (known !== undefined) return known
      const id = assets.length
      ids.set(file, id)
      const { name, size, type } = file
      const path = file.relativePath || file.webkitRelativePath || name
      assets.push({ name, size, type, path })
      blobs.push(file)
      return id
    })
  }))
  const json = new TextEncoder().encode(JSON.stringify({ items: entries, assets }))
  if (json.byteLength > maxHeader) throw new Error(t(errors.tooManyItems))
  const size = new DataView(new ArrayBuffer(4))
  size.setUint32(0, json.byteLength, true)
  return new Blob([signature, size, json, ...blobs], { type: 'application/octet-stream' })
}

// JSON.parse 的结果来自外部文件。先检查容器形状，再逐项验证字段及索引，
// 通过校验之前不对大块文件数据创建副本，也不创建模型预览。
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function list(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

function validPose(value: unknown): value is Partial<Pose> {
  if (!record(value)) return false
  const { q, x, y, zoom, light, projection, mode, sample } = value
  // 旧工程可能只包含部分视角设置。缺省值和数值范围由渲染器按素材类型处理。
  return (sample === undefined || samples.some(id => id === sample)) &&
    (q === undefined || (list(q) && q.length === 4 && q.every(Number.isFinite))) &&
    [x, y, zoom, light].every(n => n === undefined || Number.isFinite(n)) &&
    (projection === undefined || projection === 'perspective' || projection === 'ortho') &&
    (mode === undefined || mode === 'normal' || mode === 'clay' || mode === 'wire' || mode === 'silhouette')
}

function restoreSide(value: unknown): unknown {
  // 旧版可能把 32000 写成 32000.000000000004。只在读取时校正这一级舍入误差，
  // 不截断实际超限的布局，也不放宽新文件的写入范围。
  return typeof value === 'number' && value > MAX_SIDE && value - MAX_SIDE <= MAX_SIDE * Number.EPSILON
    ? MAX_SIDE : value
}

function readManifest(data: unknown, remaining: number): Manifest {
  if (!record(data) || !list(data.items) || !list(data.assets) || (!data.items.length && data.assets.length)) {
    throw new Error(t(errors.invalidManifest))
  }
  const assets = data.assets.map(asset => {
    if (!record(asset)) throw new Error(t(errors.invalidAsset))
    const { name, type, path, size } = asset
    // 用剩余长度检查每个分段，最后必须刚好到文件末尾，拒绝截断或多余数据。
    if (typeof name !== 'string' || typeof path !== 'string' || typeof type !== 'string' ||
        typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0 || size > remaining) {
      throw new Error(t(errors.invalidAssetMetadata))
    }
    remaining -= size
    return { name, type, path, size }
  })
  if (remaining !== 0) throw new Error(t(errors.assetSizeMismatch))

  const items = data.items.map(item => {
    if (!record(item) || !list(item.files)) throw new Error(t(errors.missingFileList))
    const rect = { x: item.x, y: item.y, width: restoreSide(item.width), height: restoreSide(item.height) }
    if (!validRect(rect)) throw new Error(t(errors.invalidLayout))
    const pose = item.pose
    if (pose !== undefined && !validPose(pose)) throw new Error(t(errors.invalidPose))
    const files = item.files.map(id => {
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 0 || id >= assets.length) {
        throw new Error(t(errors.missingAsset))
      }
      return id
    })
    return pose === undefined ? { ...rect, files } : { ...rect, files, pose }
  })
  return { items, assets }
}

export async function decodeBoard(blob: Blob): Promise<BoardData> {
  let offset: number
  let data: unknown
  try {
    const prefix = await blob.slice(0, prefixSize).arrayBuffer()
    if (new TextDecoder().decode(prefix.slice(0, 8)) !== signature) throw new Error()
    const length = new DataView(prefix).getUint32(8, true)
    offset = prefixSize + length
    if (length > maxHeader || offset > blob.size) throw new Error()
    data = JSON.parse(await blob.slice(prefixSize, offset).text())
  } catch (cause) {
    throw new Error(t(errors.invalidBoard), { cause })
  }
  const { assets, items } = readManifest(data, blob.size - offset)

  // 浏览器选取的 File 可能仍依赖磁盘上的旧文件。若直接保留它的 slice，
  // 第一次覆盖保存后，再次保存或调整视角时可能读不到原素材。仅对 File 读一次
  // 字节流，让浏览器建立独立 Blob，再从中切片。内存 Blob 可直接复用。
  let source = blob
  if (blob instanceof File) {
    try {
      source = await new Response(blob.stream()).blob()
      if (source.size !== blob.size) throw new Error(t(errors.sizeChanged))
    } catch (cause) {
      throw new Error(t(errors.readAssets), { cause })
    }
  }
  const files = assets.map(({ name, type, path, size }) => {
    const file: ReferenceFile = new File([source.slice(offset, offset + size)], name, { type })
    file.relativePath = path
    offset += size
    return file
  })
  return { items: items.map(item => ({ ...item, files: item.files.map(id => files[id]) })) }
}

// 每个窗口只允许一个进行中的保存事务。第二个参数允许测试替换原生桥，
// 从而在 Node 环境验证 IPC 的顺序、分块大小和取消流程。
let saving = false
export async function saveBlob(blob: Blob, send: Window['raven']['save'] = window.raven.save): Promise<boolean> {
  if (saving) return false
  saving = true
  try {
    if (!await send('begin')) return false
    // 等主进程写完一块再发下一块，避免多个大块同时排在 IPC 队列中。
    for (let i = 0; i < blob.size; i += chunkSize) {
      const bytes = new Uint8Array(await blob.slice(i, i + chunkSize).arrayBuffer())
      await send('append', bytes)
    }
    await send('finish')
    return true
  } catch (cause) {
    // 失败时通知主进程删除临时文件。清理失败也应保留最初的读写异常。
    await send('cancel').catch(() => {})
    throw new Error(t(errors.saveFailed), { cause })
  } finally {
    saving = false
  }
}
