import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, Vector3 } from 'three'
import { createExample } from '../src/example.ts'
import { createRaven } from '../src/examples/raven.ts'
import { createSpear } from '../src/examples/spear.ts'
import { disposeObject } from '../src/viewer.ts'

// 这里不创建 WebGL 上下文，只验证程序化几何，实际投影效果由桌面集成测试截图检查。
for (const [name, create] of Object.entries({ case: createExample, raven: createRaven, spear: createSpear })) {
  test(name + ' 有三维体积、有效法线和可释放的网格', () => {
    const model = create()
    const size = new Box3().setFromObject(model).getSize(new Vector3())
    assert.ok(size.toArray().every(n => Number.isFinite(n) && n > 0))
    const meshes = new Set<Mesh['geometry']>()
    let disposed = 0
    model.traverse(node => {
      if (!(node instanceof Mesh) || meshes.has(node.geometry)) return
      meshes.add(node.geometry)
      node.geometry.addEventListener('dispose', () => disposed++)
      const { position, normal } = node.geometry.attributes
      assert.ok(position.count >= 3 && position.count === normal.count)
      assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
    })
    assert.ok(meshes.size > 0)
    disposeObject(model)
    assert.equal(disposed, meshes.size)
  })
}
