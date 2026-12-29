import { readFileSync, writeFileSync, type BigIntStats } from 'node:fs'
import { createHash } from 'node:crypto'
import { open, readdir, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { isEntry, isSidecar, maxBytes } from '../shared/asset-files.ts'
import type { AssetListing } from './bridge.js'

const chunkSize = 4 * 1024 * 1024
interface DiskFile { path: string, size: number, revision: string }
interface Index { root: string, generation: number, files: DiskFile[] }

function validPath(value: unknown): value is string {
  return typeof value === 'string' && path.isAbsolute(value) && !value.includes('\0')
}

// 只对路径做摘要，避免向页面暴露绝对路径。每次进入资料库无需读取几百 MB
// 的模型来判断缓存命中。无法确认真实来源的临时 File 只使用当前窗口的内存缓存。
export function assetScope(file: unknown): string {
  if (!validPath(file)) return ''
  return createHash('sha256').update(path.resolve(file)).digest('hex')
}

// 修改时间、状态变更时间和文件编号都参与比较，覆盖等长文件、保留修改时间
// 的复制替换也能被识别。不要使用访问时间，否则读取缩略图本身就会使缓存失效。
function revision(info: BigIntStats): string {
  return [info.size, info.mtimeNs, info.ctimeNs, info.dev, info.ino].join(':')
}

function within(root: string, file: string) {
  const relative = path.relative(root, file)
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep)
}

/**
 * 每个资产窗口独享一份索引。主进程保存最后选定的目录，渲染层单独管理缩略图。
 * 重建窗口时再读磁盘，因此离线的外接盘不会阻塞应用启动。
 */
export class AssetFolder {
  private readonly settings: string
  private current?: Index
  private request = 0
  private location?: string

  constructor(settings: string) {
    this.settings = settings
    try {
      const saved: unknown = JSON.parse(readFileSync(settings, 'utf8'))
      if (saved && typeof saved === 'object' && 'folder' in saved && validPath(saved.folder)) {
        this.location = saved.folder
      }
    } catch { /* 首次使用或配置损坏时显示文件夹选择入口。 */ }
  }

  get lastFolder() { return this.location }

  // 写入一个很小的本地设置文件，避免快速切换目录时旧操作晚于新操作落盘。
  // 和语言、操作方式分开保存，防止把目录的绝对路径广播到其他窗口。
  private save(folder: string | null): boolean {
    try {
      writeFileSync(this.settings, JSON.stringify({ folder }), 'utf8')
      return true
    } catch { return false }
  }

  dispose() {
    this.request++
    this.current = undefined
  }

  forget(): boolean {
    if (!this.save(null)) return false
    this.dispose()
    this.location = undefined
    return true
  }

  /** 不传选择器表示恢复或刷新。取消对话框不改变已显示的列表。
   * 慢速磁盘扫描中，用户可以换目录或关闭窗口。过期任务没有提交索引及写偏好的权限。
   */
  async browse(choose?: () => Promise<string | undefined>): Promise<AssetListing | null> {
    const generation = ++this.request
    const folder = choose ? await choose() : this.location
    if (!validPath(folder) || generation !== this.request) return null
    const name = path.basename(folder) || path.parse(folder).root.replace(/[\\/]/g, '') || '/'
    const scope = assetScope(folder)
    const result: AssetListing = { name, scope, generation, files: [] }
    try {
      const root = await realpath(folder)
      const disk: DiskFile[] = []
      const pending = [root]
      while (pending.length && generation === this.request) {
        const dir = pending.pop()!
        // 跳过符号链接和目录联接，避免遍历循环以及把目录外的文件列入索引。
        // 一个子目录不可读时仍保留其余模型，根目录不可读时则交由界面提示重试。
        const entries = await readdir(dir, { withFileTypes: true }).catch(error => {
          if (dir === root) throw error
          result.issue = 'partial'
          return []
        })
        for (const entry of entries) {
          if (generation !== this.request) return null
          const file = path.join(dir, entry.name)
          if (entry.isDirectory()) {
            pending.push(file)
            continue
          }
          if (!entry.isFile() || !(isEntry(entry) || isSidecar(entry))) continue
          try {
            const info = await stat(file, { bigint: true })
            if (!info.isFile()) continue
            const relativePath = name + '/' + path.relative(root, file).split(path.sep).join('/')
            const meta = { size: Number(info.size), revision: revision(info) }
            result.files.push({ name: entry.name, relativePath, ...meta })
            disk.push({ path: file, ...meta })
          } catch { result.issue = 'partial' }
        }
      }
      if (generation !== this.request) return null
      this.current = { root, generation, files: disk }
      this.location = folder
      if (choose && !this.save(folder)) result.issue = 'unsaved'
      return result
    } catch {
      if (generation !== this.request) return null
      // 失败的新选择不能覆盖旧索引。恢复失败也不清除本地路径，外接盘重新连接后可重试。
      if (!choose) this.current = undefined
      return { name, scope, generation, files: [], issue: 'unavailable' }
    }
  }

  /** 仅接受当次索引中的数字位置。按块读取，避免通过 IPC 一次复制大型模型。
   * 在扫描与预览或双击之间文件可能被替换，重新核对真实位置及文件状态，防止混用新旧字节。
   */
  async read(generation: unknown, index: unknown, offset: unknown): Promise<Uint8Array<ArrayBuffer> | null> {
    const current = this.current
    if (!current || current.generation !== generation ||
        typeof index !== 'number' || !Number.isSafeInteger(index) ||
        typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0) return null
    const file = current.files[index]
    if (!file || file.size > maxBytes || offset >= file.size) return null
    try {
      const target = await realpath(file.path)
      if (!within(current.root, target)) return null
      const handle = await open(target, 'r')
      try {
        const info = await handle.stat({ bigint: true })
        if (!info.isFile() || revision(info) !== file.revision) return null
        const bytes = new Uint8Array(Math.min(chunkSize, file.size - offset))
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, offset)
        return this.current === current && bytesRead ? bytes.subarray(0, bytesRead) : null
      } finally {
        await handle.close()
      }
    } catch { return null }
  }
}
