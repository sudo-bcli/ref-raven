import type { Messages } from '../i18n.ts'

// 每行按中文、日文、英文、韩文、西班牙文、俄文排列。
// 工具提示写明动作和快捷键，工具栏上的短标签另列，缩小窗口时仍能通过图标查阅完整说明。
export const overlay = {
  showcase: ['在展示模式中制作转台动画 ({key})', 'ショーケースで回転アニメを作成 ({key})', 'Create a turntable in Showcase ({key})', '쇼케이스에서 회전 애니메이션 만들기 ({key})', 'Crear una animación giratoria ({key})', 'Создать анимацию вращения ({key})'],
  showcaseLabel: ['展示模式', 'ショーケース', 'Showcase', '쇼케이스', 'Exhibición', 'Демонстрация'],
  stage: ['透明参考窗口', '透明な資料ウィンドウ', 'Transparent reference overlay', '투명 레퍼런스 창', 'Ventana flotante transparente', 'Прозрачное окно референса'],
  tools: ['视图工具', '表示ツール', 'View tools', '보기 도구', 'Herramientas de vista', 'Управление видом'],
  send: ['将当前参考加入参考板 ({key})', '現在の資料を資料ボードに追加 ({key})', 'Add this reference to the board ({key})', '현재 자료를 레퍼런스 보드에 추가 ({key})', 'Añadir la referencia al tablero ({key})', 'Добавить референс на доску ({key})'],
  board: ['打开多图参考板 ({key})', '資料ボードを開く ({key})', 'Open reference board ({key})', '레퍼런스 보드 열기 ({key})', 'Abrir el tablero de referencias ({key})', 'Открыть доску референсов ({key})'],
  boardLabel: ['参考板', 'ボード', 'Board', '보드', 'Tablero', 'Доска'],
  assets: ['浏览模型资产 ({key})', 'モデルアセットを閲覧 ({key})', 'Browse model assets ({key})', '모델 에셋 탐색 ({key})', 'Explorar recursos de modelos ({key})', 'Просмотреть библиотеку моделей ({key})'],
  assetsLabel: ['浏览模型资产', 'モデルアセットを閲覧', 'Browse model assets', '모델 에셋 탐색', 'Explorar recursos de modelos', 'Библиотека моделей'],
  pin: ['保持窗口置顶 ({key})', '常に手前に表示 ({key})', 'Keep on top ({key})', '항상 위에 표시 ({key})', 'Mantener en primer plano ({key})', 'Поверх всех окон ({key})'],
  help: ['操作帮助 ({key})', '操作ガイド ({key})', 'Controls and shortcuts ({key})', '조작 도움말 ({key})', 'Ayuda y atajos ({key})', 'Управление и сочетания клавиш ({key})'],
  minimize: ['最小化', '最小化', 'Minimize', '최소화', 'Minimizar', 'Свернуть'],
  close: ['关闭悬浮窗', 'フローティングウィンドウを閉じる', 'Close overlay', '플로팅 창 닫기', 'Cerrar ventana flotante', 'Закрыть плавающее окно'],

  orbit: ['旋转模型 ({key})', 'モデルを回転 ({key})', 'Rotate model ({key})', '모델 회전 ({key})', 'Girar modelo ({key})', 'Вращать модель ({key})'],
  pan: ['平移 ({key})', '平行移動 ({key})', 'Pan ({key})', '이동 ({key})', 'Desplazar ({key})', 'Переместить ({key})'],
  roll: ['在画面内旋转 ({key})', '画面内で回転 ({key})', 'Rotate in the image plane ({key})', '화면 안에서 회전 ({key})', 'Girar en el plano de la imagen ({key})', 'Повернуть в плоскости экрана ({key})'],
  reset: ['重置构图 ({key})', '構図をリセット ({key})', 'Reset view ({key})', '구도 초기화 ({key})', 'Restablecer vista ({key})', 'Сбросить вид ({key})'],
  projection: ['透视视图 · 切换为正交 ({key})', '透視投影から平行投影に切り替え ({key})', 'Perspective · Switch to orthographic ({key})', '원근 보기 · 직교 보기로 전환 ({key})', 'Perspectiva · Cambiar a vista ortográfica ({key})', 'Перспектива · Включить ортографическую проекцию ({key})'],
  toPerspective: ['正交视图 · 切换为透视 ({key})', '平行投影から透視投影に切り替え ({key})', 'Orthographic · Switch to perspective ({key})', '직교 보기 · 원근 보기로 전환 ({key})', 'Vista ortográfica · Cambiar a perspectiva ({key})', 'Ортографическая проекция · Включить перспективу ({key})'],
  settings: ['显示设置', '表示設定', 'Display settings', '표시 설정', 'Ajustes de visualización', 'Настройки отображения'],
  axes: ['点击坐标轴切换视图', '軸をクリックして視点を変更', 'Click an axis to change the view', '축을 클릭해 시점 변경', 'Haz clic en un eje para cambiar la vista', 'Нажмите на ось, чтобы сменить вид'],
  appearance: ['模型外观', 'モデルの表示', 'Model appearance', '모델 표시 방식', 'Aspecto del modelo', 'Вид модели'],
  normal: ['原材质', '元の材質', 'Original', '원본 재질', 'Original', 'Материалы'],
  clay: ['白模', '白模型', 'White model', '흰색 모델', 'Modelo blanco', 'Белая модель'],
  wire: ['线框', 'ワイヤーフレーム', 'Wireframe', '와이어프레임', 'Alámbrico', 'Каркас'],
  silhouette: ['剪影', 'シルエット', 'Silhouette', '실루엣', 'Silueta', 'Силуэт'],
  light: ['光照强度', 'ライトの強さ', 'Light intensity', '조명 강도', 'Intensidad de luz', 'Яркость света'],

  // 帮助面板的固定操作说明。旋转、平移和缩放的按键由当前鼠标预设提供。
  helpHeading: ['悬浮窗操作', 'フローティングウィンドウの操作', 'Overlay controls', '플로팅 창 조작법', 'Controles de la ventana flotante', 'Управление плавающим окном'],
  rotateModel: ['旋转模型', 'モデルを回転', 'Rotate model', '모델 회전', 'Girar modelo', 'Вращать модель'],
  move: ['平移', '平行移動', 'Pan', '이동', 'Desplazar', 'Переместить'],
  rotateView: ['画面内旋转', '画面内で回転', 'Rotate in plane', '화면 안에서 회전', 'Girar en el plano', 'Повернуть в плоскости'],
  shiftDrag: ['Shift + 左键拖动', 'Shift + 左ドラッグ', 'Shift + left-drag', 'Shift + 왼쪽 드래그', 'Mayús + arrastrar con el botón izquierdo', 'Shift + тянуть левой кнопкой'],
  zoom: ['缩放', '拡大・縮小', 'Zoom', '확대 및 축소', 'Zoom', 'Масштаб'],
  resetView: ['重置构图', '構図をリセット', 'Reset view', '구도 초기화', 'Restablecer vista', 'Сбросить вид'],
  doubleClick: ['双击 / {key}', 'ダブルクリック / {key}', 'Double-click / {key}', '더블 클릭 / {key}', 'Doble clic / {key}', 'Двойной щелчок / {key}'],
  importPaste: ['导入 / 粘贴', '読み込み / 貼り付け', 'Import / Paste', '가져오기 / 붙여넣기', 'Importar / Pegar', 'Импорт / Вставка'],
  copySave: ['复制 / 保存 PNG', 'PNG をコピー / 保存', 'Copy / Save PNG', 'PNG 복사 / 저장', 'Copiar / Guardar PNG', 'Копировать / Сохранить PNG'],
  traceToggle: ['进入描图 / 退出', 'トレース開始 / 終了', 'Start / Stop tracing', '따라 그리기 시작 / 종료', 'Iniciar / Salir del calco', 'Начать / Завершить обводку'],
  formats: [
    '可直接拖入 GLB、glTF、OBJ、FBX、STL、ZIP 或图片。带贴图的模型请拖入整个文件夹。',
    'GLB、glTF、OBJ、FBX、STL、ZIP、画像をドロップできます。テクスチャ付きのモデルはフォルダーごとドロップしてください。',
    'Drop a GLB, glTF, OBJ, FBX, STL, ZIP or image here. For textured models, drop the entire folder.',
    'GLB, glTF, OBJ, FBX, STL, ZIP 또는 이미지를 끌어다 놓으세요. 텍스처가 있는 모델은 폴더 전체를 놓으세요.',
    'Arrastra un archivo GLB, glTF, OBJ, FBX, STL, ZIP o una imagen. Si el modelo tiene texturas, arrastra la carpeta completa.',
    'Перетащите файл GLB, glTF, OBJ, FBX, STL, ZIP или изображение. Для моделей с текстурами перетащите всю папку.'
  ],

  open: ['导入模型或图片 ({key})', 'モデルや画像を読み込む ({key})', 'Import model or image ({key})', '모델 또는 이미지 가져오기 ({key})', 'Importar modelo o imagen ({key})', 'Импортировать модель или изображение ({key})'],
  openLabel: ['导入', '読み込み', 'Import', '가져오기', 'Importar', 'Импорт'],
  opacity: ['调整参考不透明度', '資料の不透明度', 'Reference opacity', '레퍼런스 불투명도', 'Opacidad de la referencia', 'Непрозрачность референса'],
  copy: ['复制透明 PNG ({key})', '透過 PNG をコピー ({key})', 'Copy transparent PNG ({key})', '투명 PNG 복사 ({key})', 'Copiar PNG transparente ({key})', 'Копировать прозрачный PNG ({key})'],
  copyLabel: ['复制 PNG', 'PNG をコピー', 'Copy PNG', 'PNG 복사', 'Copiar PNG', 'Копировать PNG'],
  save: ['保存透明 PNG ({key})', '透過 PNG を保存 ({key})', 'Save transparent PNG ({key})', '투명 PNG 저장 ({key})', 'Guardar PNG transparente ({key})', 'Сохранить прозрачный PNG ({key})'],
  lock: ['置顶并穿透鼠标，按 Ctrl+Alt+R 退出 ({key})', '最前面でクリックを下のアプリに通す ({key}) · Ctrl+Alt+R で終了', 'Trace over the app below ({key}) · Press Ctrl+Alt+R to exit', '항상 위에 표시하고 아래 앱으로 클릭 전달 ({key}) · Ctrl+Alt+R로 종료', 'Fijar encima y pasar los clics a la aplicación de abajo ({key}) · Ctrl+Alt+R para salir', 'Поверх окон с передачей щелчков приложению под ним ({key}) · Выход — Ctrl+Alt+R'],
  lockLabel: ['描图', 'トレース', 'Trace', '따라 그리기', 'Calcar', 'Обводка'],
  drop: ['松开以显示参考', 'ドロップして資料を表示', 'Release to show the reference', '놓아서 레퍼런스 표시', 'Suelta para mostrar la referencia', 'Отпустите, чтобы показать референс'],

  // 错误、加载进度和操作结果都在事件发生时取当前语言，不缓存启动时的译文。
  axesFailed: ['无法初始化坐标轴', '座標軸を初期化できません', 'Could not initialize the axes', '좌표축을 초기화할 수 없습니다', 'No se pudieron inicializar los ejes', 'Не удалось создать оси координат'],
  unavailable: ['无法启动 WebGL 2，请检查显卡驱动后重试', 'WebGL 2 を起動できません。グラフィックスドライバーを確認して再試行してください。', 'Could not start WebGL 2. Check your graphics driver and try again.', 'WebGL 2를 시작할 수 없습니다. 그래픽 드라이버를 확인한 뒤 다시 시도하세요.', 'No se pudo iniciar WebGL 2. Comprueba el controlador gráfico e inténtalo de nuevo.', 'Не удалось запустить WebGL 2. Проверьте видеодрайвер и повторите попытку.'],
  loading: ['正在加载…', '読み込み中…', 'Loading…', '불러오는 중…', 'Cargando…', 'Загрузка…'],
  loadFailed: ['无法载入参考', '資料を読み込めません', 'Could not load the reference', '레퍼런스를 불러올 수 없습니다', 'No se pudo cargar la referencia', 'Не удалось загрузить референс'],
  chooseFile: ['请选择图片、3D 模型或模型 ZIP', '画像、3D モデル、またはモデルの ZIP を選択してください', 'Choose an image, 3D model or ZIP containing a model', '이미지, 3D 모델 또는 모델 ZIP 파일을 선택하세요', 'Elige una imagen, un modelo 3D o un ZIP con un modelo', 'Выберите изображение, 3D-модель или ZIP с моделью'],
  sentBatch: ['多项参考已发送到参考板', '複数の資料を資料ボードに送りました', 'References sent to the board', '여러 자료를 레퍼런스 보드로 보냈습니다', 'Referencias enviadas al tablero', 'Референсы отправлены на доску'],
  copied: ['已复制透明 PNG · 在 Krita 中按 Ctrl + V 粘贴', '透過 PNG をコピーしました。Krita で Ctrl + V を押して貼り付けます。', 'Transparent PNG copied · Press Ctrl + V in Krita to paste', '투명 PNG를 복사했습니다. Krita에서 Ctrl + V로 붙여넣으세요.', 'PNG transparente copiado · Pulsa Ctrl + V en Krita para pegarlo', 'Прозрачный PNG скопирован · Нажмите Ctrl + V в Krita для вставки'],
  saved: ['已保存透明 PNG', '透過 PNG を保存しました', 'Transparent PNG saved', '투명 PNG를 저장했습니다', 'PNG transparente guardado', 'Прозрачный PNG сохранён'],
  pinned: ['窗口已置顶', '常に手前に表示します', 'Overlay pinned on top', '창을 항상 위에 표시합니다', 'Ventana fijada en primer plano', 'Окно закреплено поверх других'],
  unpinned: ['已取消置顶', '常に手前に表示を解除しました', 'Overlay unpinned', '항상 위에 표시를 해제했습니다', 'Ventana liberada del primer plano', 'Окно больше не закреплено'],
  ortho: ['正交视图', '平行投影', 'Orthographic view', '직교 보기', 'Vista ortográfica', 'Ортографическая проекция'],
  perspective: ['透视视图', '透視投影', 'Perspective view', '원근 보기', 'Vista en perspectiva', 'Перспектива'],
  shortcutBusy: ['Ctrl + Alt + R 已被占用，无法进入描图模式', 'Ctrl + Alt + R が使用中のためトレースを開始できません', 'Ctrl + Alt + R is in use. Tracing could not start.', 'Ctrl + Alt + R이 이미 사용 중이라 따라 그리기를 시작할 수 없습니다.', 'Ctrl + Alt + R está en uso. No se puede iniciar el calco.', 'Сочетание Ctrl + Alt + R занято. Обводка недоступна.'],
  tracing: [
    '描图中 · 按 Ctrl + Alt + R 或单击托盘图标退出',
    'トレース中 · Ctrl + Alt + R またはトレイアイコンのクリックで終了',
    'Tracing · Press Ctrl + Alt + R or click the tray icon to exit',
    '따라 그리기 중 · Ctrl + Alt + R을 누르거나 트레이 아이콘을 클릭하면 종료됩니다',
    'Calco activo · Pulsa Ctrl + Alt + R o haz clic en el icono de la bandeja para salir',
    'Обводка · Для выхода нажмите Ctrl + Alt + R или значок в трее'
  ],
  traceEnded: ['已退出描图', 'トレースを終了しました', 'Tracing ended', '따라 그리기를 종료했습니다', 'Calco finalizado', 'Обводка завершена']
} satisfies Messages
