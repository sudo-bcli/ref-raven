/** 拖入目录时补上的相对路径。普通文件、粘贴图片和内置示例无需提供路径。 */
export interface ReferenceFile extends File {
  relativePath?: string
}

export interface Point { x: number, y: number }
export interface Size { width: number, height: number }
export interface Rect extends Point, Size {}
// 画布的平移量以 CSS 像素计，素材的位置和尺寸则始终用画布世界坐标。
export interface BoardView extends Point { scale: number }

export type Tool = 'orbit' | 'roll' | 'pan'
export type Progress = (message: string) => void
export const samples = ['case', 'raven', 'spear'] as const
export type Sample = typeof samples[number]

/** 窗口之间和工程文件中只传递视角参数，不传 Three.js 对象或 GPU 资源。
 * x、y 分别按视口宽高归一化，四元数 q 的分量顺序为 x、y、z、w。
 */
export interface Pose extends Point {
  // 内置模型不占用外部文件槽。使用稳定标识而非本地化后的显示名，
  // 读取早期只含空文件组的工程时仍默认恢复探险箱。
  sample?: Sample
  q: number[]
  zoom: number
  projection: 'ortho' | 'perspective'
  light: number
  mode: 'normal' | 'clay' | 'wire' | 'silhouette'
}

export interface Reference {
  // 文件组的第一个文件是主入口，其余为材质、贴图等依赖。空数组表示内置示例。
  files: ReferenceFile[]
  pose?: Partial<Pose>
}

export interface BoardEntry extends Rect, Reference {}
export interface BoardData { items: BoardEntry[] }

/** 预览在其生命周期内保持不变。修改视角要生成新预览，旧的仍可用于撤销。 */
export interface Preview extends Size {
  name: string
  is3D: boolean
  src: string
  pose?: Partial<Pose>
  dispose(): void
}

export interface BoardItem extends Rect {
  files: ReferenceFile[]
  preview: Preview
}

// 各个窗口复用同一套文件选择和拖放逻辑。只有入口模块负责组装原生桥和这些服务。
export interface CommonServices {
  logo: string
  toast(message: string, duration?: number): void
  filesFromDrop(data: DataTransfer): Promise<ReferenceFile[]>
  groupFiles(files: ReferenceFile[]): ReferenceFile[][]
  pickFiles(accept?: string): Promise<ReferenceFile[]>
}

export type SendFiles = (files: ReferenceFile[], pose?: Partial<Pose>, batch?: boolean) => Promise<void>
