import type { AssetListing, RavenBridge } from '../electron/bridge.js'
import type { ReferenceFile } from './types.ts'
import { modelGroup } from './asset-library.ts'
import { checkLimits, extension, filePath, isSidecar, sidecarModels } from './import-files.ts'
import { t } from './i18n.ts'
import { assetsText } from './locales/assets.ts'

/** 对于窗口内临时拖入的文件，直接复用 Chromium 的 File。记住的磁盘目录只在
 * 页面保留相对路径和大小。两者都用同一套依赖分析生成缩略图和导入模型。
 */
export interface LibraryRow {
  name: string
  relativePath: string
  size: number
  scope: string
  revision: string
  read(signal?: AbortSignal): Promise<ReferenceFile>
}

export function droppedRows(files: ReferenceFile[], keys: string[] = []): LibraryRow[] {
  return files.map((file, index) => ({
    scope: keys[index] || '', revision: file.size + ':' + file.lastModified,
    name: file.name, relativePath: filePath(file), size: file.size, read: async () => file,
  }))
}

export function folderRows(list: AssetListing, readChunk: RavenBridge['readAssetChunk']): LibraryRow[] {
  return list.files.map((entry, index) => ({
    ...entry,
    scope: list.scope,
    async read(signal) {
      const { name, relativePath, size } = entry
      checkLimits(1, size)
      const parts: Uint8Array<ArrayBuffer>[] = []
      let offset = 0
      while (offset < size) {
        // 滚出视野、筛选或换目录后停止发起后续请求，避免旧预览占用传输通道。
        signal?.throwIfAborted()
        // 目录已切换或文件已变化时主进程会返回 null，旧内容不能拼到新文件中。
        const part = await readChunk(list.generation, index, offset)
        if (!part?.length || part.length > size - offset) throw new Error(t(assetsText.fileChanged))
        parts.push(part)
        offset += part.length
      }
      return Object.assign(new File(parts, name), { relativePath })
    },
  }))
}

/** 缓存仅属于一次预览或双击。查找引用时读取过的 OBJ、MTL、glTF 可以直接复用，
 * 不在列表中常驻文件内容。独立模型不必为目录中的每一项都建立依赖解析对象。
 */
export async function loadRow(row: LibraryRow, files: LibraryRow[], signal?: AbortSignal): Promise<ReferenceFile[]> {
  signal?.throwIfAborted()
  checkLimits(1, row.size)
  if (!sidecarModels.includes(extension(row))) return [await row.read(signal)]
  const entries = [row, ...files.filter(isSidecar)].map(file => {
    let pending: Promise<ReferenceFile> | undefined
    const read = () => {
      signal?.throwIfAborted()
      return pending ??= file.read(signal)
    }
    return { ...file, read, text: async () => (await read()).text() }
  })
  const group = await modelGroup(entries[0], entries)
  signal?.throwIfAborted()
  checkLimits(group.length, group.reduce((sum, file) => sum + file.size, 0))
  const result: ReferenceFile[] = []
  // 串行处理大贴图，限制同时在 IPC 通道中传输的数据量。
  for (const file of group) result.push(await file.read())
  return result
}
