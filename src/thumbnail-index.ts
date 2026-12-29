import { fbxTextures } from './asset-library.ts'
import type { LibraryRow } from './asset-rows.ts'
import { extension, folder, isSidecar, resourceLookup } from './import-files.ts'
import type { StoredThumbnail } from './thumbnail-store.ts'
import type { Sample } from './types.ts'

export type ThumbnailEntry = LibraryRow | Sample
type Identity = Pick<StoredThumbnail, 'key' | 'scope' | 'revision'>

// 渲染算法或内置几何发生变化时提升对应版本。文件路径决定覆盖哪条记录，
// 文件状态决定是否仍可用。改动同一模型不会在磁盘上堆积多个历史版本。
const renderVersion = '1'
const samples: Record<Sample, string> = { case: '1', raven: '1', spear: '1' }

export function thumbnailIdentity(entry: ThumbnailEntry): Identity | undefined {
  if (typeof entry === 'string') return {
    scope: 'builtin', key: 'builtin:' + entry, revision: renderVersion + ':' + samples[entry]
  }
  if (!entry.scope) return
  return {
    scope: entry.scope,
    key: JSON.stringify([entry.scope, entry.relativePath]),
    revision: renderVersion + ':' + entry.revision,
  }
}

/** 同一份目录清单只建一次附件索引。磁盘命中时仅重放上次实际用到的路径查询，
 * 不读取 OBJ、MTL、FBX 或 glTF 正文。文件同名回退的结果也参与比较，例如多个
 * 目录出现同名贴图、补齐原始引用路径、删除贴图时均能识别解析结果的变化。
 */
export class ThumbnailIndex {
  private readonly resources: LibraryRow[]
  private lookup?: ReturnType<typeof resourceLookup<LibraryRow>>
  private fbx?: { base: string, lookup: ReturnType<typeof resourceLookup<LibraryRow>> }

  constructor(files: LibraryRow[]) {
    this.resources = files.filter(isSidecar)
  }

  private resolver(entry: LibraryRow) {
    if (extension(entry) !== 'fbx') return this.lookup ??= resourceLookup(this.resources)
    // 仅保留最近一个 FBX 目录的索引，避免多级目录重复持有大批相同纹理。
    const base = folder(entry)
    if (this.fbx?.base !== base) {
      this.fbx = { base, lookup: resourceLookup(fbxTextures(entry, this.resources)) }
    }
    return this.fbx.lookup
  }

  /** null 表示上次没有找到该附件。undefined 表示存在来源不明的临时附件，
   * 不能安全地持久复用这一张图。相对路径变化也会使对应附件失效。
   */
  dependencies(entry: ThumbnailEntry, requests: string[]): StoredThumbnail['dependencies'] | undefined {
    if (typeof entry === 'string' || !requests.length) return []
    const lookup = this.resolver(entry)
    const dependencies: StoredThumbnail['dependencies'] = []
    for (const uri of requests) {
      const match = lookup(uri)
      if (match && !match.scope) return
      dependencies.push([uri, match ? JSON.stringify([match.scope, match.relativePath, match.revision]) : null])
    }
    return dependencies
  }

  matches(entry: ThumbnailEntry, saved: StoredThumbnail): boolean {
    const id = thumbnailIdentity(entry)
    if (!id || id.key !== saved.key || id.revision !== saved.revision || id.scope !== saved.scope) return false
    const current = this.dependencies(entry, saved.dependencies.map(([uri]) => uri))
    return !!current && current.every(([, stamp], index) => stamp === saved.dependencies[index][1])
  }
}
