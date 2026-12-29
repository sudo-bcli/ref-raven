import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { AssetFolder } from '../electron/asset-folder.ts'
import { folderRows, loadRow } from '../src/asset-rows.ts'
import { indexModels } from '../src/asset-library.ts'

// 各测试使用互不重叠的临时目录，和桌面集成测试一样只在 .smoke 中写入。
async function fixture() {
  const base = path.resolve('.smoke')
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(path.join(base, 'folder-test-'))
  const settings = path.join(root, 'asset-folder.json')
  const folder = path.join(root, '场景 素材')
  await mkdir(folder)
  return { root, folder, settings }
}

test('目录偏好只保存选定路径，支持空目录、重启重扫、取消与忘记', async () => {
  const { folder, settings } = await fixture()
  const first = new AssetFolder(settings)
  assert.equal(await first.browse(), null)
  const empty = await first.browse(async () => folder)
  assert.equal(empty?.name, '场景 素材')
  assert.deepEqual(empty.files, [])
  await writeFile(path.join(folder, 'box.obj'), 'box')
  const second = new AssetFolder(settings)
  const restored = await second.browse()
  assert.equal(restored?.files.length, 1)
  assert.equal(await second.browse(async () => undefined), null)
  assert.equal((await second.browse(async () => path.join(folder, 'missing')))?.issue, 'unavailable')
  assert.deepEqual(JSON.parse(await readFile(settings, 'utf8')), { folder })
  assert.equal(new TextDecoder().decode((await second.read(restored.generation, 0, 0))!), 'box')
  assert.ok(second.forget())
  assert.equal(await second.read(restored.generation, 0, 0), null)
  assert.equal(await new AssetFolder(settings).browse(), null)
  assert.equal(await readFile(path.join(folder, 'box.obj'), 'utf8'), 'box')
})

test('无效设置不会触发目录访问，离线的目录路径保留到重新可用', async () => {
  const { folder, settings } = await fixture()
  for (const input of ['{', 'null', '{"folder":42}', '{"folder":"relative"}']) {
    await writeFile(settings, input)
    assert.equal(await new AssetFolder(settings).browse(), null)
  }
  const offline = path.join(folder, 'missing')
  await writeFile(settings, JSON.stringify({ folder: offline }))
  const library = new AssetFolder(settings)
  assert.equal((await library.browse())?.issue, 'unavailable')
  assert.equal(library.lastFolder, offline)
  await mkdir(offline)
  assert.deepEqual((await library.browse())?.files, [])
})

test('仅请求选中模型的原始字节及其依赖，搜索排序和目录下标互不干扰', async () => {
  const { folder, settings } = await fixture()
  const obj = 'mtllib ../shared.mtl\nv 1 2 3'
  await mkdir(path.join(folder, '鸟'))
  await writeFile(path.join(folder, '鸟', 'raven.obj'), obj)
  await writeFile(path.join(folder, 'shared.mtl'), 'map_Kd black.png')
  await writeFile(path.join(folder, 'black.png'), 'sample')
  await writeFile(path.join(folder, 'unused.jpg'), 'ignore')
  await writeFile(path.join(folder, 'a.stl'), 'other')
  await writeFile(path.join(folder, 'notes.txt'), 'ignored')
  const library = new AssetFolder(settings)
  const listing = await library.browse(async () => folder)
  assert.ok(listing)
  const reads: string[] = []
  const rows = folderRows(listing, (generation, index, offset) => {
    reads.push(listing.files[index].name)
    return library.read(generation, index, offset)
  })
  assert.equal(rows.length, 5)
  const models = indexModels(rows)
  assert.deepEqual(reads, [])
  const group = await loadRow(models.find(row => row.name === 'raven.obj')!, rows)
  assert.deepEqual(reads, ['raven.obj', 'shared.mtl', 'black.png'])
  assert.deepEqual(group.map(f => f.name), reads)
  assert.equal(group[0].relativePath, '场景 素材/鸟/raven.obj')
  assert.equal(await group[0].text(), obj)
})

test('切换目录后旧下标失效，已修改文件需刷新后再读', async () => {
  const { folder, root, settings } = await fixture()
  const model = path.join(folder, 'a.obj')
  await writeFile(model, 'a')
  const library = new AssetFolder(settings)
  const initial = await library.browse(async () => folder)
  assert.ok(initial)
  for (const bad of [-1, 1.5, 'a.obj', '../outside', NaN, undefined]) {
    assert.equal(await library.read(initial.generation, bad, 0), null)
    assert.equal(await library.read(initial.generation, 0, bad), null)
  }
  await writeFile(model, 'longer')
  assert.equal(await library.read(initial.generation, 0, 0), null)
  const updated = await library.browse()
  assert.ok(updated)
  assert.equal((await library.read(updated.generation, 0, 0))?.length, 6)
  const delayed = library.browse(async () => root)
  const latest = library.browse(async () => folder)
  assert.equal(await delayed, null)
  assert.equal((await latest)?.name, path.basename(folder))
  assert.equal(await library.read(updated.generation, 0, 0), null)
  assert.equal(new AssetFolder(settings).lastFolder, folder)
})

test('分块读取保留每个字节，中途失效的文件不能送往悬浮窗', async () => {
  const list = { name: 'root', scope: 'test', generation: 1, files: [{ name: 'a.glb', relativePath: 'root/a.glb', size: 5, revision: '1' }] }
  const bytes = new Uint8Array([6, 4, 5, 7, 9])
  const rows = folderRows(list, async (_, __, offset) => bytes.slice(offset, offset + 2))
  const [file] = await loadRow(rows[0], rows)
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes)
  const changed = folderRows(list, async (_, __, offset) => offset === 0 ? bytes.slice(0, 2) : null)
  await assert.rejects(loadRow(changed[0], changed), /刷新/)
})
