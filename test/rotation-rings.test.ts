import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { hitRing, paintRings, ringDelta, type Axis, type RingView } from '../src/rotation-rings.ts'

const base: RingView = {cx: 271, cy: 183, radius: 120, orientation: new Quaternion()}
const xyz = {x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1)}
const origin = {x: xyz.y, y: xyz.z, z: xyz.x}
const tilted = {
  ...base,
  orientation: new Quaternion().setFromUnitVectors(new Vector3(1, 1, 1).normalize(), xyz.z)
}

// 直接用 Three.js 旋转三维圆周上的点，再舍弃深度投到屏幕，作为几何期望值。
// 这样不用复刻待测代码的椭圆短轴、前后弧或符号选择逻辑。
function point(view: RingView, axis: Axis, radians: number) {
  const p = origin[axis].clone().applyAxisAngle(xyz[axis], radians).applyQuaternion(view.orientation)
  return {x: view.cx + p.x * view.radius, y: view.cy - p.y * view.radius}
}

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≈ ' + expected)
}

test('正视时两个侧环仍可分别命中，外圈与空白区域不会混淆', () => {
  const {cx, cy, radius} = base
  assert.equal(hitRing(base, cx + 3, cy + 60), 'x')
  assert.equal(hitRing(base, cx - 60, cy + 2), 'y')
  assert.equal(hitRing(base, cx + radius, cy), 'z')
  assert.equal(hitRing(base, cx + 84, cy - 84), 'z')
  assert.equal(hitRing(base, cx + 40, cy + 40), undefined)
  assert.equal(hitRing(base, cx + radius + 15, cy), undefined)
  assert.equal(hitRing({...base, radius: 0}, cx, cy), undefined)
})

test('斜视时三个环的前后弧均可命中，拖动增量符合 Three.js 的右手旋转', () => {
  const before = tilted.orientation.clone()
  for (const axis of ['x', 'y', 'z'] as const) {
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI * (i + 0.5) / 2
      const a = point(tilted, axis, angle), b = point(tilted, axis, angle + 0.13)
      assert.equal(hitRing(tilted, a.x, a.y), axis)
      close(ringDelta(tilted, axis, a, b), 0.13)
      close(ringDelta(tilted, axis, b, a), -0.13)
    }
  }
  assert.ok(tilted.orientation.equals(before))
})

test('侧视时沿最近处切线匀速拖动，垂直偏差不会带动模型或翻转方向', () => {
  const {cx: x, cy: y, radius} = base
  for (const angle of [0, -0.01, 0.01]) {
    const view = {...base, orientation: new Quaternion().setFromAxisAngle(xyz.y, angle)}
    close(ringDelta(view, 'x', {x, y}, {x: x + 2, y: y + 30}), 30 / radius)
    close(ringDelta(view, 'x', {x, y}, {x: x + 50, y}), 0)
    close(ringDelta(view, 'y', {x, y}, {x: x - 45, y: y + 2}), -45 / radius)
  }
  const rolled = {...base, orientation: new Quaternion().setFromAxisAngle(xyz.z, Math.PI / 2)}
  assert.equal(hitRing(rolled, x + 60, y), 'x')
  close(ringDelta(rolled, 'x', {x, y}, {x: x + 60, y}), 0.5)
})

test('正面与背面的旋转符号相反，角度接缝与中心附近的小幅移动不产生跳转', () => {
  const a = point(base, 'z', Math.PI - 0.04), b = point(base, 'z', Math.PI + 0.02)
  const rear = {...base, orientation: new Quaternion().setFromAxisAngle(xyz.y, Math.PI)}
  close(ringDelta(base, 'z', a, b), 0.06)
  close(ringDelta(rear, 'z', a, b), -0.06)
  const {cx: x, cy: y} = base
  close(ringDelta(base, 'z', {x, y}, {x: x - 20, y: y + 30}), 0)
  assert.ok(Math.abs(ringDelta(base, 'z', {x: x - 1, y}, {x: x + 1, y})) < 0.06)
  close(ringDelta({...base, radius: 0}, 'z', a, b), 0)
})

test('由正视转到背视的过程中，前后弧可区分时均保持旋转方向，交点也可命中', () => {
  const degree = Math.PI / 180
  const around = new Vector3(0.6, 0.8, 0)
  for (const tilt of [0, 30, 60, 78, 86, 94, 102, 120, 150, 180]) {
    const view = {...base, orientation: new Quaternion().setFromAxisAngle(around, tilt * degree)}
    for (let i = 0; i < 360; i += 5) {
      const a = point(view, 'z', i * degree)
      const b = point(view, 'z', (i + 1) * degree)
      // 交点可能由前方的另一个环获得指针，不能出现实际绘制了弧线却没有命中的空隙。
      assert.ok(hitRing(view, a.x, a.y))
      const delta = ringDelta(view, 'z', a, b)
      assert.ok(delta > 0)
      if (Math.abs(Math.cos(tilt * degree)) > 0.3) close(delta, degree)
    }
  }
})

test('绘制保留侧视直径，斜视时每条弧有外描边，前弧与活跃环更醒目', () => {
  const strokes: number[] = []
  let lines = 0, arcs = 0, depth = 0
  // 没有 clearRect、fill、scale 等方法，防止组件意外清除调用方的画布或重复应用 DPR。
  const context = {
    globalAlpha: 1, lineWidth: 1,
    save() { depth++ }, restore() { depth-- },
    setLineDash() {}, beginPath() {}, moveTo() {},
    lineTo() { lines++ },
    ellipse() { arcs++ },
    stroke() { strokes.push(this.lineWidth) }
  }
  const ctx = context as unknown as CanvasRenderingContext2D
  paintRings(ctx, base)
  assert.equal(lines, 2)
  assert.equal(arcs, 2)
  strokes.length = 0
  paintRings(ctx, tilted, 'x', 'y')
  assert.equal(depth, 0)
  assert.equal(strokes.length, 12)
  for (let i = 0; i < strokes.length; i += 2) assert.ok(strokes[i] > strokes[i + 1])
  for (let i = 1; i < 6; i += 2) assert.ok(strokes[i + 6] > strokes[i])
  assert.ok(strokes[11] > strokes[9] && strokes[9] > strokes[7])
})
