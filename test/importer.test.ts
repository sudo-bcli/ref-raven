import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { Mesh, MeshPhongMaterial, MeshStandardMaterial } from 'three'
import { filesFromDrop, groupFiles, isImageFile, loadModel } from '../src/importer.ts'
import { modelGroup } from '../src/asset-library.ts'

// Three.js 从 blob URL 读取数据时也会派发进度事件，Node 的部分版本没有该浏览器 API。
// 测试只需要事件能够构造，所有模型解析与文件内容读取仍使用真实实现。
if (typeof ProgressEvent === 'undefined') {
  Object.assign(globalThis, { ProgressEvent: Event })
  after(() => { Reflect.deleteProperty(globalThis, 'ProgressEvent') })
}

const file = (path: string, data: BlobPart = '') =>
  Object.assign(new File([data], path.slice(path.lastIndexOf('/') + 1)), { relativePath: path })
const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])

// uri 缺省时 JSON 对应 GLB 内嵌缓冲区，传入路径则用于校验外部资源定位。
function gltf(uri?: string, material?: number) {
  return {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: triangle.byteLength }],
    buffers: [{ uri, byteLength: triangle.byteLength }]
  }
}

test('独立素材分组，glTF 和 OBJ 共用资源且不重复导入贴图', () => {
  const files = ['photo.JPG', 'one.glb', 'package.zip', 'dir/a.gltf', 'dir/parts/b.obj',
    'dir/scene.bin', 'dir/mat.mtl', 'dir/textures/wood.webp', 'two.STL', 'ignored.txt'].map(path => file(path))
  const groups = groupFiles(files)
  assert.deepEqual(groups.map(group => group[0].name), ['photo.JPG', 'one.glb', 'package.zip', 'a.gltf', 'b.obj', 'two.STL'])
  for (const group of groups.slice(3, 5)) assert.deepEqual(group.slice(1), files.slice(5, 8))
  assert.equal(isImageFile(groups[0][0]), true)
  assert.equal(groupFiles([file('a.fbx'), file('diffuse.png')]).length, 1)
  assert.equal(groupFiles([file('a.obj'), file('notes.txt')])[0].length, 1)
})

test('完整读取拖入目录的所有批次并保留相对路径', async () => {
  const leaf = (name: string) => ({ isFile: true, file: (resolve: FileCallback) => resolve(new File([], name)) })
  const batches = [[leaf('scene.gltf')], [leaf('scene.bin')], []]
  const folder = {
    name: 'room', isDirectory: true,
    createReader: () => ({
      readEntries: (done: (items: ReturnType<typeof leaf>[]) => void) => done(batches.shift() ?? [])
    })
  }
  // Node 没有目录拖放 API，只有此处的测试替身省略真实 DataTransfer 的其他成员。
  const transfer = { items: [{ webkitGetAsEntry: () => folder }] } as unknown as DataTransfer
  const files = await filesFromDrop(transfer)
  assert.deepEqual(files.map(item => item.relativePath), ['room/scene.gltf', 'room/scene.bin'])
})

test('读取独立二进制 GLB 模型', async () => {
  const json = JSON.stringify(gltf())
  const padded = json.padEnd(Math.ceil(json.length / 4) * 4, ' ')
  const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + triangle.byteLength, padded.length, 0x4e4f534a])
  const binHeader = new Uint32Array([triangle.byteLength, 0x004e4942])
  const { object } = await loadModel([new File([header, padded, binHeader, triangle], 'triangle.glb')])
  assert.ok(object.children[0] instanceof Mesh)
  assert.deepEqual(object.children[0].geometry.attributes.position.array, triangle)
})

test('解析嵌套压缩包内 glTF 资源的相对路径及转义字符', async t => {
  const model = {
    ...gltf('../data/mesh%20A.bin', 0),
    images: [{ uri: '../textures/wood.png' }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }]
  }
  // 模拟浏览器解码，用实际 Blob 的内容作为标记，以便区分同名文件。
  // 结束时恢复运行环境，即使某个断言失败也不会影响下一个测试。
  const browser = { self: globalThis, createImageBitmap: async (blob: Blob) => ({ payload: await blob.text() }) }
  for (const [key, value] of Object.entries(browser)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const revoke = t.mock.method(URL, 'revokeObjectURL')
  const zipped = zipSync({
    'source/box.zip': zipSync({
      'model/scene.gltf': strToU8(JSON.stringify(model)),
      'data/mesh A.BIN': new Uint8Array(triangle.buffer),
      'wrong/mesh A.BIN': new Uint8Array(36)
    }),
    'textures/wood.png': strToU8('wood')
  })
  const { object, name, warnings } = await loadModel([file('box.zip', zipped)])
  assert.equal(name, 'box.zip')
  assert.deepEqual(warnings, [])
  const mesh = object.children[0]
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
  assert.deepEqual(mesh.geometry.attributes.position.array, triangle)
  assert.deepEqual(mesh.material.map?.image, { payload: 'wood' })
  assert.equal(revoke.mock.callCount(), 2)
})

