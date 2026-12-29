import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 } from 'three'
import { rotationPose } from '../src/rotation-pose.ts'

test('旋转预览从同一起点换轴，Esc 精确恢复初始四元数', () => {
  const pose = new Quaternion().setFromEuler(new Euler(0.4, -0.1, 1.3))
  const start = pose.clone()
  const edit = rotationPose(pose, pose)
  edit.apply('x', false, 9)
  edit.apply('x', false, 90)
  edit.apply('z', false, -22.5)
  const expected = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 8).multiply(start)
  assert.ok(pose.angleTo(expected) < 1e-7)
  edit.restore()
  assert.deepEqual(pose.toArray(), start.toArray())
})

test('展示模式的父级已旋转时，世界轴和模型局部轴分别作用在完整姿态的左侧和右侧', () => {
  const parent = new Quaternion().setFromEuler(new Euler(-0.4, 0.7, 0.2))
  const model = new Quaternion().setFromEuler(new Euler(0.115, 0.41, 0))
  const initial = parent.clone().multiply(model)
  const delta = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
  const edit = rotationPose(model, initial, parent)
  edit.apply('y', false, 90)
  const world = parent.clone().multiply(model)
  assert.ok(world.angleTo(delta.clone().multiply(initial)) < 1e-7)
  edit.apply('y', true, 90)
  const local = parent.clone().multiply(model)
  assert.ok(local.angleTo(initial.clone().multiply(delta)) < 1e-7)
  assert.ok(local.angleTo(world) > 0.1)
})
