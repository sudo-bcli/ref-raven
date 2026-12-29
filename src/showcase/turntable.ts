import { Quaternion, Vector3 } from 'three'
import type { Axis } from '../rotation-rings.ts'

export type MovieFormat = 'gif' | 'mp4'
export type FrameShape = 'square' | 'wide' | 'tall'
export const formats = {
  gif: { sizes: [480, 720, 960], rates: [12, 15, 20] },
  mp4: { sizes: [720, 1080, 1440], rates: [24, 30] }
} as const

/** 长边固定，短边就近取偶数。H.264 的 4:2:0 色度采样要求宽高都能被 2 整除。
 * 预览也按这个精确比例排版，避免用户调整好的边缘在导出后多裁掉一列像素。
 */
export function frameSize(shape: FrameShape, size: number) {
  const short = 2 * Math.round(size * 9 / 32)
  return { width: shape === 'tall' ? short : size, height: shape === 'wide' ? short : size }
}

// setFromAxisAngle 仅读取单位向量。三条局部轴可以在所有预览帧和导出帧之间复用。
const axes: Record<Axis, Vector3> = {
  x: new Vector3(1, 0, 0),
  y: new Vector3(0, 1, 0),
  z: new Vector3(0, 0, 1)
}

/** 每帧独立从起始姿态计算，fraction 可以为负。GIF 取样、拖动进度和反向播放
 * 都能随机访问同一画面。按 start × 局部旋转 的顺序相乘，使选中的轴始终跟随
 * 模型姿态。默认仍绕 Y 轴；完整循环只采样 [0, 1)，末帧和首帧相隔恰好一步。
 */
export function orient(target: Quaternion, start: Quaternion, fraction: number, axis: Axis = 'y') {
  return target.setFromAxisAngle(axes[axis], fraction * Math.PI * 2).premultiply(start).normalize()
}