test('缺失或外部缓冲区不触发文件系统或网络请求', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected external request') })
  for (const path of ['missing.bin', 'file:///tmp/missing.bin', 'https://example.org/missing.bin']) {
    await assert.rejects(loadModel([file('scene.gltf', JSON.stringify(gltf(path)))]), /缺少资源 missing.bin/)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('回退到文件名匹配时只接受唯一候选', async () => {
  const scene = file('scene.gltf', JSON.stringify(gltf('old/location/mesh.bin')))
  const mesh = file('new/MESH.BIN', triangle)
  const { object } = await loadModel([scene, mesh])
  assert.ok(object.children[0] instanceof Mesh)
  assert.deepEqual(object.children[0].geometry.attributes.position.array, triangle)
  await assert.rejects(loadModel([scene, mesh, file('other/mesh.bin', triangle)]), /缺少资源 mesh.bin/)
})

test('从资产列表选择 OBJ 时能解析同一行的多份 MTL 和带空格的路径', async () => {
  const obj = file('models/box.obj', 'mtllib ../wood.mtl blue steel.mtl # shared\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl Blue\nf 1 2 3')
  const wood = file('wood.mtl', 'newmtl Wood\nKd 1 0 0')
  const steel = file('models/blue steel.mtl', 'newmtl Blue\nKd 0 0 1')
  const group = await modelGroup(obj, [obj, file('models/unrelated.mtl'), wood, steel])
  assert.deepEqual(group.map(f => f.name), ['box.obj', 'wood.mtl', 'blue steel.mtl'])
  const { object, warnings } = await loadModel(group)
  assert.deepEqual(warnings, [])
  const mesh = object.children[0]
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshPhongMaterial)
  assert.equal(mesh.material.color.getHex(), 0x0000ff)
})

test('OBJ 读取 MTL 材质，缺失时使用默认材质', async () => {
  const obj = file('box.obj', 'mtllib paint.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl Red\nf 1 2 3')
  const { object } = await loadModel([file('paint.mtl', 'newmtl Red\nKd 1 0 0'), obj])
  assert.ok(object.children[0] instanceof Mesh && object.children[0].material instanceof MeshPhongMaterial)
  assert.equal(object.children[0].material.color.getHex(), 0xff0000)
  assert.match((await loadModel([obj])).warnings[0], /MTL/)
})

test('读取二进制 STL，拒绝截断的几何数据', async () => {
  const data = new ArrayBuffer(84 + 50)
  new DataView(data).setUint32(80, 1, true)
  new Float32Array(data, 96, 9).set(triangle)
  const { object } = await loadModel([file('part.stl', data)])
  assert.ok(object instanceof Mesh)
  assert.deepEqual(object.geometry.attributes.position.array, triangle)
  await assert.rejects(loadModel([file('short.stl', data.slice(0, 120))]), /不完整/)
  await assert.rejects(loadModel([file('no-header.stl', data.slice(0, 8))]), /不完整/)
})

test('为损坏、空白或超限的模型给出具体的导入错误', async () => {
  await assert.rejects(loadModel([file('broken.zip')]), /解压/)
  await assert.rejects(loadModel([file('empty.zip', zipSync({ 'readme.txt': strToU8('text') }))]), /未找到/)
  await assert.rejects(loadModel([file('empty.obj')]), /几何体/)
  await assert.rejects(loadModel([file('broken.fbx')]), /无法读取/)
  // 只覆盖尺寸字段即可测试分配前的限额检查，不实际创建 513 MiB 的测试数据。
  const large = Object.defineProperty(file('large.glb'), 'size', { value: 513 * 1024 * 1024 })
  await assert.rejects(loadModel([large]), /512 MB/)
})
