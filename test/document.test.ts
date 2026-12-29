import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeBoard, encodeBoard, saveBlob } from '../src/document.ts'
import { resize, validRect } from '../src/board-layout.ts'
import type { BoardEntry, ReferenceFile } from '../src/types.ts'
import { samples } from '../src/types.ts'

const place = (files: ReferenceFile[] = [], x = 0): BoardEntry => ({
  files, x, y: -102.25, width: 321, height: 243,
  pose: { q: [0, 0, 0, 1], x: 0.1, y: 0, zoom: 1.5, projection: 'ortho' }
})

// 构造旧版或损坏的工程时直接写入清单，避免现有编码器提前拦截这些测试样本。
function rawBoard(data: unknown): Blob {
  const json = new TextEncoder().encode(JSON.stringify(data))
  const length = new DataView(new ArrayBuffer(4))
  length.setUint32(0, json.byteLength, true)
  return new Blob(['RAVEN01\n', length, json])
}

test('工程保留排版、视角、素材原始字节、共享贴图和内置示例', async () => {
  const texture = Object.assign(new File([new Uint8Array([0, 22, 255])], '木.png', { type: 'image/png' }), {
    relativePath: '箱子/材质/木.png'
  })
  const items = [
    place([new File(['a'], 'a.obj'), texture]),
    place([new File(['b'], 'b.obj'), texture], 500),
    place([], 800)
  ]
  const board = await decodeBoard(encodeBoard({ items }))
  assert.deepEqual(board.items[2], items[2])
  assert.equal(board.items[0].files[1], board.items[1].files[1])
  assert.equal(board.items[0].files[1].relativePath, texture.relativePath)
  assert.equal(board.items[0].files[1].type, 'image/png')
  assert.deepEqual(await board.items[0].files[1].arrayBuffer(), await texture.arrayBuffer())
  assert.equal(board.items[1].x, 500)
  assert.deepEqual(board.items[1].pose, items[1].pose)
})

test('同一工程可区分三种内置模型及旧版空文件组，拒绝未知示例标识', async () => {
  const items = samples.map((sample, index) => ({
    ...place([], index * 400), pose: { ...place().pose, sample, zoom: index + 1 }
  }))
  const data = { items: [place(), ...items] }
  assert.deepEqual(await decodeBoard(encodeBoard(data)), data)
  const invalid = { ...place(), pose: { sample: 'unknown' } }
  await assert.rejects(decodeBoard(rawBoard({ items: [invalid], assets: [] })), /无效/)
  assert.throws(() => encodeBoard({ items: [{ ...place(), pose: { zoom: NaN } }] }), /无效/)
})

test('删除最后一项后可以保存并重开空参考板', async () => {
  const empty = { items: [] }
  assert.deepEqual(await decodeBoard(encodeBoard(empty)), empty)
})

test('拖动到尺寸上限的素材可以保存并重新打开', async () => {
  const rect = resize({ x: 0, y: 0, width: 340, height: 340 }, 'se', 100000, 100000)
  const item = { ...place(), ...rect }
  const board = await decodeBoard(encodeBoard({ items: [item] }))
  assert.ok(validRect(board.items[0]))
  assert.deepEqual(board.items[0], item)
})

test('旧工程仅校正尺寸上限的浮点舍入误差，实际超限仍拒绝打开', async () => {
  const overshoot = 32000.000000000004
  const entry = { ...place(), width: overshoot, height: overshoot }
  const board = await decodeBoard(rawBoard({ items: [entry], assets: [] }))
  assert.equal(board.items[0].width, 32000)
  assert.equal(board.items[0].height, 32000)
  assert.deepEqual(await decodeBoard(encodeBoard(board)), board)
  // 写入端始终使用严格上限。读取端也不应放过比旧版舍入误差再大一级的值。
  assert.throws(() => encodeBoard({ items: [entry] }), /布局无效/)
  for (const width of [32000.000000000007, 32001, '32000']) {
    await assert.rejects(decodeBoard(rawBoard({ items: [{ ...entry, width }], assets: [] })), /布局无效/)
  }
})

test('无效的坐标和尺寸在写入前报错，避免产生无法重开的工程', () => {
  for (const invalid of [{ x: NaN }, { y: 10000000 }, { width: 32001 }, { height: 0 }]) {
    assert.throws(() => encodeBoard({ items: [place(), { ...place(), ...invalid }] }), /布局无效/)
  }
})

test('拒绝未知格式、截断和包含多余数据的工程', async () => {
  const blob = encodeBoard({ items: [place([new File(['asset'], 'model.glb')])] })
  for (const invalid of [new Blob(['random']), blob.slice(0, -1), new Blob([blob, 'extra'])]) {
    await assert.rejects(decodeBoard(invalid), /损坏/)
  }
})

test('清单未通过校验时不会复制整份外部文件', async t => {
  const asset = { name: 'a.obj', type: '', path: 'a.obj', size: 0 }
  for (const invalid of [
    { items: [], assets: [asset] },
    { items: [{ ...place(), files: [1] }], assets: [asset] },
    { items: [place()], assets: [{ ...asset, size: -1 }] },
    { items: [{ ...place(), pose: { q: [0, 0, 0] } }], assets: [] },
    { items: [{ ...place(), x: '0' }], assets: [] }
  ]) {
    const file = new File([rawBoard(invalid)], '损坏.raven')
    const stream = t.mock.method(file, 'stream')
    await assert.rejects(decodeBoard(file), /损坏|无效/)
    assert.equal(stream.mock.callCount(), 0)
  }
})

test('外部 File 只读取一次完整字节流，内存 Blob 无需复制', async t => {
  const blob = encodeBoard({ items: [place([new File(['测试素材'], 'a.obj')])] })
  const file = new File([blob], '排版.raven')
  const external = t.mock.method(file, 'stream')
  const memory = t.mock.method(blob, 'stream')
  const board = await decodeBoard(file)
  const fromMemory = await decodeBoard(blob)
  assert.equal(await board.items[0].files[0].text(), '测试素材')
  assert.equal(await fromMemory.items[0].files[0].text(), '测试素材')
  // 再次编码并读回素材时，已不需要重新读取原工程的字节流。
  const reopened = await decodeBoard(encodeBoard(board))
  assert.equal(await reopened.items[0].files[0].text(), '测试素材')
  assert.equal(external.mock.callCount(), 1)
  assert.equal(memory.mock.callCount(), 0)
})

test('大文件按上限分块，发生写入错误时取消临时文件', async () => {
  const calls: [string, number | undefined][] = []
  const file = new Blob([new Uint8Array(4194305)])
  assert.equal(await saveBlob(file, async (action, bytes) => {
    calls.push([action, bytes?.length])
    return true
  }), true)
  assert.deepEqual(calls, [['begin', undefined], ['append', 4194304], ['append', 1], ['finish', undefined]])
  const actions: string[] = []
  await assert.rejects(saveBlob(file, async action => {
    actions.push(action)
    if (action === 'append') throw new Error('磁盘空间不足')
    return true
  }), /无法保存/)
  assert.deepEqual(actions, ['begin', 'append', 'cancel'])
})
