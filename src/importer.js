import { LoadingManager, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { TGALoader } from 'three/addons/loaders/TGALoader.js'
import { extension, filePath, modelFiles } from './import-files.js'

export { filesFromDrop, groupFiles, isImageFile } from './import-files.js'

class ModelError extends Error {}

function folder(file) {
  const path = filePath(file)
  return path.slice(0, path.lastIndexOf('/') + 1)
}

function pathKey(path) {
  const parts = []
  for (const part of path.normalize().replaceAll('\\', '/').split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/').toLowerCase()
}

// Treat the selection as a virtual directory. Paths in the model can only
// resolve to selected files, never to a network request or a disk path.
function resources(files, entry) {
  const paths = new Map()
  const names = new Map()
  for (const file of files) {
    paths.set(pathKey(filePath(file)), file)
    const name = pathKey(file.name)
    names.set(name, names.has(name) ? null : file)
  }
  function find(uri) {
    let path = uri.split(/[?#]/, 1)[0]
    try { path = decodeURIComponent(path) } catch { /* literal '%' in a filename */ }
    const key = pathKey(path)
    return paths.get(key) || names.get(key.split('/').at(-1))
  }

  const manager = new LoadingManager()
  const urls = new Map()
  const embedded = new Set()
  const warnings = new Set()
  const missingTexture = '部分贴图未能读取，请将模型和贴图一起导入'
  manager.addHandler(/\.tga$/i, new TGALoader(manager))
  manager.onError = () => warnings.add(missingTexture)
  manager.setURLModifier(uri => {
    if (uri.startsWith('data:')) return uri
    if (uri.startsWith('blob:')) {
      // FBXLoader creates blob URLs for embedded images without revoking them.
      embedded.add(uri)
      return uri
    }
    const file = find(uri)
    if (!file) {
      warnings.add(missingTexture)
      if (['obj', 'fbx'].includes(extension(entry))) return 'data:,'
      const basename = uri.split(/[/\\]/).at(-1)
      throw new ModelError(`缺少资源 ${basename}，请拖入完整文件夹或 ZIP`)
    }
    if (!urls.has(file)) urls.set(file, URL.createObjectURL(file))
    return urls.get(file)
  })

  // Keep a root item open until parsing has scheduled all the asynchronous
  // texture loads. In particular, OBJ and FBX return before images are ready.
  const ready = new Promise(resolve => { manager.onLoad = resolve })
  manager.itemStart(entry.name)
  return {
    manager, warnings, find,
    wait() {
      manager.itemEnd(entry.name)
      return ready
    },
    dispose() {
      for (const url of urls.values()) URL.revokeObjectURL(url)
      for (const url of embedded) URL.revokeObjectURL(url)
    }
  }
}

async function readOBJ(entry, source) {
  const text = await entry.text()
  const loader = new OBJLoader(source.manager)
  const libraries = []
  for (const [, path] of text.matchAll(/^\s*mtllib\s+(.+)$/gmi)) {
    const mtl = source.find(folder(entry) + path.trim())
    if (mtl) libraries.push(new MTLLoader(source.manager).parse(await mtl.text(), folder(mtl)))
    else source.warnings.add('未找到 MTL 材质文件，已使用默认材质')
  }
  if (libraries.length) {
    loader.setMaterials({
      create(name) {
        return libraries.find(lib => Object.hasOwn(lib.materialsInfo, name))?.create(name)
      }
    })
  }
  return loader.parse(text)
}

async function parse(entry, source) {
  const type = extension(entry)
  if (type === 'obj') return readOBJ(entry, source)
  const data = await entry.arrayBuffer()
  const { manager } = source
  if (type === 'fbx') return new FBXLoader(manager).parse(data, folder(entry))
  if (type === 'stl') {
    // STLLoader allocates arrays from the binary triangle count. Check it
    // against the file length first, before passing it a truncated export.
    const header = new TextDecoder().decode(data.slice(0, 9))
    if (!header.includes('solid') && 84 + new DataView(data).getUint32(80, true) * 50 > data.byteLength) {
      throw new ModelError('STL 文件不完整，请重新导出')
    }
    const geometry = new STLLoader(manager).parse(data)
    return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: !!geometry.hasColors }))
  }

  // The decoder has its own manager so only Three's bundled decoder URLs
  // bypass the virtual directory used for model-supplied paths.
  const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)
  try {
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
    return (await loader.parseAsync(data, folder(entry))).scene
  } finally {
    draco.dispose()
  }
}

export async function loadModel(files, onProgress = () => {}) {
  const selection = await modelFiles(Array.from(files), onProgress)
  const { entry, name } = selection
  const source = resources(selection.files, entry)
  try {
    onProgress('正在读取模型…')
    const object = await parse(entry, source)
    await source.wait()
    let hasGeometry = false
    object?.traverse(node => {
      if (node.geometry?.attributes.position?.count) hasGeometry = true
      if (node.isMesh && !node.geometry.attributes.normal) node.geometry.computeVertexNormals()
      if (!source.warnings.size) return
      for (const material of [node.material].flat()) {
        if (!material) continue
        for (const [key, value] of Object.entries(material)) {
          if (value?.isTexture && !value.image) material[key] = null
        }
      }
    })
    if (!hasGeometry) throw new ModelError('模型中没有可显示的几何体')
    return { object, name, warnings: [...source.warnings] }
  } catch (error) {
    if (error instanceof ModelError) throw error
    if (/KTX2/.test(error.message)) throw new ModelError('模型需要 KTX2 贴图，请改用普通贴图版本')
    throw new ModelError(`无法读取 ${entry.name}，请检查模型格式和文件完整性`, { cause: error })
  } finally {
    source.dispose()
  }
}
