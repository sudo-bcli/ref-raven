import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Finish = THREE.MeshStandardMaterial
type Profile = [height: number, radius: number][]
type Point = [number, number, number]

/** 沿局部 +Y 制作投矛，+Z 为正面。所有细节均由几何或顶点色生成，
 * 同一构图在悬浮窗、静态预览和重新打开的工程中能得到一致的木纹和褶皱。
 */
export function createSpear(): THREE.Group {
  const parts = new Map<Finish, THREE.BufferGeometry[]>()
  const surface = (color: number, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const steel = surface(0xa8becf, 0.30, 0.65)
  const polish = surface(0xe6f3ff, 0.22, 0.68)
  const blueSteel = surface(0x37485a, 0.43, 0.56)
  const groove = surface(0x18232d, 0.5, 0.34)
  const bronze = surface(0xbb6129, 0.39, 0.63)
  const gold = surface(0xf6b957, 0.32, 0.64)
  const leather = surface(0x693326, 0.78)
  const seam = surface(0x281910, 0.84)
  const knot = surface(0xb51624, 0.83)
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 })
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88 })

  // 所有零件共用同一坐标系。按材质合批前统一顶点属性，省去大量独立的环、铆钉绘制调用。
  function add(material: Finish, geometry: THREE.BufferGeometry) {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    mesh.deleteAttribute('uv')
    if (!mesh.hasAttribute('normal')) mesh.computeVertexNormals()
    const group = parts.get(material)
    if (group) group.push(mesh)
    else parts.set(material, [mesh])
  }

  function turn(material: Finish, profile: Profile) {
    add(material, new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 40))
  }

  function band(material: Finish, y: number, r: number, width: number) {
    const h = width * 0.5, bevel = Math.min(h * 0.5, 0.022)
    turn(material, [[y-h, r-0.055], [y-h, r-bevel], [y-h+bevel, r],
      [y+h-bevel, r], [y+h, r-bevel], [y+h, r-0.055]])
  }

  function studs(y: number, radius: number) {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4
      add(gold, new THREE.SphereGeometry(0.033, 10, 6)
        .scale(1, 1, 0.55).translate(0, y, radius).rotateY(angle))
    }
  }

  // 木杆从尾端向前略收细。按极角生成木纹，纹路沿杆长缓慢弯曲，
  // 角频率均为整数，所以圆柱贴合处也能无缝衔接。
  const shaft = new THREE.CylinderGeometry(0.134, 0.157, 6.4, 84, 52).translate(0, 3.73, 0)
  const positions = shaft.getAttribute('position')
  const grain: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i)
    const angle = Math.atan2(positions.getX(i), positions.getZ(i)) + 0.045 * Math.sin(2.4 * y)
    const tone = 0.57 + 0.22 * Math.sin(13 * angle + y) + 0.12 * Math.sin(29 * angle - y) + 0.09 * Math.sin(5 * angle)
    grain.push(...new THREE.Color(0x54220f).lerp(new THREE.Color(0xd6853a), tone).toArray())
  }
  shaft.setAttribute('color', new THREE.Float32BufferAttribute(grain, 3))
  add(wood, shaft)

  // 矛鐏、握柄两端的铜箍和前部套筒。深色金属衬底让亮边在白色背景上依旧清晰。
  turn(blueSteel, [[0, 0.004], [0.43, 0.163], [0.48, 0.19], [0.89, 0.18], [0.95, 0.15]])
  band(bronze, 0.50, 0.21, 0.12)
  band(gold, 0.59, 0.202, 0.038)
  studs(0.72, 0.186)
  band(bronze, 0.91, 0.199, 0.11)
  band(gold, 1.025, 0.167, 0.038)
  turn(seam, [[1.91, 0.18], [4.49, 0.18]])
  for (const y of [1.95, 4.45]) {
    band(blueSteel, y, 0.215, 0.25)
    band(bronze, y, 0.222, 0.128)
    for (const side of [-1, 1]) band(gold, y + side * 0.088, 0.221, 0.033)
    studs(y, 0.222)
  }
  turn(blueSteel, [[6.1, 0.14], [6.18, 0.173], [6.96, 0.196], [7.24, 0.22], [7.54, 0.162]])
  band(gold, 6.01, 0.152, 0.043)
  band(bronze, 6.19, 0.208, 0.137)
  band(gold, 6.31, 0.188, 0.049)
  band(bronze, 6.92, 0.227, 0.13)
  studs(7.08, 0.21)
  band(gold, 7.22, 0.24, 0.065)
  band(bronze, 7.31, 0.252, 0.118)
  band(gold, 7.394, 0.232, 0.043)

  // 带状网格在纵向和横向共享顶点，法线随曲面连续变化。
  // 皮条以每圈固定的螺距缠绕，凹下的两侧与深色内衬形成真实的接缝。
  function strip(material: Finish, rows: number, cols: number,
    sample: (u: number, v: number) => [THREE.Vector3, THREE.Color?]) {
    const points: number[] = [], colors: number[] = [], indices: number[] = []
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const [p, color] = sample(i / rows, j / cols)
        points.push(...p.toArray())
        if (color) colors.push(...color.toArray())
        if (i === rows || j === cols) continue
        const a = i * (cols + 1) + j, b = a + cols + 1
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    if (colors.length) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    add(material, geometry)
  }

  strip(leather, 12 * 32, 8, (u, v) => {
    const angle = 24 * Math.PI * u
    const r = 0.181 + 0.023 * Math.sin(Math.PI * v) ** 0.32
    return [new THREE.Vector3(r * Math.sin(angle), 1.96 + 2.3 * u + 0.183 * v, r * Math.cos(angle))]
  })

  // 叶形矛头由对称截面放样。各折面独立计算法线，保留中脊、血槽和刃口之间的明暗转折。
  // 同时镜像左右与前后两面，镜像奇数次时反转绕序，背面也可独立观察。
  const sections: Point[] = [
    [7.33, 0.156, 0.164], [7.67, 0.456, 0.178], [7.94, 0.615, 0.186],
    [8.33, 0.687, 0.177], [8.93, 0.594, 0.152], [9.75, 0.352, 0.099], [10.82, 0, 0]
  ]
  const ridges = [[0, 1], [0.12, 0.84], [0.19, 0.49], [0.25, 0.6], [0.80, 0.31], [1, 0]]
  const faces = [polish, blueSteel, groove, steel, polish]
  for (const side of [-1, 1]) for (const face of [-1, 1]) {
    const point = (i: number, j: number): Point => {
      const [y, radius, depth] = sections[i]
      const [x, z] = ridges[j]
      return [side * x * radius, y, face * z * depth]
    }
    for (const [j, material] of faces.entries()) {
      const vertices: number[] = []
      for (let i = 0; i < sections.length - 1; i++) {
        const a = point(i, j), b = point(i, j + 1), c = point(i + 1, j + 1), d = point(i + 1, j)
        const reverse = side !== face
        vertices.push(...a, ...(reverse ? c : b), ...(reverse ? b : c))
        if (i < sections.length - 2) vertices.push(...a, ...(reverse ? d : c), ...(reverse ? c : d))
      }
      add(material, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)))
    }
    // 黄铜镶条沿刃根收束，四面均有实物厚度。
    const inlay = new THREE.CatmullRomCurve3([0, 1, 2, 3].map(i => new THREE.Vector3(...point(i, 3))))
    add(gold, new THREE.TubeGeometry(inlay, 18, 0.013, 6, false))
  }

  // 两条飘带各沿一条空间曲线展开。以切线为轴扭转横截面，再加细褶和燕尾缺口，
  // 让侧视图也能看到布料在深度方向的起伏。金色织边与布料共享顶点，不会闪烁。
  function ribbon(path: Point[], width: number, red: number) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)))
    strip(cloth, 62, 20, (u, v) => {
      const tangent = curve.getTangentAt(u)
      const across = new THREE.Vector3(-tangent.y, tangent.x, 0).normalize()
        .applyAxisAngle(tangent, 0.78 * Math.sin(u * 8 + 0.25))
      const normal = tangent.clone().cross(across)
      const x = v * 2 - 1
      const spread = width * (0.32 + 0.68 * Math.min(u * 5, 1))
      const p = curve.getPointAt(u)
        .addScaledVector(across, spread * x)
        .addScaledVector(normal, spread * 0.16 * Math.sin(7 * x + 4 * u))
        .addScaledVector(tangent, -0.95 * width * (1 - Math.abs(x)) * Math.max(0, (u - 0.82) / 0.18))
      return [p, new THREE.Color(Math.abs(Math.abs(x) - 0.9) < 0.01 ? 0xffbc63 : red)]
    })
  }
  ribbon([[0.16, 6.6, 0.03], [0.65, 6.51, 0.29], [1.06, 6.15, 0.39],
    [1.23, 5.45, 0.12], [1.78, 5.11, -0.15], [2.39, 4.63, 0.14]], 0.246, 0xe02731)
  ribbon([[0.16, 6.6, 0], [0.59, 6.14, -0.16], [0.65, 5.54, -0.25],
    [0.97, 4.96, -0.13], [0.85, 4.41, 0.11]], 0.173, 0xb21628)
  for (const side of [-1, 1]) {
    add(knot, new THREE.TorusGeometry(0.199, 0.078, 12, 36)
      .rotateX(Math.PI / 2).rotateZ(side * 0.21).translate(0, 6.61 + side * 0.068, 0))
  }
  add(knot, new THREE.SphereGeometry(0.164, 24, 14).scale(1, 1.16, 0.94).translate(0.24, 6.6, 0.06))

  const model = new THREE.Group()
  for (const [material, geometries] of parts) model.add(new THREE.Mesh(mergeGeometries(geometries), material))
  // 默认正面呈左下到右上的斜线，给两条红色飘带留出下垂空间。
  model.rotation.z = -0.91
  return model
}
