import test from 'node:test'
import assert from 'node:assert/strict'
import { ThumbnailIndex, thumbnailIdentity } from '../src/thumbnail-index.ts'
import type { StoredThumbnail } from '../src/thumbnail-store.ts'
import type { LibraryRow } from '../src/asset-rows.ts'
import { loadModel } from '../src/importer.ts'

// 校验缓存只应使用文件清单。即使所有模型和贴图都不能打开，也能判断该用哪一张图。
function row(relativePath: string, revision = '1', scope = 'root'): LibraryRow {
  return {
    name: relativePath.split('/').at(-1)!, relativePath, scope, revision, size: 18,
    read: async () => { throw new Error('校验缓存时不应读取原文件') }
  }
}

function cached(model: LibraryRow, resources: LibraryRow[], requests: string[]): StoredThumbnail {
  const id = thumbnailIdentity(model)
  const dependencies = new ThumbnailIndex(resources).dependencies(model, requests)
  assert.ok(id && dependencies)
  return { ...id, dependencies, png: new Blob(['test'], { type: 'image/png' }) }
}

test('同一文件刷新后复用缩略图，换根目录、版本或替换模型时失效', () => {
  const model = row('Models/tree.glb')
  const saved = cached(model, [], [])
  const index = new ThumbnailIndex([row('Models/other.glb')])
  assert.ok(index.matches({ ...model }, saved))
  assert.ok(!index.matches({ ...model, revision: '2' }, saved))
  assert.ok(!index.matches({ ...model, scope: 'other' }, saved))
  assert.ok(!index.matches(model, { ...saved, revision: 'old' }))
  assert.equal(thumbnailIdentity({ ...model, scope: '' }), undefined)
})

test('OBJ 实际请求过的材质库即使缺失也记入缓存，后续补齐会触发重绘', async () => {
  const model = row('Models/box.obj')
  const file = Object.assign(new File(['mtllib paint.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3'], model.name), {
    relativePath: model.relativePath
  })
  const { requests } = await loadModel([file])
  assert.deepEqual(requests, ['Models/paint.mtl'])
  const missing = cached(model, [], requests)
  const paint = row('Models/paint.mtl')
  assert.ok(new ThumbnailIndex([]).matches(model, missing))
  assert.ok(!new ThumbnailIndex([paint]).matches(model, missing))
  const saved = cached(model, [paint], requests)
  assert.ok(!new ThumbnailIndex([]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([{ ...paint, revision: '2' }]).matches(model, saved))
})

test('glTF 缓冲区和贴图按实际相对路径校验，未引用的同名文件变化不影响预览', () => {
  const model = row('models/box.gltf')
  const geom = row('data/mesh.bin'), tex = row('models/dark wood.png')
  const unrelated = row('other/dark wood.png')
  const saved = cached(model, [geom, tex, unrelated], ['models/../data/mesh.bin', 'models/dark%20wood.png'])
  assert.ok(new ThumbnailIndex([tex, geom, { ...unrelated, revision: '2' }]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([tex, { ...geom, revision: '2' }]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([geom, { ...tex, revision: '2' }]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([geom, unrelated]).matches(model, saved))
})

test('FBX 的贴图查找只使用模型所在目录，唯一候选变得不唯一后需更新', () => {
  const model = row('forest/tree.fbx')
  const leaf = row('forest/maps/leaf.png')
  const saved = cached(model, [leaf], ['forest/old/leaf.png'])
  assert.ok(new ThumbnailIndex([leaf, row('other/leaf.png')]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([leaf, row('forest/other/leaf.png')]).matches(model, saved))
  assert.ok(!new ThumbnailIndex([leaf, row('forest/old/leaf.png')]).matches(model, saved))
})
