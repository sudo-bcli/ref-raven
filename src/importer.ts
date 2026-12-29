import { Line, LoadingManager, Mesh, MeshStandardMaterial, Points, Texture, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { TGALoader } from 'three/addons/loaders/TGALoader.js'
import { extension, folder, materialPaths, modelFiles, resourceLookup } from './import-files.ts'
import { t, type TextRow } from './i18n.ts'
import { errors } from './locales/errors.ts'
import type { Progress, ReferenceFile } from './types.ts'

export { filesFromDrop, groupFiles, isImageFile } from './import-files.ts'

// 只将本模块已翻译的错误直接交给 UI。第三方加载器异常作为 cause 保留供调试。
class ModelError extends Error {}

/**
 * 每个模型独享一个虚拟目录和 LoadingManager。模型里的外部引用必须在这批文件中
 * 命中，不把原始路径交给 fetch。资产窗口和普通文件导入遵循相同的路径规则。
 */
function resources(files: ReferenceFile[], entry: ReferenceFile) {
  const lookup = resourceLookup(files)
  const requests = new Set<string>()
  function find(uri: string) {
    // 记录加载器实际尝试过的材质库、缓冲区和贴图，包括未命中的引用。
    // 缺失贴图后来被补齐时，旧预览也应失效。内嵌 data/blob 由下面的分支直接处理。
    requests.add(uri)
    return lookup(uri)
  }

  const manager = new LoadingManager()
  const urls = new Map<ReferenceFile, string>()
  const embedded = new Set<string>()
  // 按文案条目去重，待贴图全部加载完成再翻译，避免导入期间切换语言产生混合提示。
  const warnings = new Set<TextRow>()
  manager.addHandler(/\.tga$/i, new TGALoader(manager))
  manager.onError = () => warnings.add(errors.missingTexture)
  manager.setURLModifier(uri => {
    if (uri.startsWith('data:')) return uri
    if (uri.startsWith('blob:')) {
      // FBXLoader 为内嵌图片生成的临时 URL 也需要在加载结束后统一回收。
      embedded.add(uri)
      return uri
    }
    const file = find(uri)
    if (!file) {
      warnings.add(errors.missingTexture)
      // OBJ 与 FBX 可以缺少贴图后继续展示几何；glTF 缺少的可能是必要顶点缓冲区。
      if (['obj', 'fbx'].includes(extension(entry))) return 'data:,'
      const basename = uri.split(/[/\\]/).at(-1)
      throw new ModelError(t(errors.missingResource, { name: basename ?? uri }))
    }
    let url = urls.get(file)
    if (!url) {
      url = URL.createObjectURL(file)
      urls.set(file, url)
    }
    return url
  })

  // OBJ 和 FBX 的 parse() 返回时图片往往还在解码。先登记一个占位任务，待 parse()
  // 注册完全部子任务后再结束它，防止 onLoad 提前触发并撤销仍在使用的 URL。
  const ready = new Promise<void>(resolve => { manager.onLoad = resolve })
  manager.itemStart(entry.name)
  return {
    manager, warnings, find, requests,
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

type Resources = ReturnType<typeof resources>

async function readOBJ(entry: ReferenceFile, source: Resources) {
  const text = await entry.text()
  const loader = new OBJLoader(source.manager)
  const libraries: MTLLoader.MaterialCreator[] = []
  for (const path of materialPaths(text)) {
    const mtl = source.find(folder(entry) + path)
    if (mtl) libraries.push(new MTLLoader(source.manager).parse(await mtl.text(), folder(mtl)))
    else source.warnings.add(errors.missingMaterial)
  }
  if (libraries.length) {
    // 每个 MTL 文件各有自己的贴图基准目录，不能直接合并 materialsInfo。
    // OBJLoader 在 parse 阶段只调用 create，未命中时返回 undefined 让它生成默认材质。
    // 上游声明要求传入完整 MaterialCreator，因此仅在这个适配点收窄接口。
    loader.setMaterials({
      create(name: string) {
        return libraries.find(lib => Object.hasOwn(lib.materialsInfo, name))?.create(name)
      }
    } as MTLLoader.MaterialCreator)
  }
  return loader.parse(text)
}

async function parse(entry: ReferenceFile, source: Resources): Promise<Object3D> {
  const type = extension(entry)
  if (type === 'obj') return readOBJ(entry, source)
  const data = await entry.arrayBuffer()
  const { manager } = source
  if (type === 'fbx') return new FBXLoader(manager).parse(data, folder(entry))
  if (type === 'stl') {
    // 二进制 STL 的 80 字节文件头后有 4 字节三角形数量，每个三角形占 50 字节。
    // 在 STLLoader 按数量分配内存前排除明显截断的文件；solid 开头可能是文本 STL。
    const header = new TextDecoder().decode(data.slice(0, 9))
    if (!header.includes('solid') && (data.byteLength < 84 ||
      84 + new DataView(data).getUint32(80, true) * 50 > data.byteLength)) {
      throw new ModelError(t(errors.incompleteStl))
    }
    const geometry = new STLLoader(manager).parse(data)
    return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: geometry.hasAttribute('color') }))
  }

  // Draco 解码器路径来自 Three.js 自带的配置，使用独立的加载器。
  // 模型提供的资源路径仍须经过虚拟目录解析；成功或失败均回收解码 Worker。
  const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)
  try {
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
    return (await loader.parseAsync(data, folder(entry))).scene
  } finally {
    draco.dispose()
  }
}

/** 归一化各加载器的输出，保留原始尺寸，由 Viewer 在放置时计算统一的取景范围。 */
export async function loadModel(files: ReferenceFile[], onProgress: Progress = () => {}) {
  const selection = await modelFiles(files, onProgress)
  const { entry, name } = selection
  const source = resources(selection.files, entry)
  try {
    onProgress(t(errors.readingModel))
    const object = await parse(entry, source)
    await source.wait()
    let hasGeometry = false
    object?.traverse(node => {
      if (!(node instanceof Mesh || node instanceof Line || node instanceof Points)) return
      if (node.geometry.attributes.position?.count) hasGeometry = true
      if (node instanceof Mesh && !node.geometry.attributes.normal) node.geometry.computeVertexNormals()
      if (!source.warnings.size) return
      // 贴图未读到时，加载器可能仍创建了一个没有图像的 Texture。清空该材质槽，
      // 保留模型自身的颜色和光照，防止失败的纹理把材质渲染成黑色。
      for (const material of [node.material].flat()) {
        if (!material) continue
        for (const [key, value] of Object.entries(material)) {
          if (value instanceof Texture && !value.image) Reflect.set(material, key, null)
        }
      }
    })
    if (!hasGeometry) throw new ModelError(t(errors.noGeometry))
    // ZIP 内的文件没有独立的磁盘版本，外层压缩包发生变化时整体失效即可。
    const requests = extension(files[0]) === 'zip' ? [] : [...source.requests]
    return { object, name, warnings: Array.from(source.warnings, row => t(row)), requests }
  } catch (error) {
    if (error instanceof ModelError) throw error
    if (error instanceof Error && /KTX2/.test(error.message)) throw new ModelError(t(errors.ktx2), { cause: error })
    throw new ModelError(t(errors.readModel, { name: entry.name }), { cause: error })
  } finally {
    source.dispose()
  }
}
