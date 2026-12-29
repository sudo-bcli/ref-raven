import type { Messages } from '../i18n.ts'

// 每条文案依次为中文、日文、英文、韩文、西班牙文和俄文。
export const assetsText = {
  close: ['收起资产窗口 (Esc)', '素材ウィンドウを閉じる (Esc)', 'Hide library (Esc)', '라이브러리 숨기기 (Esc)', 'Ocultar biblioteca (Esc)', 'Скрыть библиотеку (Esc)'],
  builtin: ['内置模型', '内蔵モデル', 'Built-in models', '기본 모델', 'Modelos incluidos', 'Встроенные модели'],
  case: ['探险箱', 'ケース', 'Case', '케이스', 'Maletín', 'Кейс'],
  raven: ['乌鸦', 'ワタリガラス', 'Raven', '큰까마귀', 'Cuervo', 'Ворон'],
  spear: ['长矛', '投げ槍', 'Spear', '투창', 'Lanza', 'Копьё'],
  local: ['本地文件夹', 'ローカルフォルダー', 'Local folder', '로컬 폴더', 'Carpeta local', 'Локальная папка'],
  choose: ['选择文件夹', 'フォルダーを選択', 'Choose folder', '폴더 선택', 'Elegir carpeta', 'Выбрать папку'],
  change: ['更换文件夹', 'フォルダーを変更', 'Change folder', '폴더 변경', 'Cambiar carpeta', 'Сменить папку'],
  refresh: ['刷新文件夹', 'フォルダーを更新', 'Refresh folder', '폴더 새로 고침', 'Actualizar carpeta', 'Обновить папку'],
  forget: [
    '忘记此文件夹，保留磁盘文件', 'フォルダーの記憶を解除（ファイルは残ります）', 'Forget folder and keep files on disk',
    '폴더 기억 지우기 (파일은 유지)', 'Olvidar carpeta y conservar los archivos', 'Забыть папку, сохранив файлы на диске',
  ],
  scanning: ['正在扫描目录…', 'フォルダーを検索中…', 'Scanning folder…', '폴더 검색 중…', 'Explorando carpeta…', 'Поиск файлов…'],
  unavailable: [
    '暂时无法访问文件夹', 'フォルダーにアクセスできません', 'Folder unavailable',
    '폴더에 접근할 수 없습니다', 'Carpeta no disponible', 'Папка недоступна',
  ],
  retry: [
    '请重新连接磁盘后刷新，或更换文件夹', 'ドライブを再接続して更新するか、別のフォルダーを選んでください',
    'Reconnect the drive and refresh, or choose another folder.', '드라이브를 다시 연결하고 새로 고치거나 다른 폴더를 선택하세요.',
    'Vuelve a conectar la unidad y actualiza o elige otra carpeta.', 'Подключите диск и обновите список или выберите другую папку.',
  ],
  partial: [
    '已跳过无法读取的文件或目录', '読み取れないファイルやフォルダーをスキップしました', 'Skipped unreadable files or folders.',
    '읽을 수 없는 파일이나 폴더를 건너뛰었습니다.', 'Se han omitido archivos o carpetas inaccesibles.', 'Недоступные файлы и папки пропущены.',
  ],
  unsaved: [
    '无法保存文件夹设置', 'フォルダー設定を保存できません', 'Could not save the folder setting.',
    '폴더 설정을 저장할 수 없습니다.', 'No se pudo guardar la configuración de la carpeta.', 'Не удалось сохранить настройки папки.',
  ],
  fileChanged: [
    '文件已变化或无法读取，请刷新目录', 'ファイルが変更されたか読み取れません。フォルダーを更新してください',
    'File changed or unavailable. Refresh the folder.', '파일이 변경되었거나 읽을 수 없습니다. 폴더를 새로 고치세요.',
    'El archivo ha cambiado o no se puede leer. Actualiza la carpeta.', 'Файл изменён или недоступен. Обновите папку.',
  ],
  search: ['搜索模型或路径', 'モデル名やパスで検索', 'Search models or paths', '모델 또는 경로 검색', 'Buscar modelo o ruta', 'Поиск по имени или пути'],
  prompt: ['选择或拖入模型文件夹', 'フォルダーを選択またはドロップ', 'Choose or drop a model folder', '모델 폴더를 선택하거나 놓으세요', 'Elige o arrastra una carpeta', 'Выберите или перетащите папку'],
  localOnly: [
    '包含子目录，仅在本机读取',
    'サブフォルダーも含め、ローカルでのみ読み込みます',
    'Includes subfolders. Files stay on this device.',
    '하위 폴더도 이 기기에서만 읽습니다.',
    'Incluye subcarpetas. Los archivos se leen en tu equipo.',
    'Включая подпапки. Файлы остаются на устройстве.',
  ],
  noModels: ['文件夹中没有支持的模型', '対応するモデルがありません', 'No supported models in this folder', '지원하는 모델이 없습니다', 'La carpeta no tiene modelos compatibles', 'В папке нет поддерживаемых моделей'],
  noMatch: ['未找到匹配的模型', '一致するモデルがありません', 'No matching models', '일치하는 모델이 없습니다', 'No se encontraron modelos', 'Совпадений нет'],
  noPreview: ['暂无预览', 'プレビューなし', 'No preview', '미리보기 없음', 'Sin vista previa', 'Нет превью'],
  tip: [
    '双击模型或按 Enter 替换当前参考',
    'ダブルクリックまたは Enter で資料を置換',
    'Double-click or press Enter to replace the reference',
    '더블 클릭하거나 Enter 키로 레퍼런스 교체',
    'Doble clic o Intro para sustituir la referencia',
    'Двойной щелчок или Enter для замены референса',
  ],
  more: ['显示更多', 'さらに表示', 'Show more', '더 보기', 'Mostrar más', 'Показать ещё'],
  loading: ['正在读取…', '読み込み中…', 'Reading…', '읽는 중…', 'Leyendo…', 'Чтение…'],
} satisfies Messages
