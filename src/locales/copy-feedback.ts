import type { Messages } from '../i18n.ts'

// 两项各自说明触发时机，单独用读屏软件聚焦任一开关也能了解其用途。
export const copyFeedbackText = {
  flash: [
    '复制时闪白', 'コピー時に画面を白く光らせる', 'Flash on copy',
    '복사 시 화면 깜박임', 'Destello al copiar', 'Вспышка при копировании',
  ],
  sound: [
    '复制时播放快门声', 'コピー時にシャッター音を鳴らす', 'Shutter sound on copy',
    '복사 시 셔터음', 'Sonido de obturador al copiar', 'Звук затвора при копировании',
  ],
} satisfies Messages
