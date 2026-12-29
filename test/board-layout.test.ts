import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, bounds, fit, resize, toWorld, validRect, zoomAt } from '../src/board-layout.ts'

// 投影与缩放含浮点运算，几何不变量允许微小舍入误差。文件上限另由 validRect 精确检查。
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} 与 ${b} 不一致`)

test('横屏和竖屏整理时保留素材尺寸，各素材互不重叠', () => {
  const dimensions = [[60, 210], [260, 80], [120, 120], [60, 188], [150, 150], [320, 60]]
  const items = dimensions.map(([width, height]) => ({ x: 0, y: 0, width, height }))
  for (const aspect of [0.55, 1, 2.3]) {
    arrange(items, aspect)
    assert.deepEqual(items.map(({ width, height }) => [width, height]), dimensions)
    for (const [i, a] of items.entries()) {
      assert.ok(validRect(a))
      for (const b of items.slice(i + 1)) {
        assert.ok(a.x + a.width < b.x || b.x + b.width < a.x ||
          a.y + a.height < b.y || b.y + b.height < a.y)
      }
    }
  }
})

test('空板可以整理或适应视口，且没有无穷大的画布坐标', () => {
  arrange([], 1.5)
  assert.deepEqual(bounds([]), { x: 0, y: 0, width: 0, height: 0 })
  assert.deepEqual(fit([], { width: 300, height: 200 }), { x: 150, y: 100, scale: 1 })
})

test('适应全部会将偏离中心的素材放入视口，两侧留白相等', () => {
  const items = [
    { x: -1223, y: 3409, width: 320, height: 75 },
    { x: 1290, y: 2200, width: 120, height: 150 },
  ]
  const box = bounds(items)
  assert.deepEqual(box, { x: -1223, y: 2200, width: 2633, height: 1284 })
  const view = fit(items, { width: 720, height: 320 })
  const left = view.x + view.scale * box.x
  const top = view.y + view.scale * box.y
  assert.ok(left >= -1e-8 && top >= -1e-8)
  close(2 * left + box.width * view.scale, 720)
  close(2 * top + box.height * view.scale, 320)
})

test('画布放大和缩小到极限后，指针对应的画布坐标保持不变', () => {
  const point = { x: 227.5, y: 14 }
  let view = { x: -50, y: 123, scale: 1.35 }
  const anchor = toWorld(view, point)
  for (const scale of [3, 0, 1, 1e7]) {
    view = zoomAt(view, point, scale)
    const after = toWorld(view, point)
    close(anchor.x, after.x)
    close(anchor.y, after.y)
    assert.ok(view.scale > 0 && view.scale <= 20)
  }
})

test('拖动四角保持宽高比，对角位置固定，越过对角也不翻转', () => {
  const item = { x: 33, y: -243, width: 340, height: 75 }
  for (const corner of ['nw', 'ne', 'se', 'sw']) {
    const west = corner.includes('w'), north = corner.includes('n')
    for (const drag of [-100000, -50, 75, 100000]) {
      const next = resize(item, corner, west ? -drag : drag, north ? -drag : drag)
      assert.ok(validRect(next))
      close(next.width / next.height, item.width / item.height)
      close(next.x + (west ? next.width : 0), item.x + (west ? item.width : 0))
      close(next.y + (north ? next.height : 0), item.y + (north ? item.height : 0))
    }
  }
})

test('默认大小的素材连续滚轮放大到上限后仍具有有效尺寸', () => {
  // 模拟 Ctrl + 滚轮，deltaY 为 -120 时第 26 步曾使尺寸略超出 32000。
  let item = { x: 0, y: 0, width: 340, height: 340 }
  const factor = Math.exp(120 * 0.0015)
  for (let i = 0; i < 26; i++) {
    item = resize(item, 'se', (factor - 1) * item.width, (factor - 1) * item.height)
    assert.ok(validRect(item))
  }
  close(item.width, 32000)
  close(item.height, 32000)
})

test('外部工程中的无效几何数据不能进入视图计算', () => {
  const item = { x: 0, y: 1, width: 340, height: 130 }
  for (const value of [null, undefined, [], {}, '0']) assert.equal(validRect(value), false)
  for (const invalid of [{ x: '2' }, { y: Infinity }, { width: 0 }, { height: -2 }, { width: 1e10 }]) {
    assert.equal(validRect({ ...item, ...invalid }), false)
  }
})
