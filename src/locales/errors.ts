import type { Messages } from '../i18n.ts'

// 各列依次为简体中文、日语、英语、韩语、西班牙语、俄语。
// 读写、加载等异步操作可能跨越语言切换。这里保留文案本身，在报告进度或错误时才取译文。
export const errors = {
  operation: [
    '操作失败', '操作に失敗しました', 'Operation failed', '작업을 완료하지 못했습니다',
    'No se pudo completar la operación', 'Не удалось выполнить операцию'
  ],
  missingElement: [
    '界面缺少必要元素 {selector}', '必要な画面要素 {selector} が見つかりません',
    'Required interface element {selector} is missing', '필수 화면 요소 {selector}을(를) 찾을 수 없습니다',
    'Falta el elemento de interfaz {selector}', 'Отсутствует элемент интерфейса {selector}'
  ],

  // 保存前的布局检查与打开已有工程时的检查分别说明失败原因。
  invalidLayoutForSave: [
    '参考板中的布局无效，无法保存', '配置が無効なため資料ボードを保存できません',
    'Cannot save the board because its layout is invalid', '배치가 올바르지 않아 보드를 저장할 수 없습니다',
    'No se puede guardar el tablero porque la distribución no es válida',
    'Не удалось сохранить доску из-за неверного расположения объектов'
  ],
  tooManyItems: [
    '参考板项目过多，请分开保存', '項目が多すぎます。複数のボードに分けて保存してください',
    'Too many items on this board. Save them on separate boards.',
    '항목이 너무 많습니다. 보드를 여러 개로 나누어 저장하세요.',
    'Hay demasiados elementos. Guárdalos en varios tableros.',
    'Слишком много объектов. Сохраните их на нескольких досках.'
  ],
  invalidManifest: [
    '参考板文件损坏，素材清单无效', 'ボードファイルが破損しています。素材一覧が無効です',
    'The board file is damaged. Its asset manifest is invalid.',
    '보드 파일이 손상되었습니다. 자료 목록이 올바르지 않습니다.',
    'El archivo del tablero está dañado. El inventario de recursos no es válido.',
    'Файл доски повреждён. Неверный список ресурсов.'
  ],
  invalidAsset: [
    '参考板文件损坏，素材记录无效', 'ボードファイルが破損しています。素材の記録が無効です',
    'The board file is damaged. An asset record is invalid.',
    '보드 파일이 손상되었습니다. 자료 항목이 올바르지 않습니다.',
    'El archivo del tablero está dañado. El registro de un recurso no es válido.',
    'Файл доски повреждён. Неверная запись о ресурсе.'
  ],
  invalidAssetMetadata: [
    '参考板文件损坏，素材信息或长度无效', 'ボードファイルが破損しています。素材情報またはサイズが無効です',
    'The board file is damaged. An asset has invalid metadata or size.',
    '보드 파일이 손상되었습니다. 자료 정보나 크기가 올바르지 않습니다.',
    'El archivo del tablero está dañado. Los datos o el tamaño de un recurso no son válidos.',
    'Файл доски повреждён. Неверные сведения о ресурсе или его размере.'
  ],
  assetSizeMismatch: [
    '参考板文件损坏，素材长度不匹配', 'ボードファイルが破損しています。素材のサイズが一致しません',
    'The board file is damaged. The embedded assets do not match the recorded size.',
    '보드 파일이 손상되었습니다. 자료 크기가 기록된 값과 일치하지 않습니다.',
    'El archivo del tablero está dañado. El tamaño de los recursos no coincide con el registrado.',
    'Файл доски повреждён. Размер встроенных ресурсов не совпадает с указанным.'
  ],
  missingFileList: [
    '参考板文件损坏，缺少素材列表', 'ボードファイルが破損しています。項目のファイル一覧がありません',
    'The board file is damaged. An item is missing its file list.',
    '보드 파일이 손상되었습니다. 항목의 파일 목록이 없습니다.',
    'El archivo del tablero está dañado. Falta la lista de archivos de un elemento.',
    'Файл доски повреждён. У объекта отсутствует список файлов.'
  ],
  invalidLayout: [
    '参考板中的布局无效', '資料ボードの配置が無効です', 'The board layout is invalid',
    '보드 배치가 올바르지 않습니다', 'La distribución del tablero no es válida', 'Неверное расположение объектов на доске'
  ],
  invalidPose: [
    '参考板中的视角设置无效', '資料ボードの視点設定が無効です', 'The board contains invalid view settings',
    '보드의 시점 설정이 올바르지 않습니다', 'Los ajustes de vista del tablero no son válidos',
    'На доске заданы неверные параметры ракурса'
  ],
  missingAsset: [
    '参考板文件损坏，引用的素材不存在', 'ボードファイルが破損しています。参照先の素材がありません',
    'The board file is damaged. A referenced asset is missing.',
    '보드 파일이 손상되었습니다. 연결된 자료가 없습니다.',
    'El archivo del tablero está dañado. Falta un recurso vinculado.',
    'Файл доски повреждён. Один из указанных ресурсов отсутствует.'
  ],
  invalidBoard: [
    '参考板文件损坏或版本不兼容', 'ボードファイルが破損しているか、対応していないバージョンです',
    'The board file is damaged or its version is unsupported',
    '보드 파일이 손상되었거나 지원하지 않는 버전입니다',
    'El archivo del tablero está dañado o su versión no es compatible',
    'Файл доски повреждён или его версия не поддерживается'
  ],
  sizeChanged: [
    '读取期间文件大小发生变化', '読み込み中にファイルサイズが変わりました', 'The file size changed while reading',
    '읽는 동안 파일 크기가 변경되었습니다', 'El tamaño del archivo cambió durante la lectura',
    'Размер файла изменился во время чтения'
  ],
  readAssets: [
    '无法读取参考板素材，请确认文件未被移动或修改后重试',
    'ボードの素材を読み込めません。ファイルが移動または変更されていないことを確認し、もう一度お試しください。',
    'Cannot read the board assets. Check that the file has not been moved or changed and try again.',
    '보드 자료를 읽을 수 없습니다. 파일을 옮기거나 변경하지 않았는지 확인한 후 다시 시도하세요.',
    'No se pudieron leer los recursos del tablero. Comprueba que el archivo no se haya movido ni modificado e inténtalo de nuevo.',
    'Не удалось прочитать ресурсы доски. Убедитесь, что файл не перемещали и не меняли, и повторите попытку.'
  ],
  saveFailed: [
    '无法保存，请检查目标位置和磁盘空间', '保存できません。保存先とディスクの空き容量を確認してください。',
    'Cannot save. Check the destination and available disk space.',
    '저장할 수 없습니다. 저장 위치와 디스크 여유 공간을 확인하세요.',
    'No se pudo guardar. Comprueba la ubicación y el espacio libre en disco.',
    'Не удалось сохранить файл. Проверьте папку назначения и свободное место на диске.'
  ],

  // 限额使用实际检查值填充。文件名通过占位符传入，不把文件名当成翻译键或模板。
  fileLimit: [
    '文件数量过多，请分批导入（最多 {count} 个文件）', 'ファイルが多すぎます。{count} 件以下に分けて読み込んでください。',
    'Too many files. Import up to {count} files at a time.', '파일이 너무 많습니다. 한 번에 최대 {count}개씩 가져오세요.',
    'Hay demasiados archivos. Importa un máximo de {count} por lote.',
    'Слишком много файлов. Импортируйте не более {count} файлов за раз.'
  ],
  sizeLimit: [
    '模型和资源合计超过 {size} MB，请先精简文件', 'モデルと関連ファイルの合計が {size} MiB を超えています。サイズを減らしてください。',
    'The model and its assets exceed {size} MiB. Reduce their size and try again.',
    '모델과 관련 파일의 합계가 {size} MiB를 초과합니다. 파일 크기를 줄여 주세요.',
    'El modelo y sus recursos superan los {size} MiB. Reduce el tamaño de los archivos.',
    'Модель и её ресурсы занимают более {size} МиБ. Уменьшите размер файлов.'
  ],
  unzipFailed: [
    '无法解压 ZIP，请检查文件是否完整且未加密', 'ZIP を解凍できません。破損や暗号化がないか確認してください。',
    'Cannot extract the ZIP. Check that it is complete and not encrypted.',
    'ZIP 압축을 풀 수 없습니다. 파일이 손상되었거나 암호화되지 않았는지 확인하세요.',
    'No se pudo extraer el ZIP. Comprueba que esté completo y sin cifrar.',
    'Не удалось распаковать ZIP. Убедитесь, что архив не повреждён и не зашифрован.'
  ],
  chooseModel: [
    '请选择 GLB、glTF、FBX、OBJ、STL 或 ZIP 模型', 'GLB、glTF、FBX、OBJ、STL または ZIP を選択してください',
    'Choose a GLB, glTF, FBX, OBJ, STL or ZIP file', 'GLB, glTF, FBX, OBJ, STL 또는 ZIP 파일을 선택하세요',
    'Elige un archivo GLB, glTF, FBX, OBJ, STL o ZIP', 'Выберите файл GLB, glTF, FBX, OBJ, STL или ZIP'
  ],
  unpacking: [
    '正在解压模型…', 'モデルを解凍中…', 'Extracting model…', '모델 압축 푸는 중…',
    'Extrayendo modelo…', 'Распаковка модели…'
  ],
  noModelInZip: [
    'ZIP 中未找到 GLB、glTF、FBX、OBJ 或 STL 模型', 'ZIP 内に GLB、glTF、FBX、OBJ、STL のモデルがありません',
    'No GLB, glTF, FBX, OBJ or STL model found in the ZIP',
    'ZIP에 GLB, glTF, FBX, OBJ 또는 STL 모델이 없습니다',
    'El ZIP no contiene ningún modelo GLB, glTF, FBX, OBJ o STL',
    'В ZIP нет моделей GLB, glTF, FBX, OBJ или STL'
  ],

  // 贴图和 MTL 缺失时多数模型仍能预览。这里也单独保留非阻断警告，提醒用户补齐资源。
  missingTexture: [
    '部分贴图未能读取，请将模型和贴图一起导入', '一部のテクスチャを読み込めません。モデルと一緒に読み込んでください。',
    'Some textures could not be read. Import the model and textures together.',
    '일부 텍스처를 읽지 못했습니다. 모델과 텍스처를 함께 가져오세요.',
    'Faltan algunas texturas. Importa el modelo junto con sus texturas.',
    'Не все текстуры загружены. Импортируйте модель вместе с текстурами.'
  ],
  missingResource: [
    '缺少资源 {name}，请拖入完整文件夹或 ZIP', '素材 {name} がありません。フォルダー全体または ZIP をドロップしてください。',
    'Missing resource {name}. Drop the entire folder or ZIP file.',
    '리소스 {name}을(를) 찾을 수 없습니다. 폴더 전체나 ZIP 파일을 끌어다 놓으세요.',
    'Falta el recurso {name}. Arrastra la carpeta completa o el ZIP.',
    'Не найден ресурс {name}. Перетащите папку целиком или ZIP-архив.'
  ],
  missingMaterial: [
    '未找到 MTL 材质文件，已使用默认材质', 'MTL ファイルが見つからないため、既定のマテリアルを使用しています。',
    'No MTL file found. Using the default material.', 'MTL 파일이 없어 기본 재질을 적용했습니다.',
    'No se encontró el archivo MTL. Se usará el material predeterminado.',
    'Файл MTL не найден. Используется стандартный материал.'
  ],
  incompleteStl: [
    'STL 文件不完整，请重新导出', 'STL ファイルが不完全です。再度書き出してください。',
    'The STL file is incomplete. Export it again.', 'STL 파일이 불완전합니다. 다시 내보내세요.',
    'El archivo STL está incompleto. Vuelve a exportarlo.', 'Файл STL неполный. Экспортируйте его заново.'
  ],
  readingModel: [
    '正在读取模型…', 'モデルを読み込み中…', 'Loading model…', '모델 불러오는 중…',
    'Cargando modelo…', 'Загрузка модели…'
  ],
  noGeometry: [
    '模型中没有可显示的几何体', '表示できる形状がモデルにありません', 'The model has no visible geometry',
    '모델에 표시할 형상이 없습니다', 'El modelo no contiene geometría visible', 'В модели нет видимой геометрии'
  ],
  ktx2: [
    '模型需要 KTX2 贴图，请改用普通贴图版本', 'モデルに KTX2 が必要です。通常のテクスチャを使う版を選択してください。',
    'This model requires KTX2 textures. Choose a version with standard textures.',
    'KTX2 텍스처가 필요한 모델입니다. 일반 텍스처를 사용하는 버전을 선택하세요.',
    'Este modelo requiere texturas KTX2. Elige una versión con texturas convencionales.',
    'Модели нужны текстуры KTX2. Выберите версию с обычными текстурами.'
  ],
  readModel: [
    '无法读取 {name}，请检查模型格式和文件完整性', '{name} を読み込めません。モデルの形式とファイルの破損を確認してください。',
    'Cannot read {name}. Check the model format and file integrity.',
    '{name}을(를) 읽을 수 없습니다. 모델 형식과 파일 손상 여부를 확인하세요.',
    'No se puede leer {name}. Comprueba el formato del modelo y la integridad del archivo.',
    'Не удалось прочитать {name}. Проверьте формат модели и целостность файла.'
  ],

  // 图片解码与导出分别报错，避免把输出画布过大误判为源文件损坏。
  readImage: [
    '无法读取图片，请检查文件是否完整', '画像を読み込めません。ファイルが破損していないか確認してください。',
    'Cannot read the image. Check that the file is complete.', '이미지를 읽을 수 없습니다. 파일 손상 여부를 확인하세요.',
    'No se puede leer la imagen. Comprueba que el archivo esté completo.',
    'Не удалось прочитать изображение. Проверьте целостность файла.'
  ],
  encodePng: [
    'PNG 编码失败，请缩小窗口后重试', 'PNG に変換できません。ウィンドウを小さくして再試行してください。',
    'Cannot encode the PNG. Reduce the window size and try again.', 'PNG 인코딩에 실패했습니다. 창을 줄이고 다시 시도하세요.',
    'No se pudo codificar el PNG. Reduce el tamaño de la ventana e inténtalo de nuevo.',
    'Не удалось создать PNG. Уменьшите окно и повторите попытку.'
  ],
  pngCanvas: [
    '无法创建 PNG 画布，请缩小窗口后重试', 'PNG 用キャンバスを作成できません。ウィンドウを小さくして再試行してください。',
    'Cannot create the PNG canvas. Reduce the window size and try again.', 'PNG 캔버스를 만들 수 없습니다. 창을 줄이고 다시 시도하세요.',
    'No se pudo crear el lienzo del PNG. Reduce el tamaño de la ventana e inténtalo de nuevo.',
    'Не удалось создать холст для PNG. Уменьшите окно и повторите попытку.'
  ],
} satisfies Messages
