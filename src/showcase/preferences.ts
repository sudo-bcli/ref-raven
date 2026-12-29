import type { Axis } from '../rotation-rings.ts'
import type { Backdrop } from './backdrop.ts'
import { formats, type FrameShape, type MovieFormat } from './turntable.ts'

export interface ShowcaseSettings {
  backdrop: Backdrop
  color: string
  fit: 'cover' | 'contain'
  axis: Axis
  direction: 1 | -1
  duration: number
  shape: FrameShape
  format: MovieFormat
  options: Record<MovieFormat, {size: number, fps: number}>
}

// 每个用户只存一份小设置。键中带版本，不拼接模型路径或文件名。
// image 仅表示上次选择了自定义背景，图片的内容与生命周期由背景模块管理。
const key = 'ref-raven.showcase.v1'

/** 每次都创建新的嵌套对象，修改 GIF 或 MP4 的选项不会污染下次恢复的默认值。 */
export function defaults(): ShowcaseSettings {
  return {
    backdrop: 'studio', color: '#699491', fit: 'cover',
    axis: 'y', direction: 1, duration: 6, shape: 'square', format: 'gif',
    options: {gif: {size: 480, fps: 15}, mp4: {size: 1080, fps: 30}}
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function choice<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find(item => item === value) ?? fallback
}

/** 读写共用白名单，只复制界面能产生的值。逐字段恢复，避免一个失效的帧率
 * 连带清除尺寸、背景或另一种格式的偏好。旧字段、额外对象和图片字节不会再写回。
 */
function validated(value: unknown): ShowcaseSettings {
  const next = defaults()
  if (!record(value)) return next
  next.backdrop = choice(value.backdrop, ['studio', 'mist', 'sunset', 'color', 'image'], next.backdrop)
  if (typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)) next.color = value.color
  next.fit = choice(value.fit, ['cover', 'contain'], next.fit)
  // 早期 v1 配置没有 axis。只为缺失或无效的轴补上原有的 Y 轴，不改变其他偏好。
  next.axis = choice(value.axis, ['x', 'y', 'z'], next.axis)
  next.direction = choice(value.direction, [1, -1], next.direction)
  const seconds = value.duration
  if (typeof seconds === 'number' && Number.isInteger(seconds) && seconds >= 3 && seconds <= 12) {
    next.duration = seconds
  }
  next.shape = choice(value.shape, ['square', 'wide', 'tall'], next.shape)
  next.format = choice(value.format, ['gif', 'mp4'], next.format)
  if (record(value.options)) {
    for (const format of ['gif', 'mp4'] as const) {
      const saved = value.options[format]
      if (!record(saved)) continue
      const {sizes, rates} = formats[format]
      const target = next.options[format]
      target.size = choice(saved.size, sizes, target.size)
      target.fps = choice(saved.fps, rates, target.fps)
    }
  }
  return next
}

export function readSettings(storage?: Pick<Storage, 'getItem'>): ShowcaseSettings {
  try {
    // 禁用站点存储时，读取 localStorage 属性本身就可能抛出 SecurityError。
    // 所以要在 try 内选择默认存储，不能在函数形参中提前求值。
    const raw = (storage ?? localStorage).getItem(key)
    return raw === null ? defaults() : validated(JSON.parse(raw))
  } catch {
    return defaults()
  }
}

export function writeSettings(settings: ShowcaseSettings, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    const target = storage ?? localStorage
    target.setItem(key, JSON.stringify(validated(settings)))
    return true
  } catch {
    // 权限受限或配额已满时保留当前窗口中的选择，交由调用方决定如何提示。
    return false
  }
}
