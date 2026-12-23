import test from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { filesFromDrop, groupFiles, isImageFile, loadModel } from '../src/importer.js'

// Three's FileLoader emits these when reading blob URLs, even in Node.
globalThis.ProgressEvent ??= Event

const file = (path, data = '') => Object.assign(new File([data], path.split('/').at(-1)), { relativePath: path })
const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])

function gltf(uri) {
  return {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: triangle.byteLength }],
    buffers: [{ uri, byteLength: triangle.byteLength }]
  }
}

test('groups independent references and shares glTF/OBJ sidecars without duplicating images', () => {
  const files = ['photo.JPG', 'one.glb', 'package.zip', 'dir/a.gltf', 'dir/parts/b.obj',
    'dir/scene.bin', 'dir/mat.mtl', 'dir/textures/wood.webp', 'two.STL', 'ignored.txt'].map(path => file(path))
  const groups = groupFiles(files)
  assert.deepEqual(groups.map(group => group[0].name), ['photo.JPG', 'one.glb', 'package.zip', 'a.gltf', 'b.obj', 'two.STL'])
  for (const group of groups.slice(3, 5)) assert.deepEqual(group.slice(1), files.slice(5, 8))
  assert.equal(isImageFile(groups[0][0]), true)
  assert.equal(groupFiles([file('a.fbx'), file('diffuse.png')]).length, 1)
  assert.equal(groupFiles([file('a.obj'), file('notes.txt')])[0].length, 1)
})

test('reads every batch from a dropped folder and retains relative paths', async () => {
  const leaf = name => ({ isFile: true, file: resolve => resolve(new File([], name)) })
  const batches = [[leaf('scene.gltf')], [leaf('scene.bin')], []]
  const folder = { name: 'room', isDirectory: true, createReader: () => ({ readEntries: done => done(batches.shift()) }) }
  const files = await filesFromDrop({ items: [{ webkitGetAsEntry: () => folder }] })
  assert.deepEqual(files.map(item => item.relativePath), ['room/scene.gltf', 'room/scene.bin'])
})

test('reads a standalone binary GLB', async () => {
  const json = JSON.stringify(gltf())
  const padded = json.padEnd(Math.ceil(json.length / 4) * 4, ' ')
  const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + triangle.byteLength, padded.length, 0x4e4f534a])
  const binHeader = new Uint32Array([triangle.byteLength, 0x004e4942])
  const { object } = await loadModel([new File([header, padded, binHeader, triangle], 'triangle.glb')])
  assert.deepEqual(object.children[0].geometry.attributes.position.array, triangle)
})

test('resolves relative and escaped glTF resources inside nested Sketchfab-style archives', async t => {
  const model = gltf('../data/mesh%20A.bin')
  model.images = [{ uri: '../textures/wood.png' }]
  model.textures = [{ source: 0 }]
  model.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }]
  model.meshes[0].primitives[0].material = 0
  // Simulate the browser's image decoder, while exercising the real blob reads.
  globalThis.self = globalThis
  globalThis.createImageBitmap = async blob => ({ payload: await blob.text() })
  t.after(() => { delete globalThis.self; delete globalThis.createImageBitmap })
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
  assert.deepEqual(object.children[0].geometry.attributes.position.array, triangle)
  assert.equal(object.children[0].material.map.image.payload, 'wood')
  assert.equal(revoke.mock.callCount(), 2)
})

test('missing or external model buffers never trigger a filesystem or network fetch', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected external request') })
  for (const path of ['missing.bin', 'file:///tmp/missing.bin', 'https://example.org/missing.bin']) {
    await assert.rejects(loadModel([file('scene.gltf', JSON.stringify(gltf(path)))]), /缺少资源 missing.bin/)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('OBJ resolves MTL materials and falls back when the MTL is absent', async () => {
  const obj = file('box.obj', 'mtllib paint.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl Red\nf 1 2 3')
  const { object } = await loadModel([file('paint.mtl', 'newmtl Red\nKd 1 0 0'), obj])
  assert.equal(object.children[0].material.color.getHex(), 0xff0000)
  assert.match((await loadModel([obj])).warnings[0], /MTL/)
})

test('reads a binary STL and rejects truncated geometry', async () => {
  const data = new ArrayBuffer(84 + 50)
  new DataView(data).setUint32(80, 1, true)
  new Float32Array(data, 96, 9).set(triangle)
  const { object } = await loadModel([file('part.stl', data)])
  assert.deepEqual(object.geometry.attributes.position.array, triangle)
  await assert.rejects(loadModel([file('short.stl', data.slice(0, 120))]), /不完整/)
})

test('invalid, empty, or oversize model selections are rejected with useful errors', async () => {
  await assert.rejects(loadModel([file('broken.zip')]), /解压/)
  await assert.rejects(loadModel([file('empty.zip', zipSync({ 'readme.txt': strToU8('text') }))]), /未找到/)
  await assert.rejects(loadModel([file('empty.obj')]), /几何体/)
  await assert.rejects(loadModel([file('broken.fbx')]), /无法读取/)
  await assert.rejects(loadModel([{ name: 'large.glb', size: 513 * 1024 * 1024 }]), /512 MB/)
})
