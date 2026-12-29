import { Vector3, type Quaternion } from 'three'

export type Axis = 'x' | 'y' | 'z'
export interface RingView {
  cx: number
  cy: number
  radius: number
  /** 将局部轴变到观察空间。+Z 朝向观察者，+Y 朝上，位置与半径均为 CSS 像素。 */
  orientation: Quaternion
}

interface Point { x: number, y: number }
const axes: Axis[] = ['x', 'y', 'z']
const unit = {x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1)}
const colors = {x: '#ff5066', y: '#83df49', z: '#479cff'}
const highlights = {x: '#ff8998', y: '#aeff73', z: '#81c5ff'}

/**
 * 三个圆环都沿屏幕法线做正交投影。设旋转轴为 n，圆环内的单位向量
 * U = normalize(n × Z)，V = n × U。沿 U → V 旋转就是绕 n 的右手正方向。
 * U 在屏幕上保持原长度，V 投影后的长度为 |n.z|，其符号决定正转在屏幕上的方向。
 * 转成画布向下的 Y 后，U = (ux, uy)，V 的投影 = n.z * (uy, -ux)。
 */
function project(view: RingView, axis: Axis) {
  const {x, y, z} = unit[axis].clone().applyQuaternion(view.orientation)
  const length = Math.hypot(x, y)
  // 正对相机时整圈都是等价的，任选屏幕右方作为起点，避免叉积归一化除零。
  const ux = length > 1e-8 ? y / length : 1
  const uy = length > 1e-8 ? x / length : 0
  return {axis, ux, uy, z, minor: view.radius * Math.abs(z)}
}
type Ring = ReturnType<typeof project>

function local(view: RingView, ring: Ring, x: number, y: number) {
  const dx = x - view.cx, dy = y - view.cy
  return {u: dx * ring.ux + dy * ring.uy, v: dx * ring.uy - dy * ring.ux}
}

function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

/** 调用方负责 DPR、画布尺寸和清屏。这里只描边，不覆盖环内模型。 */
export function paintRings(ctx: CanvasRenderingContext2D, view: RingView, active?: Axis, hover?: Axis): void {
  const {cx, cy, radius} = view
  if (!(radius > 0)) return
  const rings = axes.map(axis => project(view, axis))
  // 先统一绘制背弧，再绘制前弧。交点处优先让当前操作的环及更正对屏幕的环可见。
  const order = (ring: Ring) => ring.axis === active ? 3 : ring.axis === hover ? 2 : Math.abs(ring.z)
  rings.sort((a, b) => order(a) - order(b))
  ctx.save()
  ctx.lineCap = 'round'
  ctx.setLineDash([])
  const opacity = ctx.globalAlpha
  for (const front of [false, true]) {
    for (const {axis, ux, uy, z, minor} of rings) {
      const edge = minor < 0.5
      if (edge && !front) continue
      ctx.beginPath()
      if (edge) {
        // 完全侧视时两段重合。显式画一条直径，避免浏览器忽略短半轴为零的椭圆。
        ctx.moveTo(cx - radius * ux, cy - radius * uy)
        ctx.lineTo(cx + radius * ux, cy + radius * uy)
      } else {
        // V 的深度为负，sin(θ) < 0 的半圈在前。Canvas 椭圆参数沿顺时针增加，
        // 所以当法线背对相机时，需要交换两段半弧。
        const start = front === (z > 0) ? 0 : Math.PI
        ctx.ellipse(cx, cy, radius, minor, Math.atan2(uy, ux), start, start + Math.PI)
      }
      // 正视时前后弧没有明显深度差，渐变到相同笔触，防止转过极点时亮暗两半突换。
      // 侧视的直径会经过模型中心，稍微收细、降低不透明度，悬停后恢复强调。
      const strength = front ? 1 : smooth((Math.abs(z) - 0.9) / 0.1)
      const emphasis = axis === active ? 1 : axis === hover ? 0.65 : 0
      const center = front && !emphasis ? 1 - smooth(minor / (radius * 0.2)) : 0
      const width = 1.3 + strength - center * 0.5 + emphasis * 1.6
      const alpha = Math.min(1, 0.42 + strength * 0.53 + emphasis * 0.3 - center * 0.18)
      ctx.globalAlpha = opacity * alpha * (active && axis !== active ? 0.55 : 1)
      ctx.strokeStyle = '#101622cc'
      ctx.lineWidth = width + 2.2
      ctx.stroke()
      ctx.strokeStyle = emphasis ? highlights[axis] : colors[axis]
      ctx.lineWidth = width
      ctx.stroke()
    }
  }
  ctx.restore()
}

