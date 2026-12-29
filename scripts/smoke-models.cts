import assert = require('node:assert/strict')
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import path = require('node:path')
import type { BufferGeometry } from 'three'

// 测试入口编译为 CommonJS。运行到模型测试时才加载 ESM，与 Three.js 的导出器共用同一份库。
let THREE: typeof import('three')
// 测试模型全部由几何生成，颜色用 sRGB 十六进制标记。绕 Y 轴旋转的截面从下往上排列。
type Part = [geometry: BufferGeometry, color: number]
const lathe = (profile: number[][], segments = 32) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments)

function vase(): Part[] {
  const parts: Part[] = [
    [lathe([[0, 0], [.55, 0], [.58, .1], [.48, .18], [.76, .5], [.9, .93],
      [.89, 1.21], [.75, 1.52], [.41, 1.77], [.35, 1.94], [.36, 2.19], [.47, 2.27],
      [.47, 2.38], [.31, 2.38], [.27, 2.18], [.27, 1.82], [0, 1.7]]), 0xe36339],
    [lathe([[.906, .95], [.897, 1.19]]), 0x603042]
  ]
  for (const [r, y] of [[.55, .11], [.9, .95], [.89, 1.19], [.36, 2.12], [.46, 2.34]]) {
    parts.push([new THREE.TorusGeometry(r, .036, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0), 0xffc96a])
  }
  for (const side of [-1, 1]) {
    parts.push([new THREE.TorusGeometry(.44, .085, 8, 24).scale(.85, 1, 1)
      .translate(side * .73, 1.65, 0).rotateY(.42), 0xc34928])
  }
  return parts
}

function pine(): Part[] {
  const parts: Part[] = [[lathe([[.26, 0], [.19, .8], [.08, 2.6]], 10), 0x9f5833]]
  // 锯齿形枝梢交错排列，最下层伸展最宽。拆开共享顶点后重新计算法线，保留每个折面。
  for (const [i, color] of [0x08765c, 0x0b9963, 0x20b975, 0x6fd673].entries()) {
    const r = 1.05 - i * .17
    const crown = lathe([[0, .05], [r, 0], [r * .61, .48], [0, 1.16]], 18).toNonIndexed()
    const p = crown.getAttribute('position')
    for (let j = 0; j < p.count; j++) {
      const angle = Math.atan2(p.getX(j), p.getZ(j))
      if (p.getY(j) === 0 && Math.cos(9 * angle) > 0) p.setY(j, -.2)
    }
    crown.computeVertexNormals()
    parts.push([crown.rotateY(i * .31).translate(0, .72 + i * .51, 0), color])
  }
  return parts
}

function crystal(): Part[] {
  const parts: Part[] = [[new THREE.DodecahedronGeometry(1).scale(1.2, .36, .94), 0x35477d]]
  // 六棱柱从一块深色晶床向外生长，尖端用浅色切面，在小缩略图中也能区分重叠的晶柱。
  for (const [x, z, r, h, tilt, color] of [
    [0, -.18, .49, 2.95, -.09, 0x2874ff], [-.45, 0, .37, 2.1, .5, 0x00bce4],
    [.47, -.15, .36, 1.84, -.62, 0x5354ee], [.44, .5, .33, 1.68, -.18, 0x049bff],
    [-.28, .59, .27, 1.18, .44, 0x4485f5]
  ]) {
    const cut = h - 1.35 * r
    parts.push([lathe([[.67 * r, 0], [r, .32], [r, cut]], 6).rotateZ(tilt).translate(x, 0, z), color])
    parts.push([lathe([[r, cut], [0, h]], 6).rotateZ(tilt).translate(x, 0, z), 0x77e7ff])
  }
  return parts
}

