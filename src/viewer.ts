import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createExample } from './example.ts'
import { dragAction } from './navigation.ts'
import { createRaven } from './examples/raven.ts'
import { createSpear } from './examples/spear.ts'
import { exampleName, t } from './i18n.ts'
import { errors } from './locales/errors.ts'
import { isImageFile, loadModel } from './importer.ts'
import type { Point, Pose, Progress, ReferenceFile, Sample, Tool } from './types.ts'

/** 悬浮窗和模型预览共用的运行时对象。工程只保存原始文件和 Pose，绝不序列化场景。 */
interface Asset {
  object: THREE.Object3D
  name: string
  image?: boolean
  example?: boolean
  sample?: Sample
  warnings?: string[]
  requests?: string[]
}

const clamp = THREE.MathUtils.clamp
const initialRotation = () => new THREE.Quaternion().setFromEuler(
  new THREE.Euler(Math.atan2(3, Math.hypot(4, 6)), -Math.atan2(4, 6), 0, 'XYZ')
)
const axis = (x: number, y: number, z: number, radians: number) =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x,y,z), radians)
const valid = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback

/**
 * 从场景移除节点不会自动释放显存。遍历时先按引用去重，因为多个子网格经常共享
 * 几何体、骨架和材质。ImageBitmap 还有独立的解码缓冲区，要在纹理释放后手动关闭。
 * 这里仅处理单份素材拥有的资源，Viewer 长期复用的灯光和环境贴图由 dispose 处理。
 */
export function disposeObject(root: THREE.Object3D) {
  const resources = new Set<THREE.BufferGeometry | THREE.Skeleton | THREE.Material | THREE.Texture>()
  root.traverse(node => {
    if (node instanceof THREE.SkinnedMesh && node.skeleton) resources.add(node.skeleton)
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points)) return
    resources.add(node.geometry)
    for (const mat of [node.material].flat()) {
      if (!mat) continue
      resources.add(mat)
      for (const value of Object.values(mat)) if (value instanceof THREE.Texture) resources.add(value)
    }
  })
  for (const resource of resources) {
    resource.dispose()
    if (resource instanceof THREE.Texture && typeof ImageBitmap !== 'undefined' && resource.image instanceof ImageBitmap) {
      resource.image.close()
    }
  }
}

/** 解码失败在此回收 URL。成功后所有权转给预览或纹理，显示期间必须保持 URL 有效。 */
export async function decodeImage(file: File) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error()
    return {image, url}
  } catch {
    URL.revokeObjectURL(url)
    throw new Error(t(errors.readImage))
  }
}

async function loadAsset(files: ReferenceFile[], progress: Progress, sample: Sample = 'case'): Promise<Asset> {
  if (!files.length) {
    // 按需生成独立几何，避免预览窗口释放资源时影响悬浮窗中的同一示例。
    const object = sample === 'raven' ? createRaven() : sample === 'spear' ? createSpear() : createExample()
    return { object, name: exampleName(sample), example: true, sample }
  }
  if (!isImageFile(files[0])) return loadModel(files, progress)
  const {image, url} = await decodeImage(files[0])
  // 在与图片等比例的平面上使用无光照材质；光源、场景环境和色调映射都不应改变参考图原色。
  const map = new THREE.Texture(image)
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  map.addEventListener('dispose', () => URL.revokeObjectURL(url))
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, toneMapped: false, side: THREE.DoubleSide
  })
  const object = new THREE.Mesh(new THREE.PlaneGeometry(image.naturalWidth, image.naturalHeight), material)
  return {object, name: files[0].name, image: true}
}

export function pngBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error(t(errors.encodePng)))
  }, 'image/png'))
}

/**
 * 场景结构为 scene → pivot → norm → 原始素材。norm 把包围盒中心移至原点并缩放至
 * 单位球内，pivot 只负责旋转。相机沿 Z 轴观察，四元数可连续翻转，跨过极点也不会跳变。
 * 交互和导出都按需绘制，不开启持续渲染循环，避免静止参考长期占用 GPU。
 */
