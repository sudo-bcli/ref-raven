import { unzip, type UnzipFileInfo, type Unzipped } from 'fflate'
import {
  type AssetPath, extension, filePath, isEntry, isImageFile, isModel, isSidecar,
  maxBytes, maxFiles, models, sidecarModels
} from '../shared/asset-files.ts'
import { t } from './i18n.ts'
import { errors } from './locales/errors.ts'
import type { Progress, ReferenceFile } from './types.ts'

// 渲染层保留原有导入入口。主进程直接使用共享模块，无需加载解压器或浏览器 API。
export * from '../shared/asset-files.ts'

const topFolder = (file: AssetPath) => filePath(file).match(/^([^/]+)\//)?.[1] || ''

/** 在选中的文件集合中折叠相对路径。Windows 导出的文件名大小写和分隔符常不一致，
 * 比较键统一规范化，界面仍保留原名。这个键不会用于访问磁盘。
 */
export function pathKey(path: string): string {
  const parts: string[] = []
  for (const part of path.normalize().replaceAll('\\', '/').split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/').toLowerCase()
}

export function folder(file: AssetPath) {
  const path = filePath(file)
  return path.slice(0, path.lastIndexOf('/') + 1)
}

/** 资产窗口预选依赖和实际解析模型时使用同一查找规则。优先完整路径。
 * 有些导出器写入绝对路径，只有一个同名文件时才回退到文件名，避免串用贴图。
 */
export function resourceLookup<T extends AssetPath>(files: T[]) {
  const paths = new Map<string, T>()
  const names = new Map<string, T | null>()
  for (const file of files) {
    const name = pathKey(file.name)
    paths.set(pathKey(filePath(file)), file)
    names.set(name, names.has(name) && names.get(name) !== file ? null : file)
  }
  return (uri: string) => {
    if (/^(?:data:|blob:|https?:|\/\/)/i.test(uri)) return
    let path = uri.split(/[?#]/, 1)[0]
    try { path = decodeURIComponent(path) } catch { /* 文件名可能含有未经转义的百分号。 */ }
    const key = pathKey(path)
    return paths.get(key) ?? names.get(key.slice(key.lastIndexOf('/') + 1)) ?? undefined
  }
}

/** 一行 mtllib 可能声明多份材质库，路径自身也可能含空格。只在扩展名后拆分。 */
export function* materialPaths(text: string) {
  for (const [, raw] of text.matchAll(/^[ \t]*mtllib[ \t]+(.+)$/gmi)) {
    for (const path of raw.split('#', 1)[0].trim().split(/(?<=\.mtl)\s+/i)) {
      if (path) yield path.replace(/^(["'])(.*)\1$/, '$2')
    }
  }
}

export function checkLimits(count: number, bytes = 0) {
  if (count > maxFiles) throw new Error(t(errors.fileLimit, { count: maxFiles }))
  if (bytes > maxBytes) throw new Error(t(errors.sizeLimit, { size: maxBytes / (1024 * 1024) }))
}

/**
 * 数组首项是参考本体，后续项是解析它可能用到的资源。同一顶层目录里的多个模型
 * 复用 File 对象，工程编码器可据此去重。直接多选文件时，浏览器通常不提供目录名，
 * 此时 folder 为空，整批文件视为同一目录。与建模无关的文档不会被嵌入工程。
 */
export function groupFiles(files: ReferenceFile[]): ReferenceFile[][] {
  checkLimits(files.length)
  const resources = files.filter(isSidecar)
  const folders = new Set(files.filter(file => sidecarModels.includes(extension(file))).map(topFolder))
  const groups: ReferenceFile[][] = []
  for (const file of files) {
    const folder = topFolder(file)
    if (sidecarModels.includes(extension(file))) {
      groups.push([file, ...resources.filter(resource => !folder || topFolder(resource) === folder)])
    } else if (isEntry(file) || (isImageFile(file) && !folders.has('') && !folders.has(folder))) {
      groups.push([file])
    }
  }
  return groups
}

/**
 * 必须在 drop 事件返回前同步取出所有根节点，之后 DataTransfer 会失去读取权限。
 * 目录里的文件则通过已取得的句柄异步枚举。目录本身也占一个名额，限制空目录树的成本。
 */
export async function filesFromDrop(dataTransfer: DataTransfer): Promise<ReferenceFile[]> {
  const roots = Array.from(dataTransfer.items || [], item =>
    item.webkitGetAsEntry?.() || item.getAsFile?.()
  ).filter(entry => entry != null)
  if (!roots.length) return Array.from(dataTransfer.files)
  const files: ReferenceFile[] = []
  let count = 0
  async function visit(entry: FileSystemEntry | File, prefix = ''): Promise<void> {
    checkLimits(++count)
    if (entry instanceof File) {
      files.push(entry)
    } else if (entry.isFile) {
      // DOM 的 FileSystemEntry 根据布尔字段区分子类，TS 不能直接据此收窄类型。
      const handle = entry as FileSystemFileEntry
      const file = await new Promise<ReferenceFile>((resolve, reject) => handle.file(resolve, reject))
      file.relativePath = prefix + file.name
      files.push(file)
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader()
      // Chromium 一次可能只返回 100 项。必须沿用同一个 reader，直到返回空数组。
      while (true) {
        const entries = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
        if (!entries.length) break
        for (const child of entries) await visit(child, prefix + entry.name + '/')
      }
    }
  }
  for (const root of roots) await visit(root)
  return files
}

/**
 * 两层 ZIP 共用一份预算。filter 在 fflate 为条目分配解压缓冲区之前执行。
 * 已计入的外层文件不可在进入内层时清零，外层纹理与内层模型可能需要同时驻留内存。
 */
async function unpack(archive: ReferenceFile, budget: { bytes: number, count: number }) {
  const data = new Uint8Array(await archive.arrayBuffer())
  const filter = ({ name, originalSize, size }: UnzipFileInfo) => {
    if (/(^|[/\\])(\.[^/\\]+|__MACOSX)([/\\]|$)|[/\\]$/.test(name)) return false
    budget.bytes += Math.max(size, originalSize)
    checkLimits(++budget.count, budget.bytes)
    return true
  }
  const contents = await new Promise<Unzipped>((resolve, reject) => {
    unzip(data, { filter }, (error, files) => {
      if (error) reject(new Error(t(errors.unzipFailed), { cause: error }))
      else resolve(files)
    })
  })
  return Object.entries(contents).map(([path, bytes]) => {
    const relativePath = path.replaceAll('\\', '/')
    const name = relativePath.slice(relativePath.lastIndexOf('/') + 1)
    return Object.assign(new File([bytes], name), { relativePath })
  })
}

/** 原始文件先检查总大小，压缩包再单独检查展开后的大小。界面始终显示用户选中的外层文件名。 */
export async function modelFiles(files: ReferenceFile[], onProgress: Progress) {
  checkLimits(files.length, files.reduce((total, file) => total + file.size, 0))
  let entry = files.find(isEntry)
  if (!entry) throw new Error(t(errors.chooseModel))
  if (extension(entry) !== 'zip') return { entry, files, name: entry.name }

  onProgress(t(errors.unpacking))
  const name = entry.name
  const budget = { bytes: 0, count: 0 }
  files = await unpack(entry, budget)
  // 常见资源包把模型放在 source/model.zip，贴图放在外层 textures/。
  // 只在外层找不到模型时展开一个内层 ZIP，保留两处资源，且不继续递归。
  const nested = files.find(file => extension(file) === 'zip')
  if (!files.some(isModel) && nested) files = [...await unpack(nested, budget), ...files]
  entry = files.filter(isModel).sort((a, b) =>
    models.indexOf(extension(a)) - models.indexOf(extension(b)) || filePath(a).localeCompare(filePath(b))
  )[0]
  if (!entry) throw new Error(t(errors.noModelInZip))
  return { entry, files, name }
}
