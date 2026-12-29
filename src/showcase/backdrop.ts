export type Backdrop = 'studio' | 'mist' | 'sunset' | 'color' | 'image'
type Brush = CanvasRenderingContext2D
type Stop = [position: number, color: string]
type Ridge = [percent: number, height: number][]

function gradient(paint: CanvasGradient, stops: Stop[]) {
  for (const [position, color] of stops) paint.addColorStop(position, color)
  return paint
}

// 将整个矩形映射到单位正方形。柔光随画幅伸展，边缘自然收暗，
// 下方的漫反射只暗示地面，不画固定的地平线或底座。
function studio(ctx: Brush, mist: boolean) {
  ctx.fillStyle = gradient(ctx.createRadialGradient(0.47, 0.36, 0.01, 0.5, 0.43, 0.71), mist
    ? [[0, '#fffefa'], [0.42, '#f1f5f7'], [0.76, '#d7e1e9'], [1, '#a9bccb']]
    : [[0, '#8e9eae'], [0.39, '#65768a'], [0.75, '#354355'], [1, '#192331']])
  ctx.fillRect(0, 0, 1, 1)
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0.54, 0, 1), mist
    ? [[0, '#ffffff00'], [0.55, '#ffffff55'], [1, '#6284a520']]
    : [[0, '#cde1ff00'], [0.55, '#cde1ff24'], [1, '#08142242']])
  ctx.fillRect(0, 0, 1, 1)
}

// 每次绘制从同一颗种子开始。缩略图、导出画布和重绘不共享随机状态。
function sequence(seed: number) {
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
}

// 在当前山脊路径中追加一棵顺时针的松树。左右树枝独立变化，
// 远景只画几层树冠，近景增加枝条。树根向下延伸，避免斜坡上出现悬空的树。
function pine(ctx: Brush, x: number, y: number, size: number, random: () => number) {
  const top = y - size
  const lean = (random() - 0.5) * size * 0.11
  const levels = size > 65 ? 9 : size > 20 ? 6 : 3
  const breadth = size * (0.12 + random() * 0.085)
  ctx.moveTo(x + lean, top)
  for (const side of [1, -1]) {
    for (let i = 1; i <= levels; i++) {
      const tier = side === 1 ? i : levels + 1 - i
      const t = 0.12 + 0.79 * tier / levels
      const axis = x + lean * (1 - t)
      const span = side * breadth * (0.14 + t) * (0.71 + random() * 0.39)
      const tip = top + size * (t + random() * 0.04)
      const inside = tip - size * 0.39 / levels
      if (side === -1) ctx.lineTo(axis + span * 0.45, inside)
      ctx.lineTo(axis + span, tip)
      if (side === 1) ctx.lineTo(axis + span * 0.45, inside)
    }
    if (side === 1) {
      ctx.lineTo(x + size * 0.018, y + size * 0.16)
      ctx.lineTo(x - size * 0.018, y + size * 0.16)
    }
  }
  ctx.closePath()
}

/** 山形由手工设定的峰谷控制。横向使用画幅百分比，纵向以画高 1000 为基准。
 * 山脊采样数与输出像素无关，林带密度只取决于画幅比例和景深。
 */
function hillside(ctx: Brush, width: number, anchors: Ridge, color: CanvasGradient,
  seed: number, roughness: number, trees: number) {
  const random = sequence(seed)
  const points: number[] = []
  const steps = 480
  let k = 0, variation = 0
  ctx.beginPath()
  ctx.moveTo(0, 1000)
  for (let i = 0; i <= steps; i++) {
    const percent = 100 * i / steps
    while (percent > anchors[k + 1][0]) k++
    const [x0, y0] = anchors[k], [x1, y1] = anchors[k + 1]
    variation = variation * 0.79 + roughness * (random() - 0.5)
    const y = y0 + (y1 - y0) * (percent - x0) / (x1 - x0) + variation
    points.push(y)
    ctx.lineTo(width * i / steps, y)
  }
  ctx.lineTo(width, 1000)
  ctx.closePath()
  if (trees) {
    // 越靠近画面两侧树冠越高，中央谷口留下低对比度的空间，方便叠加旋转模型。
    const count = Math.min(480, Math.ceil(width / (trees * 0.105)))
    for (let i = 0; i < count; i++) {
      const u = (i + random()) / count
      const side = Math.abs(u * 2 - 1)
      const canopy = 0.34 + 0.66 * side ** 1.6
      const size = trees * canopy * (0.26 + 0.82 * random())
      const index = Math.floor(u * steps)
      const ground = points[index] + (points[index + 1] - points[index]) * (u * steps - index)
      pine(ctx, width * u, ground + 0.08 * size, size, random)
    }
  }
  ctx.fillStyle = color
  ctx.fill()
}

