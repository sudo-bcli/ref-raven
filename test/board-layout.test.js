import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, bounds, fit, resize, toWorld, validRect, zoomAt } from '../src/board-layout.js'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('board layout keeps mixed sizes intact and non-overlapping in both orientations', () => {
  const dimensions = [[60, 210], [260, 80], [120, 120], [60, 188], [150, 150], [320, 60]]
  const items = dimensions.map(([width, height]) => ({ width, height }))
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

test('fit puts off-center references inside the viewport with equal margins', () => {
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

test('zoom keeps the world point under the pointer even at scale limits', () => {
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

test('corner drag preserves aspect and pins the opposite corner, including past the anchor', () => {
  const item = { x: 33, y: -243, width: 250, height: 75 }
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

test('invalid board geometry cannot enter viewport calculations', () => {
  const item = { x: 0, y: 1, width: 340, height: 130 }
  for (const invalid of [{ x: '2' }, { y: Infinity }, { width: 0 }, { height: -2 }, { width: 1e10 }]) {
    assert.equal(validRect({ ...item, ...invalid }), false)
  }
})
