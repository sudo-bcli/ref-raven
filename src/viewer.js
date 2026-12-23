import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createExample } from './example.js'
import { isImageFile, loadModel } from './importer.js'

const clamp = THREE.MathUtils.clamp
const initialRotation = () => new THREE.Quaternion().setFromEuler(
  new THREE.Euler(Math.atan2(3, Math.hypot(4, 6)), -Math.atan2(4, 6), 0, 'XYZ')
)
const axis = (x, y, z, radians) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x,y,z), radians)
const valid = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback

export function disposeObject(root) {
  const resources = new Set()
  root.traverse(node => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    for (const mat of [node.material].flat()) {
      if (!mat) continue
      resources.add(mat)
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value)
    }
  })
  for (const resource of resources) {
    resource.dispose?.()
    if (resource.isTexture) resource.image?.close?.()
  }
}

export async function decodeImage(file) {
  const url = URL.createObjectURL(file)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error()
    return {image, url}
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('无法读取图片，请检查文件是否完整')
  }
}

async function loadAsset(files, progress) {
  if (!files.length) return {object: createExample(), name: '探险箱 · 示例', example: true}
  if (!isImageFile(files[0])) return loadModel(files, progress)
  const {image, url} = await decodeImage(files[0])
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

export function pngBlob(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('PNG 编码失败，请缩小窗口后重试'))
  }, 'image/png'))
}

