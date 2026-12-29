import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Group, Quaternion, Vector3, type Object3D } from 'three'
import { createSpear } from '../src/examples/spear.ts'
import { ShowcaseScene } from '../src/showcase/scene.ts'
import { formats, frameSize, orient } from '../src/showcase/turntable.ts'
import { saveExport } from '../src/showcase/export.ts'
import { defaultShortcuts } from '../shared/shortcuts.ts'
import { readPreferences } from '../shared/preferences.ts'

test('展示输出的宽高均为偶数，正方、横屏、竖屏保持选定的长边', () => {
  for (const {sizes} of Object.values(formats)) {
    for (const size of sizes) {
      assert.deepEqual(frameSize('square', size), {width:size, height:size})
      const {width, height} = frameSize('wide', size)
      assert.equal(width, size)
      assert.ok(Math.abs(width * 9 / 16 - height) <= 1)
      assert.ok(width % 2 === 0 && height % 2 === 0)
      assert.deepEqual(frameSize('tall', size), {width:height, height:width})
    }
  }
})

test('带俯仰和滚转的模型保持自身转轴，相邻帧及循环接缝的角度差相等', () => {
  const start = new Quaternion().setFromEuler(new Euler(0.2, -0.6, 0.9))
  const axis = new Vector3(0, 1, 0).applyQuaternion(start)
  for (const count of [36,90,180,360]) {
    for (const d of [-1, 1]) {
      let prev = start
      for (let i = 1; i <= count; i++) {
        const current = orient(new Quaternion(), start, (i % count) * d / count)
        assert.ok(Math.abs(current.angleTo(prev) - 2 * Math.PI/count) < 1e-10)
        assert.ok(new Vector3(0,1,0).applyQuaternion(current).distanceTo(axis) < 1e-10)
        prev = current
      }
    }
  }
  const a = orient(new Quaternion(),start,.25)
  const b = orient(new Quaternion(),start,-.25)
  assert.ok(Math.abs(a.angleTo(b) - Math.PI) < 1e-10)
})

test('三条局部轴的正反转与随机取帧一致，未指定轴仍绕 Y 转动', () => {
  const start = new Quaternion().setFromEuler(new Euler(0.6, 0.3, -0.9))
  const target = new Quaternion()
  for (const axis of ['x', 'y', 'z'] as const) {
    const local = new Vector3()
    local[axis] = 1
    const world = local.clone().applyQuaternion(start)
    for (const fraction of [0.25, -0.5, 0.125, -0.25, 0]) {
      // 先将测试点摆到初始姿态，再围绕对应的世界轴旋转，独立校验四元数乘法顺序。
      const point = new Vector3(1, 2, 3)
      const expected = point.clone().applyQuaternion(start).applyAxisAngle(world, fraction * Math.PI * 2)
      orient(target, start, fraction, axis)
      assert.ok(point.applyQuaternion(target).distanceTo(expected) < 1e-10)
      if (axis === 'y') assert.ok(orient(new Quaternion(), start, fraction).equals(target))
    }
  }
})

test('长矛改绕杆中点旋转，初始几何保持不变，旋转环使用父级变换后的世界朝向', () => {
  const model = createSpear(), pivot = new Group(), norm = new Group()
  pivot.add(norm)
  norm.add(model)
  pivot.rotation.set(0.23, -0.42, 0.36)
  norm.position.set(-0.7, -0.6, 0.05)
  norm.scale.setScalar(0.19)
  const center = model.localToWorld(new Vector3(0, 5.41, 0))
  const initial = model.quaternion.clone()
  const original = model.children.map(part => part.getWorldPosition(new Vector3()))

  // 只替代 WebGL 视图和屏幕投影，保留实际的模型层级、旋转节点选择及坐标变换。
  let projected: Object3D | undefined
  const viewer = {
    pivot, asset: { sample: 'spear' as string | undefined, object: model },
    projectOrigin(node: Object3D) { projected = node; return {x: 0.33, y: 0.61} },
    draw() {}
  }
  const scene: ShowcaseScene = Object.create(ShowcaseScene.prototype)
  Object.assign(scene, {viewer, start: new Quaternion(), builtInPose: new Quaternion()})
  scene.setOrigin(true)
  scene.setOrigin()
  scene.setOrigin(true)
  model.children.forEach((part, i) => {
    assert.ok(part.getWorldPosition(new Vector3()).distanceTo(original[i]) < 1e-10)
  })
  assert.equal(scene.rotationTarget, model.quaternion)
  for (const axis of ['x', 'z'] as const) {
    scene.axis = axis
    scene.draw(0.25)
    assert.ok(model.quaternion.angleTo(orient(new Quaternion(), initial, 0.25, axis)) < 1e-7)
    assert.ok(model.getWorldPosition(new Vector3()).distanceTo(center) < 1e-10)
    const {x, y, orientation} = scene.rotationFrame()
    assert.equal(projected, model)
    assert.deepEqual({x, y}, {x: 0.33, y: 0.61})
    assert.ok(orientation.angleTo(pivot.quaternion.clone().multiply(model.quaternion)) < 1e-7)
  }
  // 导入文件采用统一居中的 pivot，避免因文件自身的建模原点过远而偏离画面。
  viewer.asset.sample = undefined
  assert.equal(scene.rotationTarget, pivot.quaternion)
  assert.ok(scene.rotationFrame().orientation.angleTo(pivot.quaternion) < 1e-7)
  assert.equal(projected, pivot)
})

const source = (signal = new AbortController().signal) => ({
  width: 480, height: 480, frames: 90, fps: 15, signal,
  draw: () => { throw new Error('dummy') }, progress() {}
})

test('动画先选目标再编码，按 IPC 上限分块，确认写入后提交', async () => {
  const log: (string | number)[] = []
  const saved = await saveExport('mp4', source(), async movie => {
    log.push('encode')
    await movie.write(new Uint8Array(4 * 1024 * 1024 + 100))
  }, async (action, data) => {
    log.push(data?.byteLength ?? action)
    return true
  })
  assert.ok(saved)
  assert.deepEqual(log, ['mp4', 'encode', 4 * 1024 * 1024, 100, 'finish'])
  assert.equal(await saveExport('gif', source(), async () => assert.fail(), async () => false), false)
})

test('取消、编码和保存失败均回滚，未取得事务时不取消其他保存', async () => {
  for (const failure of ['stop','encode','append','finish','gif']) {
    const controller = new AbortController()
    const log: string[] = []
    await assert.rejects(saveExport('gif', source(controller.signal), async movie => {
      if (failure === 'encode') throw Error(failure)
      await movie.write(new Uint8Array(32))
      if (failure === 'stop') controller.abort()
    }, async action => {
      log.push(action)
      if (action === failure) throw Error(action)
      return true
    }))
    assert.equal(log.at(-1), failure === 'gif' ? 'gif' : 'cancel')
    assert.equal(log.includes('finish'), failure === 'finish')
  }
})

test('旧配置、损坏的快捷键及重启后的改键均保留语言和操作方式', () => {
  const prefs = { language:'ru', navigation:'maya' }
  const shortcuts = { ...defaultShortcuts, assets:'Ctrl+Shift+A' }
  assert.deepEqual(readPreferences({...prefs,shortcuts}, []), {...prefs,shortcuts})
  assert.deepEqual(readPreferences({...prefs,shortcuts:{...shortcuts,assets:'S'}}, []),prefs)
  assert.deepEqual(readPreferences(prefs, []),prefs)
})
