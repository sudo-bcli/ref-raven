/**
 * 主进程枚举目录时只有名称和相对路径，渲染层还可能拿到浏览器 File。
 * 按结构接受二者，筛选模型和附件时无需打开文件，也不依赖 DOM 或 Electron。
 */
export interface AssetPath {
  name: string
  relativePath?: string
  webkitRelativePath?: string
}

// 顺序同时决定 ZIP 里存在多个模型时的优先级。glTF、FBX、OBJ 可能引用同目录的
// 其他文件；GLB、STL 和压缩包按独立入口处理，避免把所有照片都当成贴图。
export const models: readonly string[] = ['glb', 'gltf', 'fbx', 'obj', 'stl']
export const sidecarModels: readonly string[] = ['gltf', 'fbx', 'obj']
const images = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'avif']
const sidecars = new Set([...images, 'mtl', 'bin', 'buffer', 'tga', 'dds', 'ktx2'])
export const maxFiles = 4096
export const maxBytes = 512 * 1024 * 1024

/** 统一拖入目录、压缩包和 .raven 工程三种来源的路径，仅作为本次导入的相对键。 */
export const filePath = (file: AssetPath) => (file.relativePath || file.webkitRelativePath || file.name)
  .replaceAll('\\', '/').replace(/^\/+/, '')
export const extension = (file: AssetPath) => file.name.match(/\.([^.]+)$/)?.[1].toLowerCase() ?? ''
export const isImageFile = (file: AssetPath) => images.includes(extension(file))
export const isModel = (file: AssetPath) => models.includes(extension(file))
export const isSidecar = (file: AssetPath) => sidecars.has(extension(file))
export const isEntry = (file: AssetPath) => isModel(file) || extension(file) === 'zip'
