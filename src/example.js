import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// A reference object that works offline, including the markings on its nameplate.
export function createExample() {
  const parts = new Map()
  const finish = (color, roughness = 0.45, metalness = 0.06) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const orange = finish(0xf98220)
  const amber = finish(0xff9e2e)
  const recess = finish(0xb74a0e, 0.69)
  const rubber = finish(0x171e26, 0.76)
  const graphite = finish(0x333e4b, 0.5)
  const steel = finish(0xaab6c0, 0.35, 0.48)
  const ivory = finish(0xfff3cf)
  const pair = [-1, 1]
  const up = -Math.PI / 2
  let facing = 0

  // Build each face in its own XY plane, then batch all parts by finish.
  function place(material, geometry, x, y, z, tilt = 0) {
    if (geometry.index) geometry = geometry.toNonIndexed()
    geometry.rotateX(tilt).translate(x, y - 0.274, z).rotateY(facing)
    if (!parts.has(material)) parts.set(material, [])
    parts.get(material).push(geometry)
  }

  function box(material, x, y, z, w, h, d, radius = 0.025) {
    place(material, new RoundedBoxGeometry(w, h, d, 1, radius), x, y, z)
  }

  const trace = points => points.map(([a, b]) => new THREE.Vector2(a, b))
  function profile(material, x, y, z, points, thickness, bevel, tilt, hole) {
    const shape = new THREE.Shape(trace(points))
    if (hole) shape.holes.push(new THREE.Path(trace(hole)))
    const depth = thickness - 2 * bevel
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: !!bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3,
    })
    place(material, geometry.translate(0, 0, -depth / 2), x, y, z, tilt)
  }

  function panel(material, x, y, z, width, height, thickness, cut, bevel, tilt) {
    const a = width / 2 - bevel, b = height / 2 - bevel
    const i = a - cut, j = b - cut
    profile(material, x, y, z, [
      [-i, b], [i, b], [a, j], [a, -j], [i, -b], [-i, -b], [-a, -j], [-a, j],
    ], thickness, bevel, tilt)
  }

  function bolt(x, y, z, radius = 0.055) {
    place(steel, new THREE.CylinderGeometry(radius, radius, 0.025, 12), x, y, z, up)
    place(rubber, new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.01, 6), x, y, z + 0.013 * Math.sign(z), up)
  }

  // Moulded shell, gasket and the rims either side of the lid opening.
  panel(orange, 0, -0.43, 0, 4.50, 2.76, 1.57, 0.24, 0.115, up)
  panel(orange, 0, 0.79, 0, 4.50, 2.76, 0.81, 0.24, 0.135, up)
  panel(rubber, 0, 0.37, 0, 4.58, 2.84, 0.14, 0.27, 0.035, up)
  for (const y of [0.25, 0.49]) {
    panel(orange, 0, y, 0, 4.62, 2.88, 0.13, 0.28, 0.035, up)
  }

  // Upright handle with a real opening and two pinned mounting feet.
  panel(recess, 0, 1.195, 0, 2.24, 0.78, 0.035, 0.12, 0.01, up)
  panel(graphite, 0, 1.215, 0, 2.17, 0.71, 0.055, 0.1, 0.02, up)
  profile(graphite, 0, 1.22, 0, [
    [-0.96, 0], [-0.88, 0.46], [-0.72, 0.62], [0.72, 0.62], [0.88, 0.46], [0.96, 0],
    [0.79, 0], [0.72, 0.33], [0.62, 0.43], [-0.62, 0.43], [-0.72, 0.33], [-0.79, 0],
  ], 0.28, 0.033)
  box(rubber, 0, 1.745, 0, 1.29, 0.29, 0.33, 0.08)
  for (const s of pair) {
    box(rubber, 0.87 * s, 1.32, 0, 0.37, 0.24, 0.54, 0.06)
    for (const side of pair) bolt(0.87 * s, 1.33, 0.27 * side, 0.067)
    panel(orange, 0, 1.202, s * 0.86, 1.89, 0.18, 0.115, 0.035, 0.04, up)
    panel(orange, s * 1.31, 1.205, 0, 0.51, 2.5, 0.18, 0.07, 0.065, up)
    panel(recess, s * 1.31, 1.293, 0, 0.21, 1.98, 0.012, 0.04, 0.004, up)
    panel(orange, s * 1.31, -1.202, 0, 0.51, 2.5, 0.18, 0.07, 0.065, up)
    panel(rubber, s * 1.31, -1.29, 0, 0.24, 2.1, 0.047, 0.04, 0.019, up)
    panel(orange, 0, -1.209, s * 0.80, 1.84, 0.18, 0.115, 0.035, 0.04, up)
  }

  // Protective boots wrap around all eight corners. The back has barrel
  // hinges in place of the front locking levers.
  for (facing of [0, Math.PI]) {
    for (const s of pair) {
      for (const edge of pair) {
        const y = edge * 1.065
        const boot = [
          [1.64, -1.35], [1.73, -1.45], [2.01, -1.45], [2.32, -1.14],
          [2.32, -0.86], [2.22, -0.77], [2.04, -0.77], [1.64, -1.17],
        ]
        profile(graphite, 0, y, 0, boot.map(([x, z]) => [s * x, z]), 0.48, 0.046, up)
        bolt(s * 1.87, y, 1.498)
        box(rubber, s * 1.88, edge * 1.306, 1.25, 0.39, 0.071, 0.29, 0.03)
      }
      const x = s * 1.31
      box(orange, x, -0.45, 1.386, 0.52, 1.44, 0.18, 0.08)
      box(orange, x, 0.82, 1.383, 0.52, 0.69, 0.18, 0.08)
      box(recess, x, -0.66, 1.475, 0.21, 0.68, 0.018)
      box(rubber, x, 0.395, 1.49, 0.48, 1.04, 0.15, 0.055)
      if (!facing) {
        box(steel, x, 0.60, 1.566, 0.32, 0.43, 0.078)
        box(graphite, x, 0.30, 1.609, 0.39, 0.63, 0.14, 0.055)
        box(rubber, x, 0.33, 1.68, 0.275, 0.31, 0.028)
        box(amber, x, 0.30, 1.703, 0.22, 0.13, 0.055)
        box(steel, x, 0.73, 1.613, 0.415, 0.102, 0.104, 0.042)
        box(steel, x, 0.095, 1.678, 0.27, 0.048, 0.027)
      } else {
        box(graphite, x, 0.37, 1.555, 0.49, 0.24, 0.25, 0.08)
        bolt(x, 0.73, 1.565)
        bolt(x, 0.06, 1.565)
      }
    }
  }

  // Rear pressure valve.
  facing = Math.PI
  place(rubber, new THREE.CylinderGeometry(0.25, 0.25, 0.074, 32), 0, -0.36, 1.392, up)
  place(graphite, new THREE.CylinderGeometry(0.207, 0.207, 0.094, 12), 0, -0.36, 1.444, up)
  place(rubber, new THREE.CylinderGeometry(0.145, 0.145, 0.055, 24), 0, -0.36, 1.49, up)
  for (const offset of [-0.06, 0, 0.06]) box(graphite, 0, offset - 0.36, 1.52, 0.212, 0.023, 0.03)

  // Recessed side grips.
  for (facing of [up, -up]) {
    panel(recess, 0, -0.31, 2.25, 1.69, 0.94, 0.089, 0.13, 0.035)
    panel(graphite, 0, -0.31, 2.3, 1.61, 0.86, 0.085, 0.11, 0.03)
    panel(rubber, 0, -0.31, 2.345, 1.31, 0.56, 0.027, 0.09, 0.01)
    for (const s of pair) {
      box(graphite, s * 0.581, -0.28, 2.389, 0.18, 0.51, 0.17, 0.057)
      bolt(s * 0.581, -0.14, 2.473)
      bolt(s * 0.99, 1.065, 2.367)
      bolt(s * 0.99, -1.065, 2.367)
    }
    box(graphite, 0, -0.503, 2.409, 1.29, 0.173, 0.176, 0.055)
    for (const x of [-0.24, 0, 0.24]) {
      profile(ivory, x, 0.819, 2.251, [
        [-0.148, -0.13], [-0.003, -0.13], [0.148, 0.13], [0.003, 0.13],
      ], 0.012, 0)
    }
  }

  // Folded mountain emblem and stencil cut from flat shapes.
  facing = 0
  panel(recess, 0, -0.40, 1.381, 1.75, 0.84, 0.085, 0.12, 0.037)
  panel(rubber, 0, -0.40, 1.419, 1.68, 0.77, 0.066, 0.11, 0.027)
  panel(graphite, 0, -0.40, 1.451, 1.58, 0.67, 0.022, 0.1, 0.008)
  const scale = points => points.map(([a, b]) => [a / 25, b / 25])
  const stamp = (color, x, points, hole) =>
    profile(color, x, -0.40, 1.463, scale(points), 0.008, 0, 0, hole && scale(hole))
  stamp(amber, -0.695, [[0, -5], [6, 6], [9, 0.5], [6.5, 0.5], [3.5, -5]])
  stamp(ivory, -0.695, [[5, -5], [7, -1], [10, -1], [11, 1], [14, -5]])
  stamp(ivory, -0.025, [
    [0, -3], [0, 4], [4, 4], [5, 3], [5, 1], [4, 0], [5, -3], [3.5, -3], [2.5, 0], [1.5, 0], [1.5, -3],
  ], [[1.5, 1.4], [3.5, 1.4], [3.5, 2.6], [1.5, 2.6]])
  stamp(ivory, 0.22, [
    [0, -3], [0, 4], [4, 4], [4, 2.6], [1.5, 2.6], [1.5, 1], [3.5, 1], [3.5, -0.4], [1.5, -0.4], [1.5, -3],
  ])
  stamp(ivory, 0.445, [
    [0, -3], [0, -1.5], [1.5, -1.5], [1.5, 2], [0, 1.4], [0, 3], [2, 4], [3, 4], [3, -1.5], [4.5, -1.5], [4.5, -3],
  ])

  const model = new THREE.Group()
  for (const [material, geometries] of parts) {
    model.add(new THREE.Mesh(mergeGeometries(geometries), material))
  }
  return model
}
