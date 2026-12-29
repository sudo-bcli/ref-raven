import assert from 'node:assert/strict'
import test from 'node:test'
import { paintBackdrop, type Backdrop } from '../src/showcase/backdrop.ts'

// 不启动 Electron，共用绘制入口记录画布指令。坐标只取模型空间，刻意排除将
// 同一幅插画缩放到不同分辨率的外层 scale，以及实际像素尺寸不同的底色矩形。
function render(kind: Backdrop, width: number, height: number,
  image?: ImageBitmap, fit: 'cover' | 'contain' = 'cover') {
  const strokes: number[] = [], stops: string[] = []
  const fills: (string | number)[][] = [], images: number[][] = [], arcs: number[][] = []
  const record = (...coords: number[]) => { strokes.push(...coords) }
  const gradient = () => ({ addColorStop: (_t: number, color: string) => stops.push(color) })
  let depth = 0
  const ctx = {
    fillStyle: '',
    save() { depth++ },
    restore() { depth-- },
    resetTransform() {}, scale() {}, beginPath() {}, closePath() {}, fill() {},
    translate: record, rotate: record, moveTo: record, lineTo: record,
    quadraticCurveTo: record, bezierCurveTo: record,
    createLinearGradient: gradient, createRadialGradient: gradient,
    arc(...coords: number[]) { arcs.push(coords) },
    fillRect(...coords: number[]) { fills.push([this.fillStyle, ...coords]) },
    drawImage(source: ImageBitmap, ...coords: number[]) {
      assert.equal(source, image)
      images.push(coords)
    }
  }
  const canvas = {width, height, getContext: () => ctx} as unknown as HTMLCanvasElement
  paintBackdrop(canvas, kind, '#f4c090', image, fit)
  assert.equal(depth, 0)
  return {fills, images, arcs, strokes, stops}
}

test('背景图等比居中，适应模式与透明区域都保留所选底色', () => {
  const wide = {width: 400, height: 200} as ImageBitmap
  const tall = {width: 200, height: 400} as ImageBitmap
  const base = ['#f4c090', 0, 0, 300, 300]
  assert.deepEqual(render('color', 300, 300).fills.at(-1), base)
  assert.deepEqual(render('image', 300, 300).fills.at(-1), base)
  assert.deepEqual(render('image', 300, 300, wide).images, [[-150, 0, 600, 300]])
  assert.deepEqual(render('image', 300, 300, tall).images, [[0, -150, 300, 600]])
  const contained = render('image', 300, 300, wide, 'contain')
  assert.deepEqual(contained.fills.at(-1), base)
  assert.deepEqual(contained.images, [[0, 75, 300, 150]])
  assert.deepEqual(render('image', 300, 300, tall, 'contain').images, [[75, 0, 150, 300]])
})

test('落霞横竖方画幅的日轮完整，同一比例缩略图与导出有相同的山林和飞鸟', () => {
  for (const [w, h] of [[160, 90], [90, 160], [120, 120]]) {
    const small = render('sunset', w, h)
    const large = render('sunset', w * 12, h * 12)
    assert.deepEqual(small.arcs, large.arcs)
    assert.equal(small.arcs.length, 1)
    const [x, y, r] = small.arcs[0]
    assert.ok(r > 0 && x > r && y > r && x + r < 1000 * w / h && y + r < 1000)
    assert.ok(small.strokes.length > 0 && small.strokes.every(Number.isFinite))
    assert.deepEqual(small.strokes, large.strokes)
  }
})

test('两种摄影棚使用不同的渐变，并且不绘制背景图', () => {
  const studio = render('studio', 320, 180)
  const mist = render('mist', 320, 180)
  assert.ok(studio.stops.length && mist.stops.length)
  assert.notDeepEqual(studio.stops, mist.stops)
  assert.deepEqual(studio.images, [])
  assert.deepEqual(mist.images, [])
})
