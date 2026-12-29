import { extension, filePath, folder, isEntry, isSidecar, materialPaths, maxBytes, pathKey, resourceLookup } from './import-files.ts'
import type { AssetPath } from '../shared/asset-files.ts'

/** 依赖分析只读取 OBJ、MTL 或 glTF 的文本。浏览器 File 与目录中按需读取的条目
 * 都实现这个接口，返回组内保留各自的类型，交由调用方取得真正要加载的文件。
 */
export interface AssetSource extends AssetPath {
  size: number
  text(): Promise<string>
}

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** 浏览目录只查看路径，不会读取模型或解压 ZIP。排序新数组，保留原文件组顺序。 */
export function indexModels<T extends AssetPath>(files: T[]): T[] {
  return files.filter(isEntry)
    .sort((a, b) => order.compare(filePath(a), filePath(b)))
}

function resolver<T extends AssetPath>(files: T[]) {
  const lookup = resourceLookup(files)
  return (owner: AssetPath, uri: string) => {
    const path = uri.trim().replace(/^(["'])(.*)\1$/, '$2')
    // data URI 已内嵌，无需在资料库匹配；远程地址也不能按文件名误选本地附件。
    if (/^(?:data:|blob:|https?:|\/\/)/i.test(path)) return
    return lookup(folder(owner) + path)
  }
}

const isBuffer = (file: AssetPath) => ['bin', 'buffer'].includes(extension(file))
const isTexture = (file: AssetPath) => !isBuffer(file) && extension(file) !== 'mtl'

// FBXLoader 在导入时才知道实际需要哪些纹理。导入与缓存校验要从同一目录范围
// 内解析引用，不能用全库唯一文件名替换同一个 FBX 目录下本来唯一的贴图。
export function fbxTextures<T extends AssetPath>(model: AssetPath, resources: T[]): T[] {
  const base = folder(model) ? pathKey(folder(model)) + '/' : ''
  return resources.filter(file => isTexture(file) && pathKey(filePath(file)).startsWith(base))
}

/** MTL 的贴图名称可能带空格。只跳过开头的贴图参数，保留后面的完整路径。 */
function texturePath(value: string): string {
  if (!value.startsWith('-')) return value
  const words = value.split(/\s+/)
  let i = 0
  while (i + 1 < words.length && words[i].startsWith('-')) {
    const option = words[i++].toLowerCase()
    if (option === '-s' || option === '-o' || option === '-t') {
      // 缩放、偏移和扰动均允许 1 至 3 个分量，包括负数。
      for (let n = 0; n < 3 && Number.isFinite(Number(words[i])); n++) i++
    } else i += option === '-mm' ? 2 : 1
  }
  return words.slice(i).join(' ')
}

/**
 * 为当前要生成缩略图或打开的模型收集本地附件。首项始终是所选模型，
 * 后续复用原条目实例。对于 File，多模型共享同一贴图时保存工程也只写一份。
 * 这里不替代加载器做格式校验。解析失败时交回已知文件，让正式导入流程
 * 给出一致的错误信息，无需在资料库维护第二套模型格式错误提示。
 */
export async function modelGroup<T extends AssetSource>(model: T, files: T[]): Promise<T[]> {
  const kind = extension(model)
  if (!['obj', 'gltf', 'fbx'].includes(kind) || model.size > maxBytes) return [model]
  const resources = files.filter(isSidecar)
  if (kind === 'fbx') {
    // 二进制 FBX 不做二次解析。目录前缀带斜杠，避免 a/ 匹配到 a2/。
    return [model, ...fbxTextures(model, resources)]
  }

  const find = resolver(resources)
  const group = new Set([model])
  let bytes = model.size
  function add(file: T) {
    if (group.has(file)) return
    group.add(file)
    bytes += file.size
  }
  try {
    const text = await model.text()
    if (kind === 'gltf') {
      const data: unknown = JSON.parse(text)
      if (!data || typeof data !== 'object') return [model]
      // 图像也能通过 bufferView 内嵌在二进制缓冲区中，此时没有独立 URI。
      function collect(entries: unknown, accepts: (file: AssetPath) => boolean) {
        if (!Array.isArray(entries)) return
        for (const entry of entries) {
          if (typeof entry?.uri !== 'string') continue
          const file = find(model, entry.uri)
          if (file && accepts(file)) add(file)
        }
      }
      if ('buffers' in data) collect(data.buffers, isBuffer)
      if ('images' in data) collect(data.images, isTexture)
    } else {
      // 先从 OBJ 收集材质库，再以每份 MTL 自己所在的目录解析贴图。
      for (const path of materialPaths(text)) {
        const material = find(model, path)
        if (material && extension(material) === 'mtl') add(material)
      }
      for (const material of group) {
        if (bytes > maxBytes) break
        if (extension(material) !== 'mtl') continue
        const content = await material.text()
        for (const [, raw] of content.matchAll(/^[ \t]*(?:map_\w+|bump|norm|disp|decal|refl)[ \t]+(.+)$/gmi)) {
          const texture = find(material, texturePath(raw.trim()))
          if (texture && isTexture(texture)) add(texture)
        }
      }
    }
  } catch {
    // 保留原文件，加载器会区分损坏的模型、缺失的附件以及无法访问的源文件。
  }
  return [...group]
}