// 椭圆关于两条轴都对称。命中测试只要把点折到第一象限，再检查这 64 段弦。
// 半径 1000px 时弦与弧的最大偏差仍不足 0.08px，且侧视时无须除以短半轴。
const quadrant = Array.from({length: 65}, (_, i) => {
  const angle = i * Math.PI / 128
  return {x: Math.cos(angle), y: Math.sin(angle)}
})

function distance(radius: number, minor: number, u: number, v: number) {
  const x = Math.abs(u), y = Math.abs(v)
  if (minor < 0.5) return Math.hypot(Math.max(0, x - radius), y)
  let best = Infinity, x0 = radius, y0 = 0
  for (let i = 1; i < quadrant.length; i++) {
    const x1 = radius * quadrant[i].x, y1 = minor * quadrant[i].y
    const dx = x1 - x0, dy = y1 - y0
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
    best = Math.min(best, (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2)
    x0 = x1
    y0 = y1
  }
  return Math.sqrt(best)
}

export function hitRing(view: RingView, x: number, y: number): Axis | undefined {
  const {cx, cy, radius} = view
  const slop = Math.max(6, Math.min(10, radius * 0.045))
  if (!(radius > 0) || Math.hypot(x - cx, y - cy) > radius + slop) return
  let hit: Axis | undefined, best = Infinity
  for (const axis of axes) {
    const ring = project(view, axis)
    const {u, v} = local(view, ring, x, y)
    if (Math.abs(v) > ring.minor + slop) continue
    const d = distance(radius, ring.minor, u, v)
    // 交点附近若距离相差不足一个像素，优先选择更醒目的前弧，其次是更正对屏幕的环。
    const score = d + (v * ring.z > 0 ? 0.7 : 0) - Math.abs(ring.z) * 0.15
    if (d <= slop && score < best) { best = score; hit = axis }
  }
  return hit
}

/** from 和 to 是相邻两次指针位置。返回右手系弧度，不改变调用方的四元数。 */
export function ringDelta(view: RingView, axis: Axis, from: Point, to: Point): number {
  const {radius} = view
  if (!(radius > 0) || (from.x === to.x && from.y === to.y)) return 0
  const ring = project(view, axis)
  const a = local(view, ring, from.x, from.y), b = local(view, ring, to.x, to.y)
  // 侧视时前后弧几乎重合，无法依靠鼠标区分深度。按最近处的切线 U 拖动，
  // 每移动一个半径旋转 1 弧度。单位朝向下，向下拖为 +X，向右拖为 +Y。
  const slide = (b.u - a.u) / radius
  const edge = Math.max(5, radius * 0.05)
  if (ring.minor <= edge) return slide

  // 逆投影还原圆上的方向，再用叉积和点积求最短有符号夹角。这样即使跨过
  // ±π 接缝或轴背向相机，也无须对角度作分支修正。
  const ay = a.v / ring.z, by = b.v / ring.z
  const atCenter = (a.u === 0 && ay === 0) || (b.u === 0 && by === 0)
  const angle = atCenter ? 0 : Math.atan2(a.u * by - ay * b.u, a.u * b.u + ay * by)
  // 从侧视过渡到斜视时，后弧切线方向相反。限制扁椭圆端点和圆心处的角速度，
  // 避免一次微小的像素抖动产生半圈旋转。
  const tangent = (a.v + b.v) * ring.z > 0 ? -slide : slide
  const mix = smooth((ring.minor - edge) / (radius * 0.2))
  const limit = 3.5 * Math.hypot(to.x - from.x, to.y - from.y) / radius
  return tangent * (1 - mix) + Math.max(-limit, Math.min(limit, angle)) * mix
}
