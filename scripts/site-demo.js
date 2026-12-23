import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createExample } from '../src/example.js'

window.mountCaseDemo = function mountCaseDemo(canvas) {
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
  // Centre the body under the handle so rotating it doesn't swing the case around.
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
  let environment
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
  let drag, frame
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
  function zoom(ratio) {
    if (!Number.isFinite(ratio) || ratio <= 0) return
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * ratio, 0.35, 4)
    camera.updateProjectionMatrix()
    draw()
  }
  function setMode(mode) {
    if (!Object.hasOwn(modes, mode)) return
    scene.overrideMaterial = modes[mode]
    renderer.shadowMap.enabled = mode !== 'wire'
    draw()
  }
  function exportPng() {
    return new Promise((resolve, reject) => {
      if (disposed || renderer.getContext().isContextLost()) throw new Error('WebGL unavailable')
      draw()
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png')
    })
  }
  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    events.abort()
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    canvas.style.touchAction = touchAction
    for (const mesh of model.children) {
      mesh.geometry.dispose()
      mesh.material.dispose()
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
