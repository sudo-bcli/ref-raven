import test from 'node:test'
import assert from 'node:assert/strict'
import { BoardHistory } from '../src/board-history.ts'
import type { BoardItem, Preview } from '../src/types.ts'

function item(name: string, disposed: string[] = []): BoardItem {
  const preview: Preview = {
    name, width: 960, height: 960, is3D: true, src: 'blob:' + name,
    dispose: () => disposed.push(name),
  }
  return { files: [new File([name], name)], preview, x: 0, y: 0, width: 340, height: 340 }
}

test('整批添加只占一步，撤销移动能恢复原有层级和选中项', () => {
  const history = new BoardHistory()
  const a = item('a'), b = item('b')
  history.record([a, b], -1, '添加参考')
  history.select(0)
  a.x = 65
  history.record([b, a], 1, '移动参考')
  const undo = history.step(-1)
  assert.ok(undo)
  assert.equal(undo.selected, 0)
  assert.equal(undo.items[0].x, 0)
  assert.equal(undo.items[0].files, a.files)
  assert.equal(undo.items[0].preview, a.preview)
  assert.equal(history.step(-1)?.items.length, 0)
  assert.equal(history.dirty, false)
  assert.equal(history.step(-1), undefined)
  assert.equal(history.redoLabel, '添加参考')
  history.step(1)
  assert.deepEqual(history.step(1)?.items, [b, a])
  assert.equal(history.step(1), undefined)
})

test('删除最后一项后可保存，撤销后重新编辑不会误用原保存点', () => {
  const history = new BoardHistory()
  const a = item('a')
  history.reset([a])
  history.select(0)
  history.record([], -1, '删除参考')
  assert.ok(history.dirty)
  history.markSaved()
  assert.equal(history.step(-1)?.selected, 0)
  assert.ok(history.dirty)
  history.step(1)
  assert.equal(history.dirty, false)
  history.step(-1)
  a.y = 42
  history.record([a], 0, '移动参考')
  assert.equal(history.redoLabel, '')
  assert.ok(history.dirty)
})

test('连续滚轮缩放只记一步，切换选中项或保存后开始新的一步，无变化的整理不记录', () => {
  const history = new BoardHistory()
  const a = item('a'), b = item('b')
  history.reset([a, b])
  history.select(0)
  for (const time of [0, 100, 300]) {
    a.width += 1
    history.record([a, b], 0, '调整大小', time)
  }
  history.markSaved()
  a.width += 1
  history.record([a, b], 0, '调整大小', 320)
  history.select(1)
  b.width += 1
  history.record([a, b], 1, '调整大小', 330)
  b.width += 1
  history.record([a, b], 1, '调整大小', 1000)
  history.record([a, b], 1, '整理排版')
  assert.equal(history.undoLabel, '调整大小')
  assert.equal(history.step(-1)?.items[1].width, 341)
  assert.equal(history.step(-1)?.items[1].width, 340)
  assert.equal(history.step(-1)?.items[0].width, 343)
  assert.equal(history.dirty, false)
  assert.equal(history.step(-1)?.items[0].width, 340)
  assert.equal(history.undoLabel, '')
})

test('同一次滚动中缩回保存时的尺寸，不留下无效的撤销步骤', () => {
  const history = new BoardHistory()
  const disposed: string[] = []
  const a = item('a', disposed)
  history.reset([a])
  history.select(0)
  a.width += 3
  history.record([a], 0, '调整大小', 10)
  a.width -= 3
  history.record([a], 0, '调整大小', 50)
  assert.equal(history.dirty, false)
  assert.equal(history.undoLabel, '')
  assert.deepEqual(disposed, [])
})

test('撤销视角调整时保留预览，重做分支被截断时释放不再使用的预览', () => {
  const history = new BoardHistory()
  const disposed: string[] = []
  const original = item('original', disposed)
  const changed = { ...original, preview: item('changed', disposed).preview }
  history.reset([original])
  history.record([changed], 0, '调整视角')
  assert.equal(history.step(-1)?.items[0].preview, original.preview)
  assert.deepEqual(disposed, [])
  history.record([], -1, '删除参考')
  assert.deepEqual(disposed, ['changed'])
  history.reset([])
  assert.deepEqual(disposed, ['changed', 'original'])
  assert.equal(history.redoLabel, '')
  assert.equal(history.undoLabel, '')
  assert.equal(history.dirty, false)
})

test('淘汰最早的记录时只释放失去最后一个引用的预览', () => {
  const history = new BoardHistory(2)
  const disposed: string[] = []
  const a = item('a', disposed), b = item('b', disposed)
  history.reset([a, b])
  history.record([a], 0, '删除参考')
  for (let i = 1; i <= 3; i++) {
    a.x = i
    history.record([a], 0, '移动参考')
  }
  assert.deepEqual(disposed, ['b'])
  assert.equal(history.step(-1)?.items[0].x, 2)
  assert.equal(history.step(-1)?.items[0].x, 1)
  assert.equal(history.step(-1), undefined)
  assert.equal(history.dirty, true)
  history.reset([])
  assert.deepEqual(disposed, ['b', 'a'])
})
