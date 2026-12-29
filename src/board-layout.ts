import type { BoardView, Point, Rect, Size } from './types.ts'

// 排版统一使用画布坐标。只有输入事件和渲染时才按视图倍数换算为屏幕像素，
// 因此用户缩放画布不会改变工程内的素材尺寸或间距。
const GAP = 20
export const MAX_SIDE = 32_000

/** 读写工程共用同一组边界。JSON 来自外部文件，不能依赖 TypeScript 的静态类型。 */
export function validRect(rect: unknown): rect is Rect {
  if (!rect || typeof rect !== 'object' || !('x' in rect) || !('y' in rect) ||
      !('width' in rect) || !('height' in rect)) return false
  const { x, y, width, height } = rect
  return typeof x === 'number' && typeof y === 'number' &&
    typeof width === 'number' && typeof height === 'number' &&
    width > 0 && height > 0 && Math.max(width, height) <= MAX_SIDE &&
    Math.max(Math.abs(x), Math.abs(y)) < 10_000_000
}

/** 求覆盖所有素材的最小轴对齐矩形，允许素材位于原点左侧或上方。 */
export function bounds(items: readonly Rect[]): Rect {
  if (!items.length) return { x: 0, y: 0, width: 0, height: 0 }
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const { x, y, width, height } of items) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

interface Row {
  row: Rect[]
  w: number
  h: number
}

/**
 * 遍历每种列数，只改变 x、y，保留用户调整过的尺寸与素材顺序。
 * 以视口高度为单位，能容下整组素材所需的高度为 max(总宽 / 宽高比, 总高)。
 * 选择所需高度最小的排列，执行「适应全部」后就能得到最大的显示比例。
 */
export function arrange(items: readonly Rect[], aspect: number): void {
  let score = Infinity
  let rows: Row[] = []
  for (let columns = 1; columns <= items.length; columns++) {
    const candidate: Row[] = []
    // 每行、每个素材都会加一个间距。起点扣掉一次，避免末尾多出空隙。
    let width = 0, height = -GAP
    for (let i = 0; i < items.length; i += columns) {
      const row = items.slice(i, i + columns)
      const w = row.reduce((sum, item) => sum + item.width + GAP, -GAP)
      const h = Math.max(...row.map(item => item.height))
      candidate.push({ row, w, h })
      height += h + GAP
      width = Math.max(width, w)
    }
    const size = Math.max(width / aspect, height)
    if (size < score) {
      score = size
      rows = candidate
    }
  }
  // 整行以 x = 0 为中心，同一行内高度不同的素材垂直居中。
  let top = 0
  for (const { row, w, h } of rows) {
    let left = -w / 2
    for (const item of row) {
      item.x = left
      item.y = top + (h - item.height) / 2
      left += item.width + GAP
    }
    top += h + GAP
  }
}

/**
 * 将拖动向量投影到矩形对角线上，得到等比缩放量。拖动左边或上边时
 * 对应分量取反，调整原点使对角保持不动。越过对角也不会把图片翻转。
 */
export function resize(rect: Rect, corner: string, dx: number, dy: number): Rect {
  const west = corner.includes('w'), north = corner.includes('n')
  const { x, y, width: w, height: h } = rect
  const d = (west ? -dx : dx) * w + (north ? -dy : dy) * h
  const side = Math.max(w, h)
  const scale = Math.min(MAX_SIDE / side, Math.max(32 / side, 1 + d / (w * w + h * h)))
  // 限制缩放倍数仍会有乘法舍入误差，例如 340 × (32000 / 340) 略大于 32000。
  // 对结果也限制一次，保证拖至上限后可通过工程布局校验。
  const width = Math.min(MAX_SIDE, w * scale), height = Math.min(MAX_SIDE, h * scale)
  return { x: west ? x + w - width : x, y: north ? y + h - height : y, width, height }
}

/** 取水平和垂直方向允许的较小倍数，再将素材包围盒中心对齐可用视口中心。 */
export function fit(items: readonly Rect[], { width, height }: Size): BoardView {
  const box = bounds(items)
  const scale = items.length ? Math.min(8, width / box.width, height / box.height) : 1
  return {
    x: width / 2 - (box.x + box.width / 2) * scale,
    y: height / 2 - (box.y + box.height / 2) * scale,
    scale,
  }
}

/** 先扣除视口平移量，再除以显示倍数，把指针位置换算为画布坐标。 */
export function toWorld(view: BoardView, point: Point): Point {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale }
}

/** 缩放前后保持指针下方的画布点不动。超大布局适应视口时可能已经小于 2%。 */
export function zoomAt(view: BoardView, point: Point, scale: number): BoardView {
  const anchor = toWorld(view, point)
  scale = Math.max(Math.min(view.scale, 0.02), Math.min(20, scale))
  return { x: point.x - anchor.x * scale, y: point.y - anchor.y * scale, scale }
}
