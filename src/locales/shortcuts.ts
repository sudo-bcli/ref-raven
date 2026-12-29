import type { Messages } from '../i18n.ts'
import { board } from './board.ts'

// 动作名称复用悬浮窗的译文。这里只维护编辑器自身的文案和不带方向的投影切换名称。
// 冲突信息用占位符传入按键和动作，便于各语言使用自然的语序。
export const shortcuts = {
  title: ['快捷键', 'ショートカット', 'Keyboard shortcuts', '키보드 단축키', 'Atajos de teclado', 'Горячие клавиши'],
  defaults: ['恢复默认', '初期設定に戻す', 'Reset to defaults', '기본값 복원', 'Restablecer', 'По умолчанию'],
  cancel: board.cancel,
  apply: board.apply,
  projection: [
    '切换投影模式', '投影方式を切り替え', 'Toggle projection',
    '투영 방식 전환', 'Cambiar proyección', 'Переключить проекцию'
  ],
  hint: [
    '选择悬浮窗操作，再按下要使用的快捷键。',
    'フローティングウィンドウの操作を選び、割り当てるキーを押します。',
    'Select an overlay action, then press the shortcut you want to use.',
    '플로팅 창에서 사용할 동작을 선택한 다음 새 단축키를 누르세요.',
    'Elige una acción de la ventana flotante y pulsa el nuevo atajo.',
    'Выберите действие в плавающем окне и нажмите нужные клавиши.'
  ],
  recording: [
    '按下新快捷键，按 Esc 取消录入。',
    '新しいキーを押します。Esc で入力を取り消せます。',
    'Press a new shortcut, or Esc to stop recording.',
    '새 단축키를 누르세요. 입력을 취소하려면 Esc를 누르세요.',
    'Pulsa el nuevo atajo o Esc para cancelar la asignación.',
    'Нажмите новое сочетание клавиш. Esc отменяет ввод.'
  ],
  waiting: ['请按键…', 'キーを入力…', 'Press keys…', '키 입력…', 'Pulsa las teclas…', 'Нажмите клавиши…'],
  conflict: [
    '「{action}」已使用 {key}，请换一组按键。',
    '{key} は「{action}」で使用中です。別のキーを押してください。',
    '{key} is assigned to “{action}”. Try another shortcut.',
    '“{action}”에 {key}이(가) 지정되어 있습니다. 다른 단축키를 누르세요.',
    '{key} ya está asignado a «{action}». Prueba otro atajo.',
    'Сочетание {key} уже назначено действию «{action}». Выберите другое.'
  ],
  reserved: [
    '{key} 是保留快捷键，请换一组按键。',
    '{key} は予約済みです。別のキーを押してください。',
    '{key} is reserved. Try another shortcut.',
    '{key} 사용이 제한되어 있습니다. 다른 단축키를 누르세요.',
    'El atajo {key} está reservado. Prueba con otro.',
    'Сочетание {key} зарезервировано. Выберите другое.'
  ],
  exitTrace: [
    '{key} 用于退出描图，请换一组按键。',
    '{key} はトレースの終了専用です。別のキーを押してください。',
    '{key} is reserved for exiting tracing. Try another shortcut.',
    '{key} 단축키는 따라 그리기 종료에 사용됩니다. 다른 단축키를 누르세요.',
    '{key} está reservado para salir del calco. Prueba otro atajo.',
    '{key} используется для выхода из режима обводки. Выберите другое сочетание.'
  ],
  unsupported: [
    '不支持此按键，请尝试其他快捷键。',
    'このキーは使用できません。別のキーを押してください。',
    'This key is not supported. Try another shortcut.',
    '지원하지 않는 키입니다. 다른 단축키를 누르세요.',
    'Esta tecla no es compatible. Prueba otro atajo.',
    'Эта клавиша не поддерживается. Попробуйте другое сочетание.'
  ],
  failed: [
    '无法更新快捷键，请重试。', 'ショートカットを更新できません。もう一度お試しください。',
    'Could not update shortcuts. Please try again.', '단축키를 업데이트하지 못했습니다. 다시 시도하세요.',
    'No se pudieron actualizar los atajos. Inténtalo de nuevo.', 'Не удалось изменить сочетания клавиш. Повторите попытку.'
  ],
} satisfies Messages