// Frame every model in a unit sphere. Rotating the parent rather than the
// camera permits upside-down views and free roll, without polar singularities.
export class Viewer {
  constructor(canvas, onChange = () => {}) {
    this.canvas = canvas
    this.onChange = onChange
    this.renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true})
    this.renderer.setClearColor(0, 0)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene = new THREE.Scene()
    const room = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.environment = pmrem.fromScene(room, 0.04)
    this.scene.environment = this.environment.texture
    room.dispose()
    pmrem.dispose()
    this.lighting = new THREE.Group()
    this.scene.add(this.lighting)
    const key = new THREE.DirectionalLight(0xfff2e4, 2.25)
    key.position.set(-3.5, 5, 4)
    key.castShadow = true
    Object.assign(key.shadow.camera, {left:-1.1, right:1.1, bottom:-1.1, top:1.1, near:5, far:10})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.mapSize.set(1536, 1536)
    key.shadow.normalBias = 0.002
    key.shadow.bias = -0.0002
    key.shadow.radius = 4
    const rim = new THREE.DirectionalLight(0xfff7ed, 1.2)
    rim.position.set(1, 2, -4)
    this.lighting.add(key, rim)
    this.lighting.add(new THREE.HemisphereLight(0xe4eeff, 0xead7c4, 0.38))
    this.norm = new THREE.Group()
    this.pivot = new THREE.Group()
    this.pivot.add(this.norm)
    this.scene.add(this.pivot)
    this.materials = {
      clay: new THREE.MeshStandardMaterial({color: 0xc6c9cc, side: THREE.DoubleSide}),
      wire: new THREE.MeshBasicMaterial({color: 0xed983a, wireframe: true}),
      silhouette: new THREE.MeshBasicMaterial({color: 0x181b20, side: THREE.DoubleSide})
    }
    this.perspective = new THREE.PerspectiveCamera(30, 1, 0.01, 100)
    this.orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
    this.width = 1
    this.height = 1
    this.ticket = 0
    this.tool = 'orbit'
    this.mode = 'normal'
    this.projection = 'perspective'
    this.light = 1
    this.zoom = 1
    this.x = this.y = 0
    canvas.addEventListener('webglcontextrestored', () => this.draw())
  }

  async load(files, progress = () => {}, pose) {
    const ticket = ++this.ticket
    const asset = await loadAsset(files, progress)
    if (ticket !== this.ticket) {
      disposeObject(asset.object)
      return null
    }
    asset.object.traverse(node => {
      if (node.isLight || node.isCamera) node.visible = false
      if (!asset.image && node.isMesh) {
        node.castShadow = !node.material?.transparent
        node.receiveShadow = true
      }
    })
    const bounds = new THREE.Box3().setFromObject(asset.object, true)
    const size = bounds.getSize(new THREE.Vector3())
    const radius = size.length() * 0.5
    if (!Number.isFinite(radius) || radius <= 0) {
      disposeObject(asset.object)
      throw new Error('模型没有可显示的几何体')
    }
    this.clear()
    this.asset = asset
    this.norm.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-1 / radius)
    this.norm.scale.setScalar(1 / radius)
    this.norm.add(asset.object)
    this.size = size.divideScalar(radius)
    this.tool = asset.image ? 'pan' : 'orbit'
    this.mode = !asset.image && Object.hasOwn(this.materials, pose?.mode) ? pose.mode : 'normal'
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

  get pose() {
    return {
      q: this.pivot.quaternion.toArray(), zoom: this.zoom, x: this.x, y: this.y,
      projection: this.projection, light: this.light, mode: this.mode
    }
  }

  reset(redraw = true) {
    this.pivot.quaternion.copy(this.asset?.image ? new THREE.Quaternion() : initialRotation())
    this.zoom = 1
    this.x = 0
    this.y = this.asset?.example && this.projection === 'perspective' ? -0.055 : 0
    if (redraw) this.draw()
  }

  resize(width, height, scale = window.devicePixelRatio) {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.renderer.setPixelRatio(Math.min(scale, 8192 / Math.max(width, height)))
    this.renderer.setSize(this.width, this.height, false)
    this.draw()
  }

  draw() {
    if (!this.asset) return
    const w = this.width, h = this.height
    const aspect = w / h
    const ortho = this.projection === 'ortho'
    const cam = ortho ? this.orthographic : this.perspective
    // Keep a consistent scale when switching projection, zooming or rolling.
    const distance = 4.25
    const baseSpan = this.asset.image
      ? Math.max(this.size.x / aspect, this.size.y) / 0.78
      : Math.max(2.14, 2.44 / aspect)
    const span = baseSpan * (this.canvas.id === 'stage' ? Math.max(1, 0.74 * h / (h - 135)) : 1)
    cam.position.z = distance
    if (ortho) {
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
    const matrix = cam.projectionMatrix.elements
    matrix[ortho ? 12 : 8] = this.x * (ortho ? 2 : -2)
    matrix[ortho ? 13 : 9] = this.y * (ortho ? -2 : 2)
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    this.scene.overrideMaterial = this.materials[this.mode] || null
    this.scene.environmentIntensity = this.light * 0.48
    for (const node of this.lighting.children) {
      node.userData.initial ??= node.intensity
      node.intensity = node.userData.initial * this.light
    }
    this.renderer.render(this.scene, cam)
    this.onChange(this)
  }

  roll(angle) {
    this.pivot.quaternion.premultiply(axis(0, 0, 1, angle)).normalize()
    this.draw()
  }

  magnify(ratio, x = 0, y = 0) {
    const next = clamp(this.zoom * ratio, 0.03, 100)
    this.x = x + (this.x - x) * next / this.zoom
    this.y = y + (this.y - y) * next / this.zoom
    this.zoom = next
    this.draw()
  }

  interactive() {
    const el = this.canvas
    let drag
    el.oncontextmenu = e => e.preventDefault()
    el.ondblclick = () => this.reset()
    el.onpointerdown = e => {
      if (drag || !this.asset) return
      el.setPointerCapture(e.pointerId)
      const action = e.button !== 0 || e.ctrlKey ? 'pan' : e.shiftKey ? 'roll' : this.tool
      drag = {action, id: e.pointerId, x: e.clientX, y: e.clientY}
      el.classList.add('moving')
    }
    el.onpointermove = e => {
      if (drag?.id !== e.pointerId) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      if (drag.action === 'pan') {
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

  snapshot(alpha = 1) {
    this.draw()
    if (alpha === 1) return pngBlob(this.canvas)
    const out = document.createElement('canvas')
    out.width = this.canvas.width
    out.height = this.canvas.height
    const ctx = out.getContext('2d')
    ctx.globalAlpha = alpha
    ctx.drawImage(this.canvas, 0, 0)
    return pngBlob(out)
  }

  clear() {
    if (!this.asset) return
    this.norm.clear()
    disposeObject(this.asset.object)
    this.asset = null
    this.renderer.clear()
  }

  dispose() {
    this.ticket++
    this.clear()
    this.environment.dispose()
    for (const light of this.lighting.children) light.dispose?.()
    for (const mat of Object.values(this.materials)) mat.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