export class Viewer {
  readonly canvas: HTMLCanvasElement
  readonly pivot = new THREE.Group()
  private readonly onChange: (viewer: Viewer) => void
  private readonly drawListeners = new Set<() => void>()
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly environment: THREE.WebGLCubeRenderTarget
  private readonly lights: { light: THREE.Light, initial: number }[]
  private readonly norm = new THREE.Group()
  private readonly materials: Record<Exclude<Pose['mode'], 'normal'>, THREE.Material>
  private readonly perspective = new THREE.PerspectiveCamera(30, 1, 0.01, 100)
  private readonly orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  private readonly size = new THREE.Vector3()
  private ticket = 0

  // width、height 始终以 CSS 像素计。预览编辑器的实际绘图缓冲区固定为 960×960。
  width = 1
  height = 1
  asset: Asset | null = null
  tool: Tool = 'orbit'
  mode: Pose['mode'] = 'normal'
  projection: Pose['projection'] = 'perspective'
  light = 1
  zoom = 1
  x = 0
  y = 0

  constructor(canvas: HTMLCanvasElement, onChange: (viewer: Viewer) => void = () => {}, shadowSize = 1536) {
    this.canvas = canvas
    this.onChange = onChange
    this.renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true})
    this.renderer.setClearColor(0, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // PMREM 将室内环境烘焙为按材质粗糙度预过滤的光照贴图。仅保留烘焙结果，
    // 生成器和临时房间在初始化后即可回收，不随每次重新加载素材重复创建。
    const room = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    try {
      this.environment = pmrem.fromScene(room, 0.04)
      this.scene.environment = this.environment.texture
    } finally {
      room.dispose()
      pmrem.dispose()
    }
    const key = new THREE.DirectionalLight(0xfff2e4, 2.25)
    key.position.set(-3.5, 5, 4)
    key.castShadow = true
    Object.assign(key.shadow.camera, {left:-1.1, right:1.1, bottom:-1.1, top:1.1, near:5, far:10})
    key.shadow.camera.updateProjectionMatrix()
    // 资产库只输出小图，使用更小的阴影贴图即可。主视图和工程快照保持原精度。
    key.shadow.mapSize.set(shadowSize, shadowSize)
    key.shadow.normalBias = 0.002
    key.shadow.bias = -0.0002
    key.shadow.radius = 4
    const rim = new THREE.DirectionalLight(0xfff7ed, 1.2)
    rim.position.set(1, 2, -4)
    const lights = [key, rim, new THREE.HemisphereLight(0xe4eeff, 0xead7c4, 0.38)]
    this.lights = lights.map(light => ({ light, initial: light.intensity }))
    this.scene.add(...lights)
    this.pivot.add(this.norm)
    this.scene.add(this.pivot)
    this.materials = {
      clay: new THREE.MeshStandardMaterial({color: 0xc6c9cc, side: THREE.DoubleSide}),
      wire: new THREE.MeshBasicMaterial({color: 0xed983a, wireframe: true}),
      silhouette: new THREE.MeshBasicMaterial({color: 0x181b20, side: THREE.DoubleSide})
    }
    canvas.addEventListener('webglcontextrestored', () => this.draw())
  }

  /**
   * 等待新素材通过解析和尺寸检查才替换旧素材。若中途又收到加载请求或 Viewer 已销毁，
   * ticket 就会发生变化，此时只释放本次结果，不得覆盖后来者的画面。
   */
  async load(files: ReferenceFile[], progress: Progress = () => {}, pose?: Partial<Pose>) {
    const ticket = ++this.ticket
    const asset = await loadAsset(files, progress, pose?.sample)
    if (ticket !== this.ticket) {
      disposeObject(asset.object)
      return null
    }
    asset.object.traverse(node => {
      if (node instanceof THREE.Light || node instanceof THREE.Camera) node.visible = false
      if (!asset.image && node instanceof THREE.Mesh) {
        node.castShadow = Array.isArray(node.material) || !node.material?.transparent
        node.receiveShadow = true
      }
    })
    const bounds = new THREE.Box3().setFromObject(asset.object, true)
    const size = bounds.getSize(new THREE.Vector3())
    const radius = size.length() * 0.5
    if (!Number.isFinite(radius) || radius <= 0) {
      disposeObject(asset.object)
      throw new Error(t(errors.noGeometry))
    }
    this.clear()
    this.asset = asset
    this.norm.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-1 / radius)
    this.norm.scale.setScalar(1 / radius)
    this.norm.add(asset.object)
    this.size.copy(size).divideScalar(radius)
    this.tool = asset.image ? 'pan' : 'orbit'
    // pose 可能来自旧版或手动修改过的工程；按字段恢复，保留合法部分，忽略异常值。
    this.mode = !asset.image && typeof pose?.mode === 'string' && Object.hasOwn(this.materials, pose.mode)
      ? pose.mode : 'normal'
    this.projection = asset.image || pose?.projection === 'ortho' ? 'ortho' : 'perspective'
    this.light = valid(pose?.light, 1, 0.15, 2.5)
    this.reset(false)
    if (Array.isArray(pose?.q) && pose.q.length === 4 && pose.q.every(n => Number.isFinite(n) && Math.abs(n) <= 1)) {
      this.pivot.quaternion.fromArray(pose.q).normalize()
    }
    this.zoom = valid(pose?.zoom, 1, 0.03, 100)
    this.x = valid(pose?.x, 0, -100, 100)
    this.y = valid(pose?.y, this.y, -100, 100)
    this.draw()
    return asset
  }

  get pose(): Pose {
    return {
      sample: this.asset?.sample,
      q: this.pivot.quaternion.toArray(), zoom: this.zoom, x: this.x, y: this.y,
      projection: this.projection, light: this.light, mode: this.mode
    }
  }

  reset(redraw = true) {
    const sample = this.asset?.sample
    // 箱子和外部模型采用通用三分之四视角。乌鸦和长矛本身已经按展示方向建模。
    if (this.asset?.image || sample === 'spear' || sample === 'raven') this.pivot.quaternion.identity()
    else this.pivot.quaternion.copy(initialRotation())
    this.zoom = 1
    this.x = 0
    this.y = sample === 'case' && this.projection === 'perspective' ? -0.055 : 0
    if (redraw) this.draw()
  }

  resize(width: number, height: number, scale = window.devicePixelRatio) {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.renderer.setPixelRatio(Math.min(scale, 8192 / Math.max(this.width, this.height)))
    this.renderer.setSize(this.width, this.height, false)
    this.draw()
  }

  draw() {
    if (!this.asset) return
    const w = this.width, h = this.height
    const aspect = w / h
    const ortho = this.projection === 'ortho'
    const cam = ortho ? this.orthographic : this.perspective
    // span 表示穿过原点的平面上可见的纵向跨度。缩放为 1 时两种投影使用相同
    // 跨度，因此切换相机不改变构图中心处的比例。仅悬浮窗需要给上下工具条留空。
    const distance = 4.25
    const baseSpan = this.asset.image
      ? Math.max(this.size.x / aspect, this.size.y) / 0.78
      : Math.max(2.14, 2.44 / aspect)
    const span = baseSpan * (this.canvas.id === 'stage' ? Math.max(1, 0.74 * h / (h - 135)) : 1)
    cam.position.z = distance
    if (cam instanceof THREE.OrthographicCamera) {
      cam.left = -span * aspect / 2
      cam.right = -cam.left
      cam.top = span / 2
      cam.bottom = -cam.top
    } else {
      cam.aspect = aspect
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance)))
    }
    cam.zoom = this.zoom
    cam.updateProjectionMatrix()
    // 平移使用窗口宽、高的比例。屏幕 y 向下，裁剪坐标 y 向上，故两轴符号相反。
    // 正交矩阵用平移列，透视矩阵以深度项抵消透视除法，使屏幕偏移量与深度无关。
    const matrix = cam.projectionMatrix.elements
    matrix[ortho ? 12 : 8] = this.x * (ortho ? 2 : -2)
    matrix[ortho ? 13 : 9] = this.y * (ortho ? -2 : 2)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.scene.overrideMaterial = this.mode === 'normal' ? null : this.materials[this.mode]
    this.scene.environmentIntensity = this.light * 0.48
    for (const { light, initial } of this.lights) light.intensity = initial * this.light
    this.renderer.render(this.scene, cam)
    this.onChange(this)
    for (const refresh of this.drawListeners) refresh()
  }

  /** 叠加层只在 WebGL 画面改变后同步，无需再开一个逐帧动画。
   * 调用方应在释放临时预览时取消订阅，回调内不能再次调用 draw。
   */
  onDraw(refresh: () => void) {
    this.drawListeners.add(refresh)
    return () => { this.drawListeners.delete(refresh) }
  }

  /** 投影实际旋转中心，包含素材归一化和平移。这里返回画布比例坐标，
   * 使 960px 预览、屏幕缩放和导出分辨率均不影响鼠标命中位置。
   */
  projectOrigin(node: THREE.Object3D) {
    const camera = this.projection === 'ortho' ? this.orthographic : this.perspective
    const p = node.getWorldPosition(new THREE.Vector3()).project(camera)
    return { x: (1 + p.x) / 2, y: (1 - p.y) / 2 }
  }

  roll(angle: number) {
    this.pivot.quaternion.premultiply(axis(0, 0, 1, angle)).normalize()
    this.draw()
  }

  /** 以鼠标为锚点等比缩放。必须用截断后的实际倍率，否则触及缩放上限后仍会产生平移。 */
  magnify(ratio: number, x = 0, y = 0) {
    const next = clamp(this.zoom * ratio, 0.03, 100)
    this.x = x + (this.x - x) * next / this.zoom
    this.y = y + (this.y - y) * next / this.zoom
    this.zoom = next
    this.draw()
  }

  interactive() {
    const el = this.canvas
    // 在按下时固定工具和指针编号。拖到画布外或中途松开修饰键都不会改变操作。
    let drag: (Point & { action: ReturnType<typeof dragAction>, id: number, anchor: Point }) | null = null
    el.oncontextmenu = e => e.preventDefault()
    el.ondblclick = () => this.reset()
    el.onpointerdown = e => {
      if (drag || !this.asset || e.button > 2) return
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      const action = dragAction(e, this.tool, !!this.asset.image)
      // 缩放锚点固定在按下位置，避免拖动过程中缩放中心随指针一起漂移。
      const anchor = { x: e.offsetX / this.width - 0.5, y: e.offsetY / this.height - 0.5 }
      drag = {action, id: e.pointerId, x: e.clientX, y: e.clientY, anchor}
      el.classList.add('moving')
    }
    el.onpointermove = e => {
      if (drag?.id !== e.pointerId || !this.asset) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      if (drag.action === 'zoomVertical' || drag.action === 'zoomDiagonal') {
        // Blender / 3ds Max 向上拖动放大，Maya 向右或向下拖动放大。
        const distance = drag.action === 'zoomDiagonal' ? dx + dy : -dy
        return this.magnify(Math.exp(clamp(distance, -500, 500) * 0.009), drag.anchor.x, drag.anchor.y)
      } else if (drag.action === 'pan') {
        this.x += dx / this.width
        this.y += dy / this.height
      } else if (drag.action === 'roll' || this.asset.image) {
        return this.roll(-dx * 0.012)
      } else {
        const q = axis(0, 1, 0, dx * 0.009).premultiply(axis(1, 0, 0, dy * 0.009))
        this.pivot.quaternion.premultiply(q).normalize()
      }
      this.draw()
    }
    el.onlostpointercapture = () => {
      drag = null
      el.classList.remove('moving')
    }
    el.addEventListener('wheel', e => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode ? 20 : 1)
      this.magnify(Math.exp(-clamp(delta, -500, 500) * 0.00145),
        e.offsetX / this.width - 0.5, e.offsetY / this.height - 0.5)
    }, {passive: false})
  }

  /**
   * 工具栏和坐标轴位于画布之外，不会进入 PNG。CSS opacity 不影响像素数据，
   * 因而半透明导出使用独立 2D 画布合成，保留原始像素自身的透明度。
   */
  snapshot(alpha = 1) {
    this.draw()
    if (alpha === 1) return pngBlob(this.canvas)
    const out = document.createElement('canvas')
    out.width = this.canvas.width
    out.height = this.canvas.height
    const ctx = out.getContext('2d')
    if (!ctx) throw new Error(t(errors.pngCanvas))
    ctx.globalAlpha = alpha
    ctx.drawImage(this.canvas, 0, 0)
    return pngBlob(out)
  }

  /** 只卸载当前参考，保留渲染器，便于参考板继续批量生成预览。 */
  clear() {
    if (!this.asset) return
    this.norm.clear()
    disposeObject(this.asset.object)
    this.asset = null
    this.renderer.clear()
  }

  /** 完全关闭临时视图时才销毁 WebGL 上下文，以免反复编辑预览耗尽浏览器的上下文配额。 */
  dispose() {
    this.ticket++
    this.drawListeners.clear()
    this.clear()
    this.environment.dispose()
    for (const { light } of this.lights) light.dispose()
    for (const mat of Object.values(this.materials)) mat.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