function sunset(ctx: Brush, width: number) {
  const short = Math.min(width, 1000)
  const fade = (top: number, bottom: number, from: string, to: string) =>
    gradient(ctx.createLinearGradient(0, top, 0, bottom), [[0, from], [1, to]])
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 1000), [
    [0, '#f4e7da'], [0.38, '#fff1d0'], [0.62, '#ffdd9c'], [1, '#d88670']
  ])
  ctx.fillRect(0, 0, width, 1000)

  // 日轮偏离构图中心。太阳与飞鸟按短边定尺寸，横竖屏都保持圆形与自然翼展。
  const x = 0.395 * width, y = 343, r = short * 0.288
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, y - r, 0, y + r), [
    [0, '#e95340'], [0.47, '#fa893e'], [1, '#ffcf65']
  ])
  ctx.fill()

  // 云丝的两端收尖，浅色薄雾只擦过太阳边缘。
  function cloud(left: number, top: number, length: number, height: number) {
    ctx.save()
    ctx.translate(left, top)
    ctx.scale(length, height)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(0.18, -0.22, 0.24, 0.02, 0.48, -0.57)
    ctx.lineTo(0.38, -0.6)
    ctx.bezierCurveTo(0.65, -1.22, 0.77, -0.83, 0.89, -0.84)
    ctx.lineTo(0.61, -0.42)
    ctx.quadraticCurveTo(0.79, -0.43, 1, -0.1)
    ctx.lineTo(0.57, -0.12)
    ctx.quadraticCurveTo(0.38, 0.16, 0, 0)
    ctx.fillStyle = '#fff8ded6'
    ctx.fill()
    ctx.restore()
  }
  cloud(x - 1.98 * r, y - 0.15 * r, 1.37 * r, short * 0.024)
  cloud(x - 1.31 * r, y - 0.09 * r, 0.65 * r, short * 0.008)
  cloud(x + 0.66 * r, y - 0.59 * r, width * 0.35, short * 0.023)
  cloud(width * 0.68, 129, width * 0.27, short * 0.012)
  ctx.fillStyle = '#463945'
  for (const [u, v, size, tilt] of [
    [0.69, 316, 0.026, 0.11], [0.754, 279, 0.047, -0.21], [0.812, 233, 0.032, 0.12],
    [0.866, 202, 0.021, -0.1], [0.905, 216, 0.015, 0.23],
  ]) {
    ctx.save()
    ctx.translate(width * u, v)
    ctx.rotate(tilt)
    ctx.scale(size * short, size * short)
    ctx.beginPath()
    ctx.moveTo(-0.52, -0.13)
    ctx.quadraticCurveTo(-0.22, -0.16, 0, 0)
    ctx.quadraticCurveTo(0.14, -0.23, 0.51, -0.19)
    ctx.quadraticCurveTo(0.18, -0.12, 0.035, 0.09)
    ctx.lineTo(-0.036, 0.09)
    ctx.quadraticCurveTo(-0.22, -0.09, -0.52, -0.13)
    ctx.fill()
    ctx.restore()
  }

  // 由远及近，逐层降低亮度与雾量。大小峰谷交错，两侧林梢只在边缘进入前景。
  hillside(ctx, width, [
    [0, 412], [8, 506], [14, 467], [21, 544], [26, 515], [34, 579], [38, 565], [45, 638],
    [51, 615], [61, 533], [66, 556], [73, 503], [78, 521], [89, 402], [93, 434], [100, 367],
  ], fade(356, 686, '#c77c65', '#ffdda0'), 137, 11, 0)
  hillside(ctx, width, [
    [0, 527], [9, 577], [15, 532], [26, 615], [34, 604], [44, 688], [55, 659],
    [66, 640], [72, 586], [82, 568], [91, 501], [97, 521], [100, 484],
  ], fade(466, 758, '#ae6360', '#f6c488'), 813, 6, 13)
  hillside(ctx, width, [
    [0, 570], [12, 659], [21, 637], [29, 708], [42, 743], [56, 776], [68, 702],
    [76, 696], [89, 618], [93, 622], [100, 556],
  ], fade(536, 820, '#78505e', '#df9a79'), 258, 4, 28)
  hillside(ctx, width, [
    [0, 688], [8, 739], [17, 757], [27, 811], [39, 847], [49, 860], [66, 810],
    [76, 793], [86, 740], [94, 738], [100, 672],
  ], fade(640, 903, '#4e4054', '#b47066'), 532, 3, 65)
  hillside(ctx, width, [
    [0, 758], [8, 800], [17, 814], [23, 865], [40, 913], [58, 940],
    [68, 896], [79, 847], [89, 833], [100, 781],
  ], fade(670, 976, '#2d3146', '#714b58'), 978, 3, 112)
  hillside(ctx, width, [
    [0, 869], [9, 952], [14, 938], [24, 974], [44, 1005],
    [60, 997], [77, 970], [86, 922], [92, 936], [100, 870],
  ], fade(746, 1000, '#222d40', '#282635'), 154, 2, 187)
}

/** 只在背景或画布尺寸变化时重绘，不依赖帧号，也不接管调用者持有的 ImageBitmap。
 * 预览和导出共享相同的居中策略。位图中的透明像素与适应模式下的留白均显示用户底色。
 */
export function paintBackdrop(canvas: HTMLCanvasElement, kind: Backdrop, color: string,
  image: ImageBitmap | undefined, fit: 'cover' | 'contain'): void {
  const { width, height } = canvas
  if (!width || !height) return
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) throw new DOMException('Canvas 2D', 'InvalidStateError')
  ctx.save()
  try {
    ctx.resetTransform()
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.shadowColor = 'transparent'
    // 即使复用已有的透明上下文，或颜色值无效，也要先用实色完全覆盖上一帧。
    ctx.fillStyle = '#26303e'
    ctx.fillRect(0, 0, width, height)
    if (kind === 'studio' || kind === 'mist') {
      ctx.scale(width, height)
      studio(ctx, kind === 'mist')
    } else if (kind === 'sunset') {
      ctx.scale(height / 1000, height / 1000)
      sunset(ctx, 1000 * width / height)
    } else {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, width, height)
      if (kind !== 'image' || !image?.width || !image.height) return
      const scale = (fit === 'cover' ? Math.max : Math.min)(width / image.width, height / image.height)
      const w = image.width * scale, h = image.height * scale
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
    }
  } finally {
    ctx.restore()
  }
}
