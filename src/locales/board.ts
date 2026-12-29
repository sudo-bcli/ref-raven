import type { Messages } from '../i18n.ts'
import { common } from '../../shared/language.ts'

// 每行依次为中文、日文、英文、韩文、西班牙文、俄文。较长的操作名称用于
// 悬停提示和读屏，短标签留给窄窗口的工具栏。文件名始终来自素材本身。
export const board = {
  title: common.board,
  shortTitle: ['参考板', 'ボード', 'Board', '보드', 'Tablero', 'Доска'],
  open: ['打开参考板', 'ボードを開く', 'Open board', '보드 열기', 'Abrir tablero', 'Открыть доску'],
  save: ['保存参考板', 'ボードを保存', 'Save board', '보드 저장', 'Guardar tablero', 'Сохранить доску'],
  overlay: ['悬浮窗', 'フローティングウィンドウ', 'Overlay', '플로팅 창', 'Ventana flotante', 'Плавающее окно'],
  showOverlay: [
    '显示悬浮窗', 'フローティングウィンドウを表示', 'Show overlay',
    '플로팅 창 표시', 'Mostrar ventana flotante', 'Показать плавающее окно'
  ],
  minimize: ['最小化', '最小化', 'Minimize', '최소화', 'Minimizar', 'Свернуть'],
  maximize: [
    '最大化或还原', '最大化または元のサイズに戻す', 'Maximize or restore',
    '최대화 또는 이전 크기로 복원', 'Maximizar o restaurar', 'Развернуть или восстановить'
  ],
  close: ['关闭参考板', 'ボードを閉じる', 'Close board', '보드 닫기', 'Cerrar tablero', 'Закрыть доску'],

  // 历史保存操作键而非当时的译文。模板决定动作在动词之前还是之后。
  undo: ['撤销', '元に戻す', 'Undo', '실행 취소', 'Deshacer', 'Отменить'],
  redo: ['重做', 'やり直す', 'Redo', '다시 실행', 'Rehacer', 'Повторить'],
  undoAction: ['撤销{action}', '{action}を元に戻す', 'Undo {action}', '{action} 실행 취소', 'Deshacer {action}', 'Отменить {action}'],
  redoAction: ['重做{action}', '{action}をやり直す', 'Redo {action}', '{action} 다시 실행', 'Rehacer {action}', 'Повторить {action}'],
  historyAdd: ['添加参考', '資料の追加', 'adding references', '레퍼런스 추가', 'adición de referencias', 'добавление референсов'],
  historyMove: ['移动参考', '資料の移動', 'move', '레퍼런스 이동', 'movimiento', 'перемещение'],
  historyResize: ['调整大小', 'サイズ変更', 'resize', '크기 조절', 'cambio de tamaño', 'изменение размера'],
  historyEdit: ['调整视角', '視点の変更', 'view change', '시점 조정', 'cambio de vista', 'изменение ракурса'],
  historyArrange: ['整理排版', '自動整列', 'auto-arrange', '자동 정렬', 'organización automática', 'авторасстановку'],
  historyRemove: ['删除参考', '資料の削除', 'removal', '레퍼런스 삭제', 'eliminación', 'удаление'],

  empty: [
    '拖入图片或 3D 模型', '画像や 3D モデルをドロップ', 'Drop images or 3D models here',
    '이미지나 3D 모델을 여기에 끌어 놓으세요', 'Suelta imágenes o modelos 3D aquí', 'Перетащите сюда изображения или 3D-модели'
  ],
  emptyHint: [
    '可一次添加多个文件，也可以用 Ctrl + V 粘贴图片',
    '複数のファイルをまとめて追加したり、Ctrl + V で画像を貼り付けたりできます',
    'Add several files at once or paste an image with Ctrl + V',
    '여러 파일을 한 번에 추가하거나 Ctrl + V로 이미지를 붙여넣을 수 있습니다',
    'Añade varios archivos a la vez o pega una imagen con Ctrl + V',
    'Добавьте несколько файлов сразу или вставьте изображение с помощью Ctrl + V'
  ],
  drop: [
    '松开以添加参考', 'ドロップして資料を追加', 'Drop to add references',
    '놓아서 레퍼런스 추가', 'Suelta para añadir referencias', 'Отпустите, чтобы добавить референсы'
  ],
  add: ['添加参考', '資料を追加', 'Add references', '레퍼런스 추가', 'Añadir referencias', 'Добавить референсы'],
  shortAdd: ['添加', '追加', 'Add', '추가', 'Añadir', 'Добавить'],
  arrange: [
    '整理所有参考', 'すべての資料を自動整列', 'Arrange all references',
    '모든 레퍼런스 자동 정렬', 'Organizar todas las referencias', 'Упорядочить все референсы'
  ],
  shortArrange: ['整理', '整列', 'Arrange', '정렬', 'Organizar', 'Упорядочить'],
  zoomOut: ['缩小画布', 'ボードを縮小', 'Zoom out', '보드 축소', 'Alejar', 'Уменьшить масштаб'],
  zoomReset: ['恢复到 100%', '100% に戻す', 'Reset zoom to 100%', '100%로 복원', 'Volver al 100 %', 'Вернуть масштаб 100 %'],
  zoomIn: ['放大画布', 'ボードを拡大', 'Zoom in', '보드 확대', 'Acercar', 'Увеличить масштаб'],
  fit: ['适应全部', '全体を表示', 'Fit all', '전체 보기', 'Ajustar todo a la ventana', 'Показать всё'],
  edit: [
    '调整模型视角', 'モデルの視点を調整', 'Adjust model view',
    '모델 시점 조정', 'Ajustar la vista del modelo', 'Изменить ракурс модели'
  ],
  shortEdit: ['调整视角', '視点調整', 'Edit view', '시점 조정', 'Ajustar vista', 'Ракурс'],
  remove: [
    '删除所选参考', '選択した資料を削除', 'Remove selected reference',
    '선택한 레퍼런스 삭제', 'Eliminar la referencia seleccionada', 'Удалить выбранный референс'
  ],
  send: [
    '将所选参考发送到悬浮窗', '選択した資料をフローティングウィンドウに送る', 'Send selected reference to overlay',
    '선택한 레퍼런스를 플로팅 창으로 보내기', 'Enviar la referencia seleccionada a la ventana flotante',
    'Отправить выбранный референс в плавающее окно'
  ],
  shortSend: [
    '送到悬浮窗', 'フローティングウィンドウに送る', 'Send to overlay',
    '플로팅 창으로 보내기', 'Enviar a ventana flotante', 'В плавающее окно'
  ],
  help: [
    '拖动空白处平移 · 滚轮缩放', '余白をドラッグして移動 · ホイールでズーム', 'Drag empty space to pan · Scroll to zoom',
    '빈 곳을 드래그해 이동 · 휠로 확대 및 축소', 'Arrastra el fondo para mover · Rueda para ampliar',
    'Перетащите фон для сдвига · Колесо для масштаба'
  ],
  editHint: [
    '双击调整视角', 'ダブルクリックで視点を調整', 'Double-click to adjust the view',
    '더블 클릭으로 시점 조정', 'Doble clic para ajustar la vista', 'Двойной щелчок для смены ракурса'
  ],
  resizeHint: [
    'Ctrl + 滚轮调整大小', 'Ctrl + ホイールでサイズ変更', 'Ctrl + scroll to resize',
    'Ctrl + 휠로 크기 조절', 'Ctrl + rueda para cambiar el tamaño', 'Ctrl + колесо для изменения размера'
  ],
  adding: [
    '正在添加参考…', '資料を追加しています…', 'Adding references…',
    '레퍼런스 추가 중…', 'Añadiendo referencias…', 'Добавление референсов…'
  ],
  opening: [
    '正在打开参考板…', 'ボードを開いています…', 'Opening board…',
    '보드를 여는 중…', 'Abriendo tablero…', 'Открытие доски…'
  ],
  saving: [
    '正在保存参考板…', 'ボードを保存しています…', 'Saving board…',
    '보드 저장 중…', 'Guardando tablero…', 'Сохранение доски…'
  ],
  saved: [
    '参考板已保存', 'ボードを保存しました', 'Board saved',
    '보드를 저장했습니다', 'Tablero guardado', 'Доска сохранена'
  ],
  unsupported: [
    '请添加图片、3D 模型或模型压缩包', '画像、3D モデル、またはモデルの ZIP ファイルを追加してください',
    'Add an image, a 3D model or a ZIP file containing a model',
    '이미지, 3D 모델 또는 모델이 들어 있는 ZIP 파일을 추가하세요',
    'Añade una imagen, un modelo 3D o un archivo ZIP con un modelo',
    'Добавьте изображение, 3D-модель или ZIP-архив с моделью'
  ],
  failed: [
    '{count} 项导入失败', '読み込めなかった項目数：{count}', 'Failed imports: {count}',
    '가져오기 실패 {count}개', 'Errores de importación: {count}', 'Не удалось импортировать: {count}'
  ],
  unsaved: [
    '参考板有未保存的改动', 'ボードに未保存の変更があります', 'Unsaved changes on this board',
    '보드에 저장하지 않은 변경 사항이 있습니다', 'Hay cambios sin guardar en el tablero', 'На доске есть несохранённые изменения'
  ],
  discardQuestion: [
    '确定要放弃这些改动并打开其他参考板吗？', '変更を破棄して別のボードを開きますか？',
    'Discard these changes and open another board?', '변경 사항을 버리고 다른 보드를 여시겠습니까?',
    '¿Quieres descartar los cambios y abrir otro tablero?', 'Отменить эти изменения и открыть другую доску?'
  ],
  discard: [
    '放弃并打开', '破棄して開く', 'Discard and open',
    '변경 사항 버리고 열기', 'Descartar y abrir', 'Открыть без сохранения'
  ],
  noModel: [
    '没有可预览的模型', 'プレビューできるモデルがありません', 'No model to preview',
    '미리 볼 모델이 없습니다', 'No hay ningún modelo para la vista previa', 'Нет модели для предпросмотра'
  ],
  reset: ['重置', 'リセット', 'Reset', '초기화', 'Restablecer', 'Сбросить'],
  cancel: ['取消', 'キャンセル', 'Cancel', '취소', 'Cancelar', 'Отмена'],
  apply: ['应用', '適用', 'Apply', '적용', 'Aplicar', 'Применить'],
} satisfies Messages
