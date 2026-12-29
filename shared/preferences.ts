import { preferredLanguage, type Language } from './language.ts'
import { isShortcuts, type Shortcuts } from './shortcuts.ts'

// 窗口共用一份用户偏好。只允许以下内部标识进入 IPC 和磁盘文件，界面上的译名
// 可独立变化，不影响旧版偏好、测试或已有工程。操作预设与模型视角互不依赖。
export const navigationNames = { blender: 'Blender', maya: 'Maya', max: '3ds Max' } as const
export type Navigation = keyof typeof navigationNames
export interface Preferences { language: Language, navigation: Navigation, shortcuts?: Shortcuts }

export function isNavigation(value: unknown): value is Navigation {
  return typeof value === 'string' && Object.hasOwn(navigationNames, value)
}

export function readPreferences(data: unknown, system: readonly string[]): Preferences {
  const saved = data && typeof data === 'object' ? data : {}
  return {
    language: preferredLanguage('language' in saved ? saved.language : undefined, system),
    navigation: 'navigation' in saved && isNavigation(saved.navigation) ? saved.navigation : 'blender',
    // 兼容只记录语言和手势的旧版偏好。快捷键表损坏时仅回退按键，不丢弃其余设置。
    ...('shortcuts' in saved && isShortcuts(saved.shortcuts) ? {shortcuts: saved.shortcuts} : {}),
  }
}
