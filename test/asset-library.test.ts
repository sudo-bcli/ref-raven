import test from 'node:test'
import assert from 'node:assert/strict'
import { indexModels, modelGroup } from '../src/asset-library.ts'
import type { ReferenceFile } from '../src/types.ts'

function file(relativePath: string, text = ''): ReferenceFile {
  const name = relativePath.slice(relativePath.lastIndexOf('/') + 1)
  return Object.assign(new File([text], name), { relativePath })
}

// File 的内部字节不一定参与深度比较，这里逐一检查原对象引用和返回顺序。
function expectFiles(actual: ReferenceFile[], ...expected: ReferenceFile[]) {
  assert.equal(actual.length, expected.length)
  expected.forEach((entry, index) => assert.equal(actual[index], entry))
}

test('资料库只索引模型和 ZIP，按完整目录路径自然排序，不读取文件或改变来源顺序', t => {
  const models = ['a/2.OBJ', 'a/10.glb', 'b/1.gltf', 'b/2.FBX', 'b/3.stl', 'b/4.Zip'].map(path => file(path))
  const all = [file('a/1.png'), ...models.toReversed(), file('a/3.mtl'), file('b/1.raven')]
  const reads = all.map(entry => t.mock.method(entry, 'text'))
  expectFiles(indexModels(all), ...models)
  assert.equal(all[1], models.at(-1))
  assert.ok(reads.every(read => read.mock.callCount() === 0))
})

test('glTF 按相对路径匹配缓冲区和共享纹理，去重并排除内嵌和远程资源', async () => {
  const model = file('库/模型/a.gltf', JSON.stringify({
    buffers: [{ uri: './mesh.BIN' }, { uri: 'data:application/octet-stream;base64,AA==' }],
    images: [
      { uri: '../共享/木%20纹.png?ver=1' }, { uri: '..\\共享\\木 纹.png' },
      { uri: 'https://example.org/remote.jpg' }, { bufferView: 0 }, { uri: 'other.glb' }
    ]
  }))
  const buffer = file('库/模型/mesh.bin')
  const texture = file('库/共享/木 纹.png')
  const files = [model, file('库/模型/other.glb'), file('库/模型/remote.jpg'), file('库/其他/木 纹.png'),
    texture, file('库/模型/scene.mtl'), file('库/模型/notes.txt'), buffer]
  expectFiles(await modelGroup(model, files), model, buffer, texture)
})

test('OBJ 从各份材质库解析贴图，兼容空格、选项、唯一同名回退和重复引用', async () => {
  const model = file('库/模型/箱.obj', 'mtllib ../材质/箱 体.mtl\r\nmtllib handle.mtl\r\nmtllib missing.mtl')
  const body = file('库/材质/箱 体.mtl', 'map_Kd -s 1 1 1 -o 0 0 0 ../贴图/木 纹.png\nmap_bump -bm 0.5 normal.tga')
  const handle = file('库/其他/handle.mtl', 'map_Kd ../贴图/木 纹.png\nmap_Ks chrome.jpg\nnorm missing/normal.tga')
  const wood = file('库/贴图/木 纹.png')
  const normal = file('库/材质/normal.tga')
  const files = [model, body, wood, normal, handle, file('库/其他/normal.tga'), file('a/chrome.jpg'),
    file('b/chrome.jpg'), file('库/其他/未使用.mtl'), file('库/模型/另一项.obj'), file('库/模型/封面.png')]
  expectFiles(await modelGroup(model, files), model, body, handle, wood, normal)
})

test('FBX 只包含所在目录及下级目录贴图，GLB、STL 和 ZIP 无需收集附件', async () => {
  const model = file('库/a/模型.fbx')
  const diffuse = file('库/a/正面.png'), normal = file('库/a/maps/normal.dds')
  const files = [model, file('库/a/材质.mtl'), diffuse, file('库/a/网格.bin'), file('库/a2/背面.png'),
    normal, file('库/共享/背面.png'), file('库/a/其他.obj')]
  expectFiles(await modelGroup(model, files), model, diffuse, normal)
  for (const name of ['库/a/模型.glb', '库/a/模型.stl', '库/a/模型.zip']) {
    const single = file(name)
    expectFiles(await modelGroup(single, files), single)
  }
})

test('解析失败交还原始模型，超过总大小上限的文本不提前读入内存', async t => {
  const broken = file('bad.gltf', '{')
  expectFiles(await modelGroup(broken, [broken, file('bad.bin')]), broken)

  // 模拟大文件的元数据，避免测试真实分配数百 MiB。
  const large = file('large.obj')
  const material = file('large.mtl')
  const obj = file('small.obj', 'mtllib large.mtl')
  for (const entry of [large, material]) Object.defineProperty(entry, 'size', { value: 512 * 1024 * 1024 + 1 })
  const readObj = t.mock.method(large, 'text'), readMtl = t.mock.method(material, 'text')
  expectFiles(await modelGroup(large, [large, material]), large)
  expectFiles(await modelGroup(obj, [obj, material]), obj, material)
  assert.equal(readObj.mock.callCount(), 0)
  assert.equal(readMtl.mock.callCount(), 0)
})
