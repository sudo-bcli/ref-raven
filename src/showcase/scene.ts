import { Quaternion } from 'three'
import type { Axis } from '../rotation-rings.ts'
import { Viewer } from '../viewer.ts'
import { paintBackdrop, type Backdrop } from './backdrop.ts'
import { orient, type MovieFormat } from './turntable.ts'
import type { Size } from '../types.ts'

/** 背景和 WebGL 分层，正常播放时只重绘模型。导出在目标分辨率重新绘制一次背景，
 * 之后在同一帧的 WebGL 绘制调用后立刻叠加模型，不依赖窗口截图、屏幕缩放或显示器帧率。
 */
export class ShowcaseScene {
  readonly viewer: Viewer
  private readonly start = new Quaternion()
  private readonly builtInPose = new Quaternion()
  private sampleId?: number
  axis: Axis = 'y'
  backdrop: Backdrop = 'studio'
  color = '#699491'
  image?: ImageBitmap
  fit: 'cover' | 'contain' = 'cover'
  private readonly background: HTMLCanvasElement

  constructor(model: HTMLCanvasElement, background: HTMLCanvasElement) {
    this.background = background
    this.viewer = new Viewer(model)
    this.viewer.interactive()
  }

  // 自制模型有可靠的建模原点。直接绕该原点转动，让不对称的喙、尾羽或飘带
  // 不会把转轴从底座或矛杆引开。导入模型的原点可能远离几何，改用居中的 pivot。
  private get rotationNode() {
    const {asset, pivot} = this.viewer
    return asset?.sample ? asset.object : pivot
  }

  // 返回可直接写入的局部姿态。手动旋转、转台预览和导出都修改同一节点。
  get rotationTarget(): Quaternion {
    return this.rotationNode.quaternion
  }

  /** 旋转环的中心和方向都取自实际转动的节点。内置示例的建模原点可能位于底座，
   * 经过缩放居中、视角旋转及相机平移后不再是画面中心。投影原点得到画布内的
   * 相对位置，用世界四元数叠加父节点的旋转，让三个环与模型的局部轴对齐。
   */
  rotationFrame(): {x: number, y: number, orientation: Quaternion} {
    const node = this.rotationNode
    return { ...this.viewer.projectOrigin(node), orientation: node.getWorldQuaternion(new Quaternion()) }
  }

  setOrigin(newModel = false) {
    const asset = this.viewer.asset
    if (newModel && asset?.sample && asset.object.id !== this.sampleId) {
      const model = asset.object
      this.sampleId = model.id
      this.builtInPose.copy(model.quaternion)
      if (asset.sample === 'spear') {
        // 长矛的局部 Y 从尾端 0 延伸至矛尖 10.82。若绕尾端横转，矛尖会甩出画面。
        // 沿杆轴平移组原点，再等量反移子网格。translateY 会应用组自身的初始倾角，
        // 因此零度画面不变，绕 Y 轴也仍沿矛杆转动。每个示例实例只调整一次。
        const middle = 10.82 / 2
        model.translateY(middle * model.scale.y)
        for (const part of model.children) part.position.y -= middle
      }
    }
    this.start.copy(this.rotationTarget)
  }

  reset() {
    if (this.viewer.asset?.sample) this.rotationTarget.copy(this.builtInPose)
    this.viewer.reset()
  }

  draw(fraction: number) {
    orient(this.rotationTarget, this.start, fraction, this.axis)
    this.viewer.draw()
  }

  paint(canvas = this.background) {
    paintBackdrop(canvas, this.backdrop, this.color, this.image, this.fit)
  }

  resize(area: HTMLElement, frame: HTMLElement, size: Size) {
    const ratio = Math.min(area.clientWidth / size.width, area.clientHeight / size.height)
    if (ratio <= 0) return
    const w = size.width * ratio, h = size.height * ratio
    frame.style.width = w + 'px'
    frame.style.height = h + 'px'
    // 保持交互坐标为 CSS 像素，预览长边最多为 1440 像素。导出时会改为精确的成片像素。
    this.viewer.resize(w, h, Math.min(devicePixelRatio, 1440 / Math.max(w, h)))
    this.background.width = this.viewer.canvas.width
    this.background.height = this.viewer.canvas.height
    this.paint()
  }

  /** 选择完路径才分配导出缓冲区。导出从用户按下按钮的视角开始，采样顺序由编码器决定。
   * 整个过程中不更新预览的 start 和时间轴，取消、失败、成功三条路径都能恢复原角度。
   */
  exportFrames(size: Size, format: MovieFormat, frames: number, direction: number) {
    // 与起始姿态一起固定导出轴，保证 GIF 调色取样和正式逐帧渲染使用同一轨迹。
    const {viewer, rotationTarget, axis} = this
    const initial = rotationTarget.clone()
    const canvas = () => {
      const c = document.createElement('canvas')
      c.width = size.width
      c.height = size.height
      return c
    }
    const bg = canvas(), combined = canvas()
    this.paint(bg)
    const context = combined.getContext('2d', { alpha: false, willReadFrequently: format === 'gif' })
    if (!context) throw new Error('2D canvas unavailable')
    viewer.resize(size.width, size.height, 1)
    const gl = viewer.canvas.getContext('webgl2')
    return (index: number) => {
      if (!gl || gl.isContextLost()) throw new Error('WebGL context lost')
      orient(rotationTarget, initial, direction * index / frames, axis)
      viewer.draw()
      context.drawImage(bg, 0, 0)
      context.drawImage(viewer.canvas, 0, 0)
      return combined
    }
  }
}
