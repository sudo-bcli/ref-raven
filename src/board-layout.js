const GAP = 20
const MAX_SIDE = 32_000

export function validRect({ x, y, width, height }) {
  return [x, y, width, height].every(Number.isFinite) &&
    width > 0 && height > 0 && Math.max(width, height) <= MAX_SIDE &&
    Math.max(Math.abs(x), Math.abs(y)) < 10_000_000
}

export function bounds(items) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const { x, y, width, height } of items) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

// Try different row lengths to fill the available area while preserving the
// relative sizes chosen by the artist and keeping each row centered.
export function arrange(items, aspect) {
  let score = Infinity, rows
  for (let columns = 1; columns <= items.length; columns++) {
    const candidate = []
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

// Project the drag onto the item's diagonal and pin the opposite corner.
export function resize(rect, corner, dx, dy) {
  const west = corner.includes('w'), north = corner.includes('n')
  const { x, y, width: w, height: h } = rect
  const d = (west ? -dx : dx) * w + (north ? -dy : dy) * h
  const side = Math.max(w, h)
  const scale = Math.min(MAX_SIDE / side, Math.max(32 / side, 1 + d / (w * w + h * h)))
  const width = w * scale, height = h * scale
  return { x: west ? x + w - width : x, y: north ? y + h - height : y, width, height }
}

export function fit(items, { width, height }) {
  const box = bounds(items)
  const scale = Math.min(8, width / box.width, height / box.height)
  return {
    x: width / 2 - (box.x + box.width / 2) * scale,
    y: height / 2 - (box.y + box.height / 2) * scale,
    scale,
  }
}

export function toWorld(view, point) {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale }
}

export function zoomAt(view, point, scale) {
  const anchor = toWorld(view, point)
  scale = Math.max(Math.min(view.scale, 0.02), Math.min(20, scale))
  return { x: point.x - anchor.x * scale, y: point.y - anchor.y * scale, scale }
}
