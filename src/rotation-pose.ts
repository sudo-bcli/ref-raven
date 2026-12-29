import { MathUtils, Quaternion, Vector3 } from 'three'
import type { Axis } from './rotation-rings.ts'

/**
 * 一次手动旋转只捕获一次初始姿态。普通视图旋转 pivot，展示窗口还可旋转
 * pivot 下的模型。两者的待写四元数都属于父节点的坐标系，而环显示的是世界轴。
 * 先取得世界方向，再用父节点旋转的逆将它变换到正确的坐标系。
 */
export function rotationPose(target: Quaternion, orientation: Quaternion, parent = new Quaternion()) {
  const start = target.clone()
  const localToWorld = orientation.clone()
  const worldToParent = parent.clone().invert()
  const delta = new Quaternion()
  const direction = new Vector3()

  function apply(axis: Axis, local: boolean, degrees: number) {
    if (!Number.isFinite(degrees)) return
    direction.set(0, 0, 0).setComponent('xyz'.indexOf(axis), 1)
    if (local) direction.applyQuaternion(localToWorld)
    direction.applyQuaternion(worldToParent).normalize()
    delta.setFromAxisAngle(direction, MathUtils.degToRad(degrees))
    // 始终相对操作前的姿态计算，打字从 9 改到 90、换轴、吸附都不会累积误差。
    target.multiplyQuaternions(delta, start).normalize()
  }
  return {apply, restore: () => { target.copy(start) }}
}
