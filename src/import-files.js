import { unzip } from 'fflate'

const models = ['glb', 'gltf', 'fbx', 'obj', 'stl']
const sidecarModels = ['gltf', 'fbx', 'obj']
const images = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'avif']
const sidecars = new Set([...images, 'mtl', 'bin', 'buffer', 'tga', 'dds', 'ktx2'])
const maxFiles = 4096
const maxBytes = 512 * 1024 * 1024

export const filePath = file => (file.relativePath || file.webkitRelativePath || file.name)
  .replaceAll('\\', '/').replace(/^\/+/, '')
export const extension = file => file.name.match(/\.([^.]+)$/)?.[1].toLowerCase()
export const isImageFile = file => images.includes(extension(file))
const isModel = file => models.includes(extension(file))
const isEntry = file => isModel(file) || extension(file) === 'zip'
const topFolder = file => filePath(file).match(/^([^/]+)\//)?.[1] || ''

function checkLimits(count, bytes = 0) {
  if (count > maxFiles) throw new Error('文件数量过多，请分批导入（最多 4096 个文件）')
  if (bytes > maxBytes) throw new Error('模型和资源合计超过 512 MB，请先精简文件')
}

// Each group starts with one entry point. A model's sidecars are shared by
// reference, so a folder full of textures does not turn into a wall of images.
export function groupFiles(files) {
  const all = Array.from(files)
  checkLimits(all.length)
  // A board embeds its inputs. Keep unrelated documents out of model groups.
  const resources = all.filter(file => sidecars.has(extension(file)))
  const folders = new Set(all.filter(file => sidecarModels.includes(extension(file))).map(topFolder))
  const groups = []
  for (const file of all) {
    const folder = topFolder(file)
    if (sidecarModels.includes(extension(file))) {
      groups.push([file, ...resources.filter(resource => !folder || topFolder(resource) === folder)])
    } else if (isEntry(file) || (isImageFile(file) && !folders.has('') && !folders.has(folder))) {
      groups.push([file])
    }
  }
  return groups
}

// Chrome may return only 100 children per readEntries call. Get all roots
// synchronously, before the drop event's DataTransfer becomes inaccessible.
export async function filesFromDrop(dataTransfer) {
  const roots = Array.from(dataTransfer.items || [], item =>
    item.webkitGetAsEntry?.() || item.getAsFile?.()
  ).filter(Boolean)
  if (!roots.length) return Array.from(dataTransfer.files)
  const files = []
  let count = 0
  async function visit(entry, prefix = '') {
    checkLimits(++count)
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject))
      file.relativePath = prefix + file.name
      files.push(file)
    } else if (entry.isDirectory) {
      const reader = entry.createReader()
      while (true) {
        const entries = await new Promise((resolve, reject) => reader.readEntries(resolve, reject))
        if (!entries.length) break
        for (const child of entries) await visit(child, prefix + entry.name + '/')
      }
    } else files.push(entry)
  }
  for (const root of roots) await visit(root)
  return files
}

async function unpack(archive, budget) {
  const data = new Uint8Array(await archive.arrayBuffer())
  const filter = ({ name, originalSize, size }) => {
    if (/(^|[/\\])(\.[^/\\]+|__MACOSX)([/\\]|$)|[/\\]$/.test(name)) return false
    budget.bytes += Math.max(size, originalSize)
    checkLimits(++budget.count, budget.bytes)
    return true
  }
  const contents = await new Promise((resolve, reject) => {
    unzip(data, { filter }, (error, files) => {
      if (error) reject(error.code ? new Error('无法解压 ZIP，请检查文件是否完整且未加密') : error)
      else resolve(files)
    })
  })
  return Object.entries(contents).map(([path, bytes]) => {
    const relativePath = path.replaceAll('\\', '/')
    return Object.assign(new File([bytes], relativePath.split('/').at(-1)), { relativePath })
  })
}

export async function modelFiles(files, onProgress) {
  checkLimits(files.length, files.reduce((total, file) => total + file.size, 0))
  let entry = files.find(isEntry)
  if (!entry) throw new Error('请选择 GLB、glTF、FBX、OBJ、STL 或 ZIP 模型')
  if (extension(entry) !== 'zip') return { entry, files, name: entry.name }

  onProgress('正在解压模型…')
  const name = entry.name
  const budget = { bytes: 0, count: 0 }
  files = await unpack(entry, budget)
  // Sketchfab source archives can contain source/model.zip plus textures/
  // alongside it. Preserve the outer files when opening this second layer.
  const nested = files.find(file => extension(file) === 'zip')
  if (!files.some(isModel) && nested) files = [...await unpack(nested, budget), ...files]
  entry = files.filter(isModel).sort((a, b) =>
    models.indexOf(extension(a)) - models.indexOf(extension(b)) || filePath(a).localeCompare(filePath(b))
  )[0]
  if (!entry) throw new Error('ZIP 中未找到 GLB、glTF、FBX、OBJ 或 STL 模型')
  return { entry, files, name }
}
