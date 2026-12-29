import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createExample } from '../src/example.ts'

declare global {
  interface Window {
    mountCaseDemo: typeof mountCaseDemo
  }
}

/**
 * 官网演示单独打包为 IIFE，通过一个全局入口提供旋转、缩放和透明 PNG 导出。
 * 这里只复用离线箱子几何，避免官网载入桌面端的文件解析器或 Electron 通信代码。
 */
function mountCaseDemo(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10)
  camera.position.z = 4.25
  const model = createExample()
  const pivot = new THREE.Group()
  pivot.add(model)
  model.scale.setScalar(1 / 3.428)
  // 旋转中心落在提手下方的箱体中心，避免偏心导致旋转时左右晃动。
  model.position.set(0, 0.135, -0.007)
  for (const mesh of model.children) mesh.castShadow = mesh.receiveShadow = true
  const modes = {
    normal: null,
    clay: new THREE.MeshStandardMaterial({ color: 0xc6c9cc, side: THREE.DoubleSide }),
    wire: new THREE.MeshBasicMaterial({ color: 0xed983a, wireframe: true })
  }

  const key = new THREE.DirectionalLight(0xfff2e4, 2.25)
  key.position.set(-3.5, 5, 4)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -1.1, right: 1.1, bottom: -1.1, top: 1.1, near: 5, far: 10 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.002
  key.shadow.bias = -0.0002
  key.shadow.radius = 3
  const rim = new THREE.DirectionalLight(0xfff7ed, 1.2)
  rim.position.set(1, 2, -4)
  scene.add(pivot, key, rim, new THREE.HemisphereLight(0xe4eeff, 0xead7c4, 0.38))
  scene.environmentIntensity = 0.48
  // WebGL 上下文恢复时要重新生成环境纹理，旧纹理与临时渲染资源分开释放。
  let environment: THREE.WebGLCubeRenderTarget | undefined
  function light() {
    environment?.dispose()
    const room = new RoomEnvironment()
    const pmrem = new THREE.PMREMGenerator(renderer)
    try {
      environment = pmrem.fromScene(room, 0.04)
      scene.environment = environment.texture
    } finally {
      room.dispose()
      pmrem.dispose()
    }
  }

  let disposed = false
  let drag: { id: number, x: number, y: number } | null = null
  let frame = 0
  const observer = new ResizeObserver(resize)
  const touchAction = canvas.style.touchAction
  const events = new AbortController()
  const options = { signal: events.signal }
  function draw() {
    cancelAnimationFrame(frame)
    frame = 0
    if (!disposed) renderer.render(scene, camera)
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (disposed || !w || !h) return
    renderer.setDrawingBufferSize(w, h, Math.min(window.devicePixelRatio || 1, 3, 4096 / Math.max(w, h)))
    camera.aspect = w / h
    const span = Math.max(1.6, 1.97 / camera.aspect)
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span / (2 * camera.position.z)))
    camera.updateProjectionMatrix()
    draw()
  }
  function reset() {
    pivot.rotation.set(Math.atan2(3, Math.hypot(4, 6)), -Math.atan2(4, 6), 0)
    camera.zoom = 1
    resize()
  }
  function zoom(ratio: number) {
    if (!Number.isFinite(ratio) || ratio <= 0) return
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * ratio, 0.35, 4)
    camera.updateProjectionMatrix()
    draw()
  }
  function setMode(mode: keyof typeof modes) {
    if (!Object.hasOwn(modes, mode)) return
    scene.overrideMaterial = modes[mode]
    renderer.shadowMap.enabled = mode !== 'wire'
    draw()
  }
  function exportPng() {
    return new Promise<Blob>((resolve, reject) => {
      if (disposed || renderer.getContext().isContextLost()) throw new Error('WebGL unavailable')
      draw()
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png')
    })
  }
  function dispose() {
    // 初始化失败也走同一条清理路径。中止事件组后再释放指针和 GPU 资源，
    // 以免残留的拖动或 resize 回调继续操作已销毁的 renderer。
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    events.abort()
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    canvas.style.touchAction = touchAction
    for (const mesh of model.children) {
      if (!(mesh instanceof THREE.Mesh)) continue
      mesh.geometry.dispose()
      for (const material of [mesh.material].flat()) material.dispose()
    }
    modes.wire.dispose()
    modes.clay.dispose()
    environment?.dispose()
    key.dispose()
    renderer.dispose()
  }

  try {
    light()
    reset()
    observer.observe(canvas)
    window.addEventListener('resize', resize, options)
    canvas.addEventListener('webglcontextrestored', () => { light(); resize() }, options)
    canvas.style.touchAction = 'none'
    canvas.addEventListener('pointerdown', e => {
      if (drag || e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }, options)
    const turn = new THREE.Quaternion(), rotation = new THREE.Euler()
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== drag?.id) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      rotation.set(dy * 0.009, dx * 0.009, 0)
      pivot.quaternion.premultiply(turn.setFromEuler(rotation)).normalize()
      // 每个事件都累计角度，仅在下一帧重绘一次；停止拖动后不再持续渲染。
      frame ||= requestAnimationFrame(draw)
    }, options)
    canvas.addEventListener('lostpointercapture', e => {
      if (e.pointerId === drag?.id) drag = null
    }, options)
  } catch (error) {
    dispose()
    throw error
  }
  return { reset, zoom, setMode, exportPng, dispose }
}

window.mountCaseDemo = mountCaseDemo
