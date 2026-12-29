import type { Messages } from './language.js'

// 每条文案依次为中文、日文、英文、韩文、西班牙文和俄文。
export const nativeText = {
  exportMedia: ['导出 {format}', '{format} を書き出す', 'Export {format}', '{format} 내보내기', 'Exportar {format}', 'Экспорт в {format}'],
  exitTrace: ['退出描图', 'トレースを終了', 'Exit tracing', '트레이싱 종료', 'Salir del calco', 'Выйти из режима обводки'],
  tray: ['单击退出描图', 'クリックしてトレースを終了', 'Click to exit tracing', '클릭하여 트레이싱 종료', 'Haz clic para salir del calco', 'Нажмите, чтобы выйти из режима обводки'],
  confirm: [
    '参考板有未保存的更改',
    '資料ボードに未保存の変更があります',
    'The board has unsaved changes',
    '레퍼런스 보드에 저장하지 않은 변경 사항이 있습니다',
    'Hay cambios sin guardar en el tablero',
    'На доске есть несохранённые изменения',
  ],
  detail: [
    '关闭后会丢失这些更改。可先返回参考板，按 Ctrl+S 保存。',
    '閉じると変更は失われます。ボードに戻り、Ctrl+S で保存できます。',
    'Closing will discard your changes. Return to the board and press Ctrl+S to save.',
    '창을 닫으면 변경 사항이 사라집니다. 보드로 돌아가 Ctrl+S를 눌러 저장하세요.',
    'Si cierras la ventana, se perderán los cambios. Vuelve al tablero y pulsa Ctrl+S para guardarlos.',
    'При закрытии изменения будут потеряны. Чтобы сохранить их, вернитесь на доску и нажмите Ctrl+S.',
  ],
  back: ['返回参考板', 'ボードに戻る', 'Return to board', '보드로 돌아가기', 'Volver al tablero', 'Вернуться на доску'],
  discard: ['放弃更改并关闭', '保存せずに閉じる', 'Discard and close', '저장하지 않고 닫기', 'Descartar y cerrar', 'Закрыть без сохранения'],
  png: ['透明 PNG', '透過 PNG', 'Transparent PNG', '투명 PNG', 'PNG transparente', 'Прозрачный PNG'],
  savePng: ['保存透明 PNG', '透過 PNG を保存', 'Save transparent PNG', '투명 PNG 저장', 'Guardar PNG transparente', 'Сохранить прозрачный PNG'],
  saveBoard: ['保存参考板', '資料ボードを保存', 'Save reference board', '레퍼런스 보드 저장', 'Guardar tablero de referencias', 'Сохранить доску референсов'],
  closed: ['目标窗口已关闭', '対象のウィンドウは閉じています', 'The target window has closed.', '대상 창이 닫혔습니다.', 'La ventana de destino está cerrada.', 'Целевое окно закрыто.'],
  failed: ['无效窗口操作', '無効なウィンドウ操作です', 'Invalid window action.', '잘못된 창 작업입니다.', 'Acción de ventana no válida.', 'Недопустимое действие с окном.'],
  big: [
    '图片无效或过大，请缩小窗口再试',
    '画像が無効か大きすぎます。ウィンドウを小さくしてください。',
    'Invalid or oversized image. Make the window smaller and try again.',
    '이미지가 잘못되었거나 너무 큽니다. 창을 줄인 후 다시 시도하세요.',
    'Imagen no válida o demasiado grande. Reduce el tamaño de la ventana.',
    'Изображение повреждено или слишком велико. Уменьшите окно.',
  ],
} satisfies Messages