function star(): Part[] {
  // 外圈倒角，内层由十片斜面汇到中心。正面略朝向默认相机，仍能看到侧边厚度。
  const points = Array.from({ length: 10 }, (_, i) =>
    new THREE.Vector2(Math.sin(i * Math.PI / 5), Math.cos(i * Math.PI / 5)).multiplyScalar(i % 2 ? .48 : 1))
  const rim = new THREE.ExtrudeGeometry(new THREE.Shape(points), {
    depth: .16, bevelSize: .045, bevelThickness: .05, bevelSegments: 2
  })
  const parts: Part[] = [[rim, 0xe27c16]]
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % 10]
    const facet = new THREE.BufferGeometry().setAttribute('position',
      new THREE.Float32BufferAttribute([0, 0, .55, b.x, b.y, .211, a.x, a.y, .211], 3))
    parts.push([facet, i % 2 ? 0xffb518 : 0xffdf50])
  }
  for (const [geometry] of parts) geometry.rotateX(-.22).rotateY(.38)
  return parts
}

/** 无需浏览器 FileReader。GLB 仅包含非索引三角形的位置和线性顶点色，法线由加载器生成。
 * 头和两段数据块均按 4 字节对齐，JSON 用空格补齐，BIN 直接使用 Float32 数组。
 */
function glb(parts: Part[]) {
  const positions: number[] = [], colors: number[] = []
  const bounds = new THREE.Box3(), point = new THREE.Vector3()
  for (const [geometry, hex] of parts) {
    const p = (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position')
    const color = new THREE.Color(hex)
    for (let i = 0; i < p.count; i++) {
      bounds.expandByPoint(point.fromBufferAttribute(p, i))
      positions.push(point.x, point.y, point.z)
      colors.push(color.r, color.g, color.b)
    }
  }
  const bytes = positions.length * 4
  const vector = { componentType: 5126, count: positions.length / 3, type: 'VEC3' }
  const json = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicFactor: .18, roughnessFactor: .35 } }],
    accessors: [{ ...vector, bufferView: 0, min: bounds.min.toArray(), max: bounds.max.toArray() },
      { ...vector, bufferView: 1 }],
    bufferViews: [0, bytes].map(byteOffset => ({ buffer: 0, byteOffset, byteLength: bytes })),
    buffers: [{ byteLength: bytes * 2 }]
  })
  const manifest = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4))
  const words = (...values: number[]) => Buffer.from(new Uint32Array(values).buffer)
  return Buffer.concat([words(0x46546c67, 2, 28 + manifest.length + bytes * 2, manifest.length, 0x4e4f534a),
    manifest, words(bytes * 2, 0x004e4942), Buffer.from(new Float32Array([...positions, ...colors]).buffer)])
}

/** 两个目录使用完全相同的文件名和材质编号，路径匹配错误时会出现明显的颜色错配。 */
async function writeObj(dir: string, parts: Part[]) {
  const { OBJExporter } = await import('three/addons/exporters/OBJExporter.js')
  await mkdir(dir)
  const model = new THREE.Group()
  const materials = parts.map(([geometry, color], i) => {
    const material = new THREE.MeshPhongMaterial({ color })
    material.name = 'paint' + i
    model.add(new THREE.Mesh(geometry, material))
    const rgb = material.color.clone().convertLinearToSRGB().toArray()
    return 'newmtl ' + material.name + '\nKd ' + rgb.join(' ') + '\n'
  })
  await writeFile(path.join(dir, 'Prop.mtl'), materials.join('\n'))
  await writeFile(path.join(dir, 'Prop.obj'), 'mtllib Prop.mtl\n' + new OBJExporter().parse(model))
}

async function makePreviewFolder(out: (name: string) => string): Promise<string> {
  const prefix = out('previews-')
  assert.equal(prefix, path.resolve('.smoke', 'previews-'))
  THREE = await import('three')
  const folder = path.join(await mkdtemp(prefix), 'Models')
  await mkdir(folder)
  await Promise.all([
    writeFile(path.join(folder, 'Crystal.glb'), glb(crystal())),
    writeFile(path.join(folder, 'Star.glb'), glb(star())),
    writeObj(path.join(folder, 'Ceramics'), vase()),
    writeObj(path.join(folder, 'Forest'), pine())
  ])
  return folder
}

export = makePreviewFolder
