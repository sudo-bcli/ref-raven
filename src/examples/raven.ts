import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type XYZ = [number, number, number]
type Material = THREE.MeshStandardMaterial
const vec = (...p: XYZ) => new THREE.Vector3(...p)
const finish = (color: number, roughness = 0.56, metalness = 0.08) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness })

/**
 * 一只站在岩石上的渡鸦。局部坐标朝 -X，Y 为高度，两侧翅膀沿 Z 镜像。
 * 身体和喙使用连续截面，飞羽各有弧度和厚度。从背面、顶视图或白模模式
 * 观察时仍能看到相同的结构，模型不依赖外部贴图或面向相机的平面。
 */
export function createRaven() {
  const ink = finish(0x101622)
  const midnight = finish(0x1a253a, 0.47)
  const throat = finish(0x24354a, 0.51)
  const wings = [finish(0x243955, 0.38), finish(0x20304e, 0.43), finish(0x2d4860, 0.39)]
  const sheen = finish(0x386075, 0.4)
  const beak = finish(0x252b35, 0.39)
  const legs = finish(0x48424a, 0.69)
  const talon = finish(0x1d1b24, 0.36)
  const pupil = finish(0x07090e, 0.16)
  const gold = finish(0xf6a327, 0.31, 0.32)
  const glint = finish(0xfff1cf, 0.2)
  const parts = new Map<Material, THREE.BufferGeometry[]>()

  function add(material: Material, geometry: THREE.BufferGeometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    const group = parts.get(material) ?? []
    group.push(g)
    parts.set(material, group)
  }

  function oval(material: Material, center: XYZ, radii: XYZ, tilt = 0) {
    add(material, new THREE.SphereGeometry(1, 24, 16).scale(...radii).rotateZ(tilt).translate(...center))
  }

  /** 以一圈采样点为单位连接相邻截面。接缝处复用顶点，使插值法线跨过接缝连续。 */
  function loft(material: Material, rows: number, sides: number,
    point: (t: number, cos: number, sin: number) => THREE.Vector3) {
    const vertices: THREE.Vector3[] = []
    const indices: number[] = []
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < sides; j++) {
        const a = 2 * Math.PI * j / sides
        vertices.push(point(i / rows, Math.cos(a), Math.sin(a)))
        if (i === rows) continue
        const k = i * sides + j, next = i * sides + (j + 1) % sides
        indices.push(k, next, k + sides, next, next + sides, k + sides)
      }
    }
    const g = new THREE.BufferGeometry().setFromPoints(vertices)
    g.setIndex(indices)
    g.computeVertexNormals()
    add(material, g)
  }

  // 从腹部向头顶推进，逐渐把横截面中心移向胸前，形成站立姿态与后颈的过渡。
  // 每行分别为中心 X、高度、前后半径、左右半径。
  const body = [
    [.4,-.56,0,0], [.34,-.49,.45,.33], [.27,-.33,.7,.5],
    [.12,-.05,.86,.62], [.02,.26,.88,.67], [-.08,.51,.86,.66],
    [-.21,.77,.78,.58], [-.39,1,.61,.51], [-.53,1.28,.58,.505],
    [-.58,1.51,.54,.46], [-.58,1.71,.4,.37], [-.55,1.82,.22,.22], [-.53,1.86,0,0],
  ]
  const spine = new THREE.CatmullRomCurve3(body.map(([x,y]) => vec(x,y,0)))
  const shape = new THREE.CatmullRomCurve3(body.map(([,y,w,d]) => vec(w,y,d)))
  loft(midnight, 48, 44, (t,c,s) => {
    const {x,y} = spine.getPoint(t)
    const r = shape.getPoint(t)
    return vec(x + c * r.x, y, -s * r.z)
  })

  // 每片羽的两端收尖，中段拱起。指定羽面朝向，叉乘求局部宽度向量，
  // 让同一段算法也能用于水平尾羽、垂直翼面和下颌处的小羽片。
  function feather(material: Material, start: XYZ, end: XYZ, width: number, depth: number,
    normal: XYZ, bow = 0.05) {
    const a = vec(...start), b = vec(...end)
    const axis = b.clone().sub(a).normalize()
    const u = vec(...normal).cross(axis).normalize()
    const v = axis.clone().cross(u)
    loft(material, 12, 10, (t,c,s) => {
      const f = Math.sin(Math.PI * t)
      const taper = Math.pow(f, .62) * (1.25 - .54 * t)
      return a.clone().lerp(b, t).addScaledVector(u, width * taper * c)
        .addScaledVector(v, bow * f + depth * taper * s)
    })
  }

  // 分开的上下喙，口缝沿弧线收至略向下弯的喙尖。截面中线以下只留很薄的边。
  for (const jaw of [1,-1]) {
    loft(jaw === 1 ? beak : ink, 28, 24, (t,c,s) => {
      const along = t * (jaw === 1 ? 1 : .928)
      const taper = Math.pow(1 - t, .62) * Math.min(1, 11*t)
      const line = 1.251 - .041 * along - .176 * along ** 5
      const height = jaw === 1 ? .275 + .055 * Math.sin(t * Math.PI) : .159
      return vec(-.905 - .994 * along, line + .012 * jaw + s * taper * (s * jaw > 0 ? height : .012),
        .266 * c * taper)
    })
  }

  // 逐节弯曲的趾爪，末端从脚趾的粗细过渡到尖端。
  function curved(material: Material, points: XYZ[], radius: number, taper = .2) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => vec(...p)))
    const frames = curve.computeFrenetFrames(14, false)
    loft(material, 14, 9, (t,c,s) => {
      const k = Math.round(t * 14)
      const r = radius * (1 - taper*t) * Math.min(1, 14*t, 14*(1-t))
      return curve.getPointAt(t).addScaledVector(frames.normals[k], r*c).addScaledVector(frames.binormals[k], r*s)
    })
  }

  // 渡鸦的长尾呈楔形，中央尾羽比外缘长。
  for (let i = -4; i <= 4; i++) {
    feather(i % 2 ? ink : midnight, [.26,.2,i*.052], [1.99 - Math.abs(i)*.082,-.92 + Math.abs(i)*.045,i*.108],
      .108,.038,[0,1,0],.12)
  }
  for (const side of [1,-1]) {
    const z = (depth: number) => depth * side
    const out: XYZ = [0,0,side]
    // 眼窝、虹膜与高光均为独立实体，两侧都可以观察到眉弓和鼻孔。
    oval(ink, [-.804,1.425,z(.423)], [.201,.16,.062], -.15)
    oval(gold, [-.828,1.408,z(.474)], [.098,.096,.043])
    oval(pupil, [-.842,1.409,z(.498)], [.073,.073,.037])
    oval(glint, [-.867,1.444,z(.531)], [.02,.02,.012])
    feather(throat, [-1.057,1.513,z(.292)], [-.414,1.554,z(.45)], .055,.028,out,.084)
    oval(ink, [-1.289,1.354,z(.181)], [.061,.023,.016], -.1)
    // 咽喉和后颈的尖羽与轮廓相交，保留深浅相间的层次。
    for (let i = 0; i < 5; i++) {
      const x = -.97 + i*.085
      feather(i % 2 ? throat : midnight, [x,1.23,z(.24+i*.062)],
        [x-.06, .52 + i*.052, z(.21+i*.085)], .092,.039,[-.46,0,side],.062)
      feather(i % 2 ? midnight : throat, [-.45,1.55-i*.105,z(.355+i*.02)],
        [.124+i*.096,1.076-i*.078,z(.205+i*.039)],.096,.043,out,.069)
    }
    // 翼尖飞羽先画，覆羽逐层向上覆盖根部。越靠翼尖，羽片越长、越贴近尾部。
    oval(ink, [.126,.27,z(.509)], [.765,.46,.202], -.47)
    for (let i=0; i<6; i++) {
      feather(i%2 ? ink : midnight, [-.04,.65-i*.12,z(.56)],
        [1.76-i*.15,-.68-i*.007,z(.224+i*.078)], .15,.065,out,.091)
    }
    for (let i=0; i<6; i++) {
      feather(wings[i%2], [-.332,.68-i*.096,z(.545)],
        [1.269-i*.158,-.149-i*.071,z(.433+i*.06)], .15,.068,out,.12)
    }
    for (let i=0; i<5; i++) {
      feather(wings[(i+2)%3], [-.447,.696-i*.095,z(.545)],
        [.846-i*.148,.285-i*.119,z(.52+i*.055)], .142,.058,out,.138)
    }
    feather(sheen, [-.4,.695,z(.53)], [.457,.528,z(.638)], .084,.039,out,.089)
    feather(wings[0],[-.49,.57,z(.489)],[.065,.116,z(.737)], .195,.09,out,.104)

    // 跗跖和脚趾向前错开，三趾向前一趾向后。近侧脚有一枚铜色足环。
    const d = z(.238), x = side === 1 ? .09 : -.09
    oval(midnight, [x+.103,-.343,d],[.252,.317,.216],.29)
    curved(legs, [[x+.14,-.411,d],[x+.103,-.662,d],[x,-.906,d]],.069)
    oval(legs,[x,-.887,d],[.102,.069,.076])
    if (side === 1) {
      const band = new THREE.CylinderGeometry(.077,.08,.104,18)
      add(gold, band.rotateZ(-.34).translate(x+.086,-.688,d))
    }
    for (const i of [-1,0,1]) {
      const tx = x-.446+.079*Math.abs(i), tz = d+i*.125
      curved(legs, [[x+.033,-.897,d],[x-.135,-.852,d+i*.07],[tx,-.937,tz]],.043)
      curved(talon, [[tx+.07,-.901,tz],[tx-.018,-.936,tz],[tx-.059,-1.035,tz]],.03,.88)
    }
    curved(legs,[[x-.017,-.896,d],[x+.123,-.876,d],[x+.256,-.961,d]],.043,.66)
  }

  // 不规则的低多边形玄武岩底座。顶面水平便于趾爪落地，边缘用错位的折面。
  const rock = finish(0x504b4b,.94)
  const rim = finish(0x73685e,.93)
  const outline = [[-.96,.14],[-.77,.52],[-.305,.689],[.4,.562],[.896,.257],
    [.962,-.116],[.691,-.548],[.01,-.671],[-.727,-.466]]
  const tiers = [[.72,-1.484],[.94,-1.344],[1,-1.154],[.822,-.935]]
  function rockPoint(layer: number, i: number) {
    const [x,z] = outline[i%outline.length], [s,y] = tiers[layer]
    const warp = layer === 1 || layer === 2 ? .044*Math.sin(27*i+layer) : 0
    return vec(x*s-.04+warp,y+warp,z*s)
  }
  const faces: THREE.Vector3[] = [], top: THREE.Vector3[] = []
  for (let i=0; i<outline.length; i++) {
    const j = (i+1)%outline.length
    top.push(rockPoint(3,i),rockPoint(3,j),vec(0,-.935,0))
    faces.push(rockPoint(0,j),rockPoint(0,i),vec(0,-1.484,0))
    for (let l=0; l<3; l++) {
      const a=rockPoint(l,i), b=rockPoint(l,j), c=rockPoint(l+1,i), d=rockPoint(l+1,j)
      faces.push(a,b,c,c,b,d)
    }
  }
  add(rock, new THREE.BufferGeometry().setFromPoints(faces))
  add(rim, new THREE.BufferGeometry().setFromPoints(top))
  const model = new THREE.Group()
  for (const [material, group] of parts) model.add(new THREE.Mesh(mergeGeometries(group),material))
  model.rotation.set(.115,.41,0)
  return model
}
