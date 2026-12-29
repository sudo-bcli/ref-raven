import assert from 'node:assert/strict'
import test from 'node:test'
import { thumbnailBounds } from '../src/asset-thumbnails.ts'
import { droppedRows, folderRows, loadRow } from '../src/asset-rows.ts'

test('去除透明边缘时保留完整轮廓及四周边距，空画布返回空结果', () => {
  const width = 120, height = 80
  const data = new Uint8ClampedArray(4 * width * height)
  const frame = { width, height, data }
  data[3] = 1
  assert.equal(thumbnailBounds(frame), null)
  const pixel = (x: number, y: number) => { data[(y * width + x) * 4 + 3] = 255 }
  pixel(10, 58)
  pixel(49, 34)
  assert.deepEqual(thumbnailBounds(frame), { x: 8, y: 32, width: 44, height: 29 })
  pixel(119, 79)
  assert.deepEqual(thumbnailBounds(frame), { x: 5, y: 29, width: 120, height: 56 })
})

test('可见模型移出列表后停止读取后续块，重新显示时能完整读取', async () => {
  const controller = new AbortController()
  const offsets: number[] = []
  const rows = folderRows({
    name: '库', scope: 'test', generation: 1, files: [{ name: 'model.obj', relativePath: '库/model.obj', size: 6, revision: '1' }]
  }, async (_, __, offset) => {
    offsets.push(offset)
    controller.abort()
    return new Uint8Array([1, 2, 3])
  })
  await assert.rejects(loadRow(rows[0], rows, controller.signal), { name: 'AbortError' })
  assert.deepEqual(offsets, [0])
  const [model] = await loadRow(rows[0], rows)
  assert.equal(model.size, 6)
  assert.deepEqual(offsets, [0, 0, 3])
})

test('预览只加载当前文件及其材质，临时拖入的其他文件仍可独立打开', async () => {
  const rows = droppedRows([
    new File(['mtllib a.mtl'], 'a.obj'),
    new File(['newmtl Red'], 'a.mtl'),
    new File(['untouched'], 'b.glb'),
  ])
  const reads: string[] = []
  for (const row of rows) {
    const read = row.read
    row.read = signal => {
      reads.push(row.name)
      return read(signal)
    }
  }
  await loadRow(rows[0], rows)
  assert.deepEqual(reads, ['a.obj', 'a.mtl'])
  const [other] = await loadRow(rows[2], rows)
  assert.equal(await other.text(), 'untouched')
  assert.deepEqual(reads, ['a.obj', 'a.mtl', 'b.glb'])
})
