// 纯静态站点的六种文案集中在此，直接打开 index.html 时也能使用，不需要请求语言包。
// 各语种的截图、步骤、问题和快捷键按相同的顺序排列。切换时只替换原节点的文字，
// 保留当前截图、展开的问题和模型视角。各语言使用应用中的按钮名，快捷键按默认设置列出。
window.ravenGuide = {
  zh: {
    labels: {
      title: 'Ref Raven · 透明 3D 绘画参考窗',
      description: 'Ref Raven 是一款供 Windows 画师使用的透明 3D 参考窗与多图参考板。在线旋转示例模型，学习在 Krita 中粘贴透明 PNG 与描图。',
      features: '功能展示',
      install: '下载安装',
      guide: '使用指南',
      faq: '常见问题',
      home: '个人主页',
      back: '返回个人主页',
      language: '网站语言',
      menu: '导航菜单',
      tool: '3D 绘画参考工具',
      tagline: '把 3D 参考叠在画布上',
      intro: '拖入模型，转到合适的角度。复制透明 PNG 到 Krita，或锁定悬浮窗，直接沿着轮廓描线。',
      download: '下载 Windows 版',
      source: '查看源码',
      live: '实时预览',
      drag: '拖动箱子，试试不同角度',
      canvas: '示例箱子，可拖动旋转',
      normal: '原材质',
      clay: '白模',
      wire: '线框',
      less: '缩小',
      more: '放大',
      reset: '重置角度和缩放',
      export: '下载当前视角的透明 PNG',
      error: '当前浏览器无法启动 3D 预览，已切换为应用截图。',
      fallback: 'Ref Raven 悬浮窗中的示例箱子',
      workspace: '工作区',
      featureTitle: '从摆放参考到落笔',
      workflowBuild: '15 秒操作实录',
      workflowTitle: '把乌鸦放进 Krita 画布',
      workflowDescription: '在资产库里依次选取探险箱、长矛和乌鸦。绕 Y 轴转好角度，复制透明 PNG。在 Krita 按 Ctrl+V 粘贴为新图层，再调整大小和位置。',
      workflowMP4: '下载 MP4',
      workflowGIF: '下载 GIF',
      workflowOpen: '打开 GIF',
      enlarge: '放大查看截图',
      close: '关闭',
      start: '开始使用',
      requirements: 'Windows x64 · 需要支持 WebGL 2 的显卡驱动。',
      versionNote: 'Ref Raven v1.0.0 正式版支持六种语言，点击顶栏地球图标即可切换。在「显示设置」里可自定义快捷键，选择 Blender、Maya 或 3ds Max 操作预设。',
      release: '查看 GitHub Release',
      portable: '解压后直接运行',
      unpack: '下载 Windows 压缩包，解压整个文件夹，双击 win-unpacked 中的 Ref Raven.exe。移动时请保留同目录下的所有文件。',
      access: '此版本未签名。请从项目的 GitHub Releases 页面获取压缩包。',
      build: '从源码启动',
      buildNote: '准备好 Node.js 22.12+ 和 npm，在仓库根目录依次运行以下命令。',
      pack: '要重新生成 Windows 应用目录，运行 npm run package。',
      quick: '快速上手',
      guideTitle: '第一次在 Krita 中使用',
      hotkeys: '默认快捷键',
      help: '帮助'
    },
    photos: [
      {
        title: '透明悬浮窗',
        body: '自由旋转、平移和缩放。切换正交视图检查比例，或用白模、线框和剪影看清结构。',
        alt: '透明悬浮窗中的橙色 3D 箱子、坐标轴和工具栏'
      },
      {
        title: '粘贴到 Krita',
        body: '按 Ctrl+C 复制 PNG 后在 Krita 按 Ctrl+V。图中已隐藏白色背景层，棋盘格标出了粘贴图层的透明区域。',
        alt: 'Krita 画布上的箱子，四周棋盘格表示透明区域'
      },
      {
        title: '多图参考板',
        body: '在另一个窗口排放图片和模型。双击模型调整角度，再把选中的参考送回悬浮窗。用 .raven 文件保存整组素材与排版。',
        alt: '点阵参考板中央的 3D 箱子和左上角的第二张参考图'
      }
    ],
    steps: [
      {
        title: '把参考放到画布上',
        body: '在 Krita 打开画布，启动 Ref Raven，拖动顶栏把悬浮窗移到画布上方。拖入模型或图片，也可以按 Shift+A 打开模型资产库，双击探险箱、乌鸦或长矛。'
      },
      {
        title: '调整角度和大小',
        body: '左键拖动旋转模型，右键拖动平移，滚轮围绕指针缩放。用底部滑块调低不透明度，对照草稿检查轮廓。'
      },
      {
        title: '绕指定轴旋转',
        body: '依次按 R 和 X、Y 或 Z，锁定对应的世界轴。再按一次轴键切换到模型局部轴。移动鼠标或输入角度，按 Enter 确认，按 Esc 取消。'
      },
      {
        title: '粘贴或直接描图',
        body: '在悬浮窗按 Ctrl+C，切回 Krita 按 Ctrl+V 粘贴。想直接描线，就在悬浮窗按 L，让鼠标穿透到画布。按 Ctrl+Alt+R 退出描图。'
      }
    ],
    faq: [
      {
        q: '可以拖入哪些模型和图片？',
        a: '模型支持 GLB、glTF、OBJ/MTL、FBX 和 STL。也可以拖入 ZIP，每个压缩包读取一个模型。图片支持 PNG、JPEG、WebP、BMP、GIF 和 AVIF。'
      },
      {
        q: '模型为什么缺少贴图？',
        a: '优先选择嵌入贴图的 GLB。使用 glTF、OBJ 或 FBX 时，保留原来的文件结构，把模型、材质和贴图所在的整个文件夹拖进来。暂不支持 KTX2 贴图。'
      },
      {
        q: '如何反复使用自己的模型文件夹？',
        a: '按 Shift+A 打开资产库，选择或拖入一个文件夹。可以按文件名或相对路径搜索，双击缩略图加载模型。应用会记住这个文件夹。更换模型或贴图后，点击文件夹旁的刷新按钮。'
      },
      {
        q: '复制的 PNG 会包含画布或工具栏吗？',
        a: 'PNG 只包含悬浮窗范围内的参考，背景透明，不含下方的画布、工具栏或坐标轴。它会保留当前不透明度。如果粘贴后颜色太淡，先把滑块调到 100% 再复制。'
      },
      {
        q: '怎么关闭复制时的闪白和快门声？',
        a: '打开悬浮窗左侧的「显示设置」，可以分别关闭「复制时闪白」和「复制时播放快门声」。这两项只在复制成功后触发。系统启用减少动态效果时会跳过闪白。'
      },
      {
        q: '进入描图后，怎么重新操作悬浮窗？',
        a: '按 Ctrl+Alt+R，或单击 Windows 系统托盘里的乌鸦图标。若其他程序已占用这个快捷键，Ref Raven 会提示冲突并保留窗口控件。'
      },
      {
        q: '怎样导出模型旋转动画？',
        a: '在悬浮窗打开 3D 模型，按 S 进入展示模式（Showcase）。选好背景、局部转轴和每圈时长（3–12 秒），导出循环 GIF 或无声 MP4。按 Ctrl+S 可保存带背景的当前画面为 PNG。'
      },
      {
        q: '参考板上的模型还能转动吗？',
        a: '可以。双击模型调整角度，点击「应用」更新预览。选中模型，点击「送到悬浮窗」即可在画布上继续摆放。'
      },
      {
        q: '参考板工程里保存了什么？',
        a: '在参考板按 Ctrl+S 保存 .raven 工程，素材、视角和排版会一起存入文件。按 Ctrl+O 重新打开。单个模型及其资源合计最多 512 MiB，单批最多 4096 个文件或目录项。'
      }
    ],
    shortcuts: [
      { label: '打开模型资产库', keys: 'Shift+A' },
      { label: '绕指定轴旋转', keys: 'R → X/Y/Z' },
      { label: '打开展示模式', keys: 'S' },
      { label: '悬浮窗重置构图', keys: 'F' },
      { label: '切换透视与正交视图', keys: 'O' },
      { label: '切换悬浮窗置顶', keys: 'P' },
      { label: '复制透明 PNG', keys: 'Ctrl+C' },
      { label: '进入描图', keys: 'L' },
      { label: '退出描图', keys: 'Ctrl+Alt+R' },
      { label: '打开参考板', keys: 'B' },
      { label: '将当前参考加入参考板', keys: 'Ctrl+B' },
      { label: '在参考板中添加素材', keys: 'Ctrl+I' },
      { label: '参考板撤销 / 重做', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  },
  ja: {
    labels: {
      title: 'Ref Raven · 絵描きのための透明な 3D 参考ウィンドウ',
      description: 'Windows で使える透明な 3D 参考ウィンドウと資料ボード。サンプルを回してみたり、Krita に透過 PNG を貼り付ける方法やトレースの手順を確認したりできます。',
      features: '機能',
      install: 'ダウンロード',
      guide: '使い方',
      faq: 'よくある質問',
      home: '作者のサイト',
      back: '作者のサイトに戻る',
      language: 'サイトの言語',
      menu: 'ナビゲーションメニュー',
      tool: '作画用 3D 資料ツール',
      tagline: 'キャンバスに 3D 資料を重ねる',
      intro: 'モデルをドラッグして読み込み、好きな角度に回転。透過 PNG として Krita に貼り付けることも、ウィンドウを固定して輪郭をなぞることもできます。',
      download: 'Windows 版をダウンロード',
      source: 'ソースコード',
      live: 'プレビュー',
      drag: 'ケースをドラッグして回転',
      canvas: 'ドラッグで回転できる 3D ケース',
      normal: '元の色',
      clay: '白模型',
      wire: 'ワイヤー',
      less: '縮小',
      more: '拡大',
      reset: '角度と倍率をリセット',
      export: '現在の角度で透過 PNG をダウンロード',
      error: '3D プレビューを表示できないため、アプリの画面を表示しています。',
      fallback: 'Ref Raven の透明ウィンドウに表示したサンプルケース',
      workspace: '作業画面',
      featureTitle: '資料を配置して描き始めるまで',
      workflowBuild: '15 秒の操作動画',
      workflowTitle: 'Krita にワタリガラスを配置',
      workflowDescription: 'モデル素材でケース、投げ槍、ワタリガラスの順に切り替えます。Y 軸を中心に回して透過 PNG をコピー。Krita で Ctrl+V を押して新しいレイヤーに貼り付け、大きさと位置を調整します。',
      workflowMP4: 'MP4 をダウンロード',
      workflowGIF: 'GIF をダウンロード',
      workflowOpen: 'GIF を開く',
      enlarge: 'スクリーンショットを拡大',
      close: '閉じる',
      start: 'はじめに',
      requirements: 'Windows x64 · WebGL 2 対応のグラフィックスドライバーが必要です。',
      versionNote: 'Ref Raven v1.0.0 正式版は 6 言語に対応しています。上部の地球アイコンで言語を切り替えられます。「表示設定」ではショートカットの変更や、Blender、Maya、3ds Max の操作プリセットの選択ができます。',
      release: 'GitHub のリリースを見る',
      portable: '解凍してそのまま起動',
      unpack: 'Windows 版の ZIP をすべて解凍し、win-unpacked 内の Ref Raven.exe をダブルクリックします。移動するときはフォルダーごと移動してください。',
      access: 'このバージョンには電子署名がありません。プロジェクトの GitHub Releases からダウンロードしてください。',
      build: 'ソースから起動',
      buildNote: 'Node.js 22.12 以上と npm を用意し、リポジトリのルートで次のコマンドを順番に実行します。',
      pack: 'Windows アプリのフォルダーを作成するには npm run package を実行します。',
      quick: 'クイックガイド',
      guideTitle: 'Krita で初めて使うときは',
      hotkeys: '既定のショートカット',
      help: 'ヘルプ'
    },
    photos: [
      {
        title: '透明ウィンドウ',
        body: '回転、移動、拡大・縮小は自由自在。平行投影で比率を確認したり、白模型やワイヤーフレーム、シルエットで形を把握したりできます。',
        alt: '透明ウィンドウ内のオレンジ色の 3D ケースと座標軸、ツールバー'
      },
      {
        title: 'Krita に貼り付ける',
        body: 'Ctrl+C で PNG をコピーし、Krita で Ctrl+V を押します。白い背景レイヤーを非表示にすると、透明な部分が市松模様になります。',
        alt: 'Krita のキャンバスに貼り付けたケースと周囲の透明部分'
      },
      {
        title: '資料ボード',
        body: '別のウィンドウに画像やモデルを並べておけます。モデルをダブルクリックして角度を変え、透明ウィンドウに送ります。素材と配置はまとめて .raven ファイルに保存できます。',
        alt: '資料ボードの中央にある 3D ケースと左上のもう一枚の資料'
      }
    ],
    steps: [
      {
        title: 'キャンバスに資料を重ねる',
        body: 'Krita でキャンバスを開き、Ref Raven を起動します。タイトルバーをドラッグしてキャンバスに重ね、モデルや画像をドロップします。Shift+A でモデル素材を開き、ケース、ワタリガラス、投げ槍のいずれかをダブルクリックしても試せます。'
      },
      {
        title: '角度と大きさを調整する',
        body: '左ドラッグで回転、右ドラッグで移動、ホイールでポインターを中心に拡大・縮小します。下のスライダーで不透明度を下げると、下描きと輪郭を合わせやすくなります。'
      },
      {
        title: '軸を指定して回転する',
        body: 'R の後に X、Y、Z のいずれかを押すと、ワールド座標の軸に固定できます。同じ軸のキーをもう一度押すとモデルのローカル軸に切り替わります。マウスを動かすか角度を入力し、Enter で確定、Esc で取り消します。'
      },
      {
        title: '貼り付けるか、直接なぞる',
        body: '透明ウィンドウで Ctrl+C を押し、Krita に戻って Ctrl+V で貼り付けます。直接なぞる場合は、透明ウィンドウで L を押すとマウス操作が下のキャンバスに届きます。Ctrl+Alt+R で解除します。'
      }
    ],
    faq: [
      {
        q: 'どのモデルや画像を読み込めますか？',
        a: 'モデルは GLB、glTF、OBJ/MTL、FBX、STL に対応しています。ZIP は 1 ファイルにつき 1 モデルを読み込みます。画像は PNG、JPEG、WebP、BMP、GIF、AVIF が使えます。'
      },
      {
        q: 'テクスチャが表示されないのはなぜですか？',
        a: 'テクスチャを埋め込んだ GLB がおすすめです。glTF、OBJ、FBX の場合は、元のフォルダー構成を保ち、モデル、マテリアル、テクスチャを含むフォルダーごとドロップしてください。KTX2 は未対応です。'
      },
      {
        q: '自分のモデルのフォルダーを繰り返し使うには？',
        a: 'Shift+A でモデル素材を開き、フォルダーを 1 つ選択するかドロップします。ファイル名や相対パスで検索し、サムネイルをダブルクリックして読み込みます。フォルダーは次回も使えます。モデルやテクスチャを入れ替えたら、フォルダー横の更新ボタンを押してください。'
      },
      {
        q: 'コピーした PNG にキャンバスやツールバーも入りますか？',
        a: '透明ウィンドウ内に見えている資料だけが透過 PNG になります。下のキャンバス、ツールバー、座標軸は含みません。不透明度はそのまま反映されるため、薄すぎる場合は 100% に戻してコピーしてください。'
      },
      {
        q: 'コピー時のフラッシュやシャッター音を消せますか？',
        a: '左側の「表示設定」で「コピー時に画面を白く光らせる」と「コピー時にシャッター音を鳴らす」を個別にオフにできます。どちらもコピー成功時のみ作動します。システムで動きを減らす設定が有効な場合は画面が光りません。'
      },
      {
        q: 'トレース中に透明ウィンドウを再び操作するには？',
        a: 'Ctrl+Alt+R を押すか、Windows の通知領域にあるカラスのアイコンをクリックします。別のアプリがこのキーを使用中の場合は警告が出て、ウィンドウは操作できる状態のままです。'
      },
      {
        q: '回転アニメーションを書き出すには？',
        a: '3D モデルを開いて S を押すと、ショーケースが開きます。背景、ローカル軸、1 回転の時間（3～12 秒）を選び、ループ GIF または無音の MP4 として書き出します。Ctrl+S で現在のフレームを背景付きの PNG として保存できます。'
      },
      {
        q: '資料ボードでもモデルを回転できますか？',
        a: 'はい。モデルをダブルクリックして角度を変え、「適用」でプレビューを更新します。モデルを選択して「フローティングウィンドウに送る」を押すと、キャンバス上で引き続き調整できます。'
      },
      {
        q: '資料ボードには何が保存されますか？',
        a: 'ボード上で Ctrl+S を押すと、素材と視点、配置を 1 つの .raven ファイルに保存します。Ctrl+O で開き直せます。1 モデルと関連ファイルの合計は 512 MiB まで、1 回の読み込みはファイルとフォルダー合わせて 4,096 件までです。'
      }
    ],
    shortcuts: [
      { label: 'モデル素材を開く', keys: 'Shift+A' },
      { label: '軸を指定して回転', keys: 'R → X/Y/Z' },
      { label: 'ショーケースを開く', keys: 'S' },
      { label: '透明ウィンドウの構図をリセット', keys: 'F' },
      { label: '透視投影と平行投影の切り替え', keys: 'O' },
      { label: '最前面表示の切り替え', keys: 'P' },
      { label: '透過 PNG をコピー', keys: 'Ctrl+C' },
      { label: 'トレース開始', keys: 'L' },
      { label: 'トレース終了', keys: 'Ctrl+Alt+R' },
      { label: '資料ボードを開く', keys: 'B' },
      { label: '現在の資料をボードに送る', keys: 'Ctrl+B' },
      { label: 'ボードにファイルを追加', keys: 'Ctrl+I' },
      { label: 'ボードで元に戻す / やり直す', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  },
  en: {
    labels: {
      title: 'Ref Raven · A transparent 3D overlay for artists',
      description: 'A transparent 3D overlay and reference board for Windows artists. Rotate a model online and learn to paste a transparent PNG or trace in Krita.',
      features: 'Features',
      install: 'Install',
      guide: 'Guide',
      faq: 'FAQ',
      home: 'Homepage',
      back: 'Back to homepage',
      language: 'Site language',
      menu: 'Navigation menu',
      tool: '3D REFERENCE TOOL',
      tagline: '3D references over your canvas',
      intro: 'Drop in a model and find your angle. Paste a transparent PNG into Krita, or lock the overlay and trace the silhouette on your canvas.',
      download: 'Download for Windows',
      source: 'View source',
      live: 'LIVE PREVIEW',
      drag: 'Drag the case to rotate',
      canvas: 'Interactive 3D case, drag to rotate',
      normal: 'Color',
      clay: 'Clay',
      wire: 'Wire',
      less: 'Zoom out',
      more: 'Zoom in',
      reset: 'Reset angle and zoom',
      export: 'Download this view as a transparent PNG',
      error: '3D preview unavailable. Showing an app screenshot.',
      fallback: 'The sample case in the Ref Raven overlay',
      workspace: 'WORKSPACE',
      featureTitle: 'From reference to first stroke',
      workflowBuild: '15-second demo',
      workflowTitle: 'Bring the raven into Krita',
      workflowDescription: 'Switch from the case to the spear, then the raven in the model library. Rotate around the Y axis and copy a transparent PNG. In Krita, press Ctrl+V to paste it as a new layer, then resize and position it.',
      workflowMP4: 'Download MP4',
      workflowGIF: 'Download GIF',
      workflowOpen: 'Open GIF',
      enlarge: 'Enlarge screenshot',
      close: 'Close',
      start: 'GET STARTED',
      requirements: 'Windows x64 · Requires a graphics driver with WebGL 2 support.',
      versionNote: 'Ref Raven v1.0.0 is available in six languages. Use the globe in the top bar to switch languages. In Display settings, customize shortcuts and choose Blender, Maya or 3ds Max navigation.',
      release: 'View GitHub release',
      portable: 'Unzip and launch',
      unpack: 'Extract the entire Windows ZIP. Open win-unpacked and double-click Ref Raven.exe. Keep the folder together if you move it.',
      access: 'This build is unsigned. Download it from the project’s GitHub Releases page.',
      build: 'Run from source',
      buildNote: 'Install Node.js 22.12+ and npm, then run these commands in the repository root.',
      pack: 'Run npm run package to build the Windows application folder.',
      quick: 'QUICK GUIDE',
      guideTitle: 'Your first session in Krita',
      hotkeys: 'Default shortcuts',
      help: 'HELP'
    },
    photos: [
      {
        title: 'Transparent overlay',
        body: 'Rotate, pan and zoom. Check proportions in orthographic view, or study the form in clay, wireframe or silhouette mode.',
        alt: 'Orange 3D case with axes and toolbars in the transparent overlay'
      },
      {
        title: 'Paste into Krita',
        body: 'Press Ctrl+C to copy a PNG and Ctrl+V to paste it into Krita. With the white layer hidden, the checkerboard shows the transparent area around the model.',
        alt: 'Case pasted onto a Krita canvas with a transparent checkerboard background'
      },
      {
        title: 'Reference board',
        body: 'Arrange images and models in a second window. Double-click a model to edit its view, then send it to the overlay. Save the assets and layout together in a .raven file.',
        alt: 'A 3D case in the center of the board with a second reference at the top left'
      }
    ],
    steps: [
      {
        title: 'Place a reference over your canvas',
        body: 'Open a canvas in Krita and launch Ref Raven. Drag the title bar to move the overlay over your canvas. Drop in a model or image, or press Shift+A to open the model library and double-click the case, raven or spear.'
      },
      {
        title: 'Find the right angle',
        body: 'Left-drag to rotate the model, right-drag to pan, and scroll to zoom around the pointer. Lower the opacity with the bottom slider to line up the edges with your sketch.'
      },
      {
        title: 'Rotate around one axis',
        body: 'Press R, then X, Y or Z to lock a world axis. Press the same axis key again to use the model’s local axis. Move the mouse or type an angle. Press Enter to confirm or Esc to cancel.'
      },
      {
        title: 'Paste or trace',
        body: 'Press Ctrl+C in the overlay, switch to Krita and press Ctrl+V. To trace directly, press L in the overlay to pass mouse input through to the canvas. Press Ctrl+Alt+R to exit.'
      }
    ],
    faq: [
      {
        q: 'Which models and images can I drop in?',
        a: 'Ref Raven opens GLB, glTF, OBJ/MTL, FBX and STL models. You can also drop in a ZIP file to load one model per archive. Supported image formats include PNG, JPEG, WebP, BMP, GIF and AVIF.'
      },
      {
        q: 'Why are textures missing?',
        a: 'Choose a GLB with embedded textures when possible. For glTF, OBJ or FBX, keep the folder structure intact and drop in the entire folder containing the model, materials and textures. KTX2 textures are currently unsupported.'
      },
      {
        q: 'How do I reuse a folder of models?',
        a: 'Press Shift+A to open the model library. Choose a folder or drag one in. Search by file name or relative path and double-click a thumbnail to load a model. Ref Raven remembers the folder. After replacing a model or texture, click the refresh button beside the folder.'
      },
      {
        q: 'Will the PNG include my canvas or the toolbars?',
        a: 'The PNG contains only the visible portion of your reference on a transparent background. It leaves out the canvas underneath, the toolbars and the axes. If the result looks faint, set opacity to 100% and copy again.'
      },
      {
        q: 'Can I turn off the flash and shutter sound?',
        a: 'In Display settings on the left, turn off Flash on copy and Shutter sound on copy independently. Both effects run only after a successful copy. Ref Raven skips the flash when your system requests reduced motion.'
      },
      {
        q: 'How do I get the controls back after tracing?',
        a: 'Press Ctrl+Alt+R or click the raven icon in the Windows system tray. If another app already uses this shortcut, Ref Raven warns you and keeps the controls visible.'
      },
      {
        q: 'How do I export a turntable animation?',
        a: 'Open a 3D model in the overlay and press S to open Showcase. Pick a background, a local axis and a duration of 3–12 seconds per turn. Export a looping GIF or silent MP4. Press Ctrl+S to save the current frame and background as a PNG.'
      },
      {
        q: 'Can I still rotate models on the board?',
        a: 'Yes. Double-click a model to change the angle, then click Apply to update the preview. Select the model and click Send to overlay to position it over your canvas.'
      },
      {
        q: 'What does a saved board contain?',
        a: 'Press Ctrl+S on the board to save a .raven project with the original assets, views and layout. Press Ctrl+O to reopen it. Each model and its assets can total up to 512 MiB. Each import accepts up to 4,096 files or folder entries.'
      }
    ],
    shortcuts: [
      { label: 'Open the model library', keys: 'Shift+A' },
      { label: 'Lock a rotation axis', keys: 'R → X/Y/Z' },
      { label: 'Open Showcase', keys: 'S' },
      { label: 'Reset the overlay view', keys: 'F' },
      { label: 'Toggle orthographic view', keys: 'O' },
      { label: 'Toggle always on top', keys: 'P' },
      { label: 'Copy a transparent PNG', keys: 'Ctrl+C' },
      { label: 'Start tracing', keys: 'L' },
      { label: 'Exit tracing', keys: 'Ctrl+Alt+R' },
      { label: 'Open the board', keys: 'B' },
      { label: 'Send the reference to the board', keys: 'Ctrl+B' },
      { label: 'Add files to the board', keys: 'Ctrl+I' },
      { label: 'Undo / redo on the board', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  },
  ko: {
    labels: {
      title: 'Ref Raven · 그림 작업을 위한 투명 3D 참고 창',
      description: 'Windows용 투명 3D 참고 창과 레퍼런스 보드입니다. 예제 모델을 직접 돌려 보고 Krita에서 투명 PNG를 붙여 넣거나 선을 따라 그리는 방법을 알아보세요.',
      features: '주요 기능',
      install: '다운로드',
      guide: '사용 방법',
      faq: '자주 묻는 질문',
      home: '개인 홈페이지',
      back: '개인 홈페이지로 돌아가기',
      language: '사이트 언어',
      menu: '탐색 메뉴',
      tool: '그림 작업용 3D 참고 도구',
      tagline: '캔버스 위에 3D 모델을 겹쳐 보세요',
      intro: '모델을 끌어와 원하는 각도로 돌려 보세요. 투명 PNG를 Krita에 붙여 넣거나 참고 창을 고정하고 윤곽선을 바로 따라 그릴 수 있습니다.',
      download: 'Windows용 다운로드',
      source: '소스 코드 보기',
      live: '실시간 미리 보기',
      drag: '상자를 드래그해서 돌려 보세요',
      canvas: '드래그해서 회전할 수 있는 3D 상자',
      normal: '원본',
      clay: '클레이',
      wire: '와이어',
      less: '축소',
      more: '확대',
      reset: '각도와 배율 초기화',
      export: '현재 시점을 투명 PNG로 다운로드',
      error: '3D 미리 보기를 실행할 수 없어 앱 화면을 대신 표시합니다.',
      fallback: 'Ref Raven 참고 창에 표시된 예제 상자',
      workspace: '작업 화면',
      featureTitle: '참고 자료 배치부터 첫 획까지',
      workflowBuild: '15초 사용 영상',
      workflowTitle: 'Krita 캔버스에 큰까마귀 배치하기',
      workflowDescription: '모델 라이브러리에서 케이스, 투창, 큰까마귀를 차례로 선택하세요. Y축을 중심으로 돌려 각도를 맞춘 뒤 투명 PNG를 복사하세요. Krita에서 Ctrl+V로 새 레이어에 붙여넣고 크기와 위치를 조절하세요.',
      workflowMP4: 'MP4 다운로드',
      workflowGIF: 'GIF 다운로드',
      workflowOpen: 'GIF 열기',
      enlarge: '스크린샷 확대',
      close: '닫기',
      start: '시작하기',
      requirements: 'Windows x64 · WebGL 2를 지원하는 그래픽 드라이버가 필요합니다.',
      versionNote: 'Ref Raven v1.0.0 정식 버전은 6개 언어를 지원합니다. 상단 지구본 아이콘으로 언어를 바꾸세요. ‘표시 설정’에서 단축키를 변경하고 Blender, Maya, 3ds Max 조작 프리셋을 선택할 수 있습니다.',
      release: 'GitHub 릴리스 보기',
      portable: '압축을 풀고 바로 실행',
      unpack: 'Windows용 ZIP 파일 전체를 압축 해제한 다음 win-unpacked 폴더의 Ref Raven.exe를 두 번 클릭하세요. 다른 곳으로 옮길 때는 폴더 전체를 함께 이동하세요.',
      access: '이 버전은 디지털 서명이 없습니다. 프로젝트의 GitHub Releases 페이지에서 다운로드하세요.',
      build: '소스 코드에서 실행',
      buildNote: 'Node.js 22.12 이상과 npm을 설치하고 저장소 최상위 폴더에서 다음 명령을 순서대로 실행하세요.',
      pack: 'Windows용 앱 폴더를 만들려면 npm run package를 실행하세요.',
      quick: '빠른 시작',
      guideTitle: 'Krita에서 처음 사용하기',
      hotkeys: '기본 단축키',
      help: '도움말'
    },
    photos: [
      {
        title: '투명 참고 창',
        body: '모델을 회전하거나 이동하고 배율을 바꿔 보세요. 직교 투영으로 비율을 확인하고 클레이, 와이어프레임, 실루엣 모드로 형태를 살펴볼 수 있습니다.',
        alt: '투명 참고 창 안의 주황색 3D 상자와 좌표축, 도구 모음'
      },
      {
        title: 'Krita에 붙여넣기',
        body: 'Ctrl+C로 PNG를 복사하고 Krita에서 Ctrl+V를 누르세요. 흰색 배경 레이어를 숨기면 투명한 영역이 체크무늬로 표시됩니다.',
        alt: 'Krita 캔버스에 붙여 넣은 상자와 주변의 투명 영역'
      },
      {
        title: '레퍼런스 보드',
        body: '별도 창에 이미지와 모델을 배치하세요. 모델을 두 번 클릭해 각도를 조정한 후 참고 창으로 보낼 수 있습니다. 자료와 배치는 하나의 .raven 파일로 저장됩니다.',
        alt: '보드 중앙의 3D 상자와 왼쪽 위의 두 번째 참고 자료'
      }
    ],
    steps: [
      {
        title: '캔버스 위에 참고 자료 놓기',
        body: 'Krita에서 캔버스를 열고 Ref Raven을 실행하세요. 제목 표시줄을 끌어 참고 창을 캔버스 위로 옮기고 모델이나 이미지를 끌어다 놓으세요. Shift+A로 모델 라이브러리를 열고 케이스, 큰까마귀, 투창 중 하나를 두 번 클릭해도 됩니다.'
      },
      {
        title: '각도와 크기 조절하기',
        body: '마우스 왼쪽 버튼을 누르고 드래그하면 회전하고 오른쪽 버튼으로 드래그하면 이동합니다. 휠을 돌리면 포인터를 중심으로 확대하거나 축소합니다. 아래쪽 슬라이더로 불투명도를 낮춰 스케치와 윤곽을 맞춰 보세요.'
      },
      {
        title: '회전축 지정하기',
        body: 'R을 누른 다음 X, Y, Z 중 하나를 눌러 월드 축을 고정하세요. 같은 축 키를 한 번 더 누르면 모델의 로컬 축으로 바뀝니다. 마우스를 움직이거나 각도를 입력한 뒤 Enter로 확정하거나 Esc로 취소하세요.'
      },
      {
        title: '붙여 넣거나 직접 따라 그리기',
        body: '참고 창에서 Ctrl+C를 누른 다음 Krita로 돌아가 Ctrl+V로 붙여 넣으세요. 참고 창에서 L을 누르면 마우스 입력이 아래 캔버스로 전달되어 바로 따라 그릴 수 있습니다. Ctrl+Alt+R로 종료하세요.'
      }
    ],
    faq: [
      {
        q: '어떤 모델과 이미지를 불러올 수 있나요?',
        a: '모델은 GLB, glTF, OBJ/MTL, FBX, STL을 지원합니다. ZIP 파일은 압축 파일 하나당 모델 하나를 불러옵니다. 이미지 형식은 PNG, JPEG, WebP, BMP, GIF, AVIF를 지원합니다.'
      },
      {
        q: '모델에 텍스처가 보이지 않아요.',
        a: '텍스처가 포함된 GLB를 권장합니다. glTF, OBJ, FBX는 원래 폴더 구조를 유지한 채 모델과 재질, 텍스처가 들어 있는 폴더 전체를 끌어다 놓으세요. KTX2 텍스처는 아직 지원하지 않습니다.'
      },
      {
        q: '모델 폴더를 다음에도 사용하려면 어떻게 하나요?',
        a: 'Shift+A로 모델 라이브러리를 열고 폴더 하나를 선택하거나 끌어다 놓으세요. 파일 이름이나 상대 경로로 검색한 뒤 썸네일을 두 번 클릭해 모델을 여세요. 앱은 이 폴더를 기억합니다. 모델이나 텍스처를 교체한 후에는 폴더 옆의 새로 고침 버튼을 누르세요.'
      },
      {
        q: '복사한 PNG에 캔버스나 도구 모음도 포함되나요?',
        a: '참고 창 안에 보이는 자료만 투명 배경의 PNG로 복사됩니다. 아래 캔버스와 도구 모음, 좌표축은 제외됩니다. 현재 불투명도도 반영되므로 이미지가 너무 흐리면 100%로 맞추고 다시 복사하세요.'
      },
      {
        q: '복사할 때 화면 깜박임과 셔터음을 끌 수 있나요?',
        a: '왼쪽 ‘표시 설정’에서 ‘복사 시 화면 깜박임’과 ‘복사 시 셔터음’을 따로 끌 수 있습니다. 두 효과는 복사에 성공했을 때만 작동합니다. 시스템에서 동작 줄이기를 켜면 화면이 깜박이지 않습니다.'
      },
      {
        q: '따라 그리기를 마친 뒤 참고 창을 다시 조작하려면 어떻게 하나요?',
        a: 'Ctrl+Alt+R을 누르거나 Windows 알림 영역의 까마귀 아이콘을 클릭하세요. 다른 앱에서 이 단축키를 쓰고 있다면 Ref Raven이 충돌을 알리고 창을 계속 조작할 수 있도록 유지합니다.'
      },
      {
        q: '회전 애니메이션은 어떻게 내보내나요?',
        a: '참고 창에 3D 모델을 열고 S를 눌러 쇼케이스를 여세요. 배경, 로컬 회전축, 한 바퀴에 걸리는 시간(3~12초)을 정하고 반복 재생 GIF 또는 무음 MP4로 내보내세요. Ctrl+S를 누르면 현재 화면을 배경과 함께 PNG로 저장합니다.'
      },
      {
        q: '보드에서도 모델을 회전할 수 있나요?',
        a: '네. 모델을 두 번 클릭해 각도를 조정한 뒤 ‘적용’을 누르면 미리 보기가 바뀝니다. 모델을 선택하고 ‘플로팅 창으로 보내기’를 누르면 캔버스 위에서 계속 조정할 수 있습니다.'
      },
      {
        q: '보드 파일에는 무엇이 저장되나요?',
        a: '보드에서 Ctrl+S를 누르면 원본 자료와 시점, 배치가 .raven 파일에 저장됩니다. Ctrl+O로 다시 열 수 있습니다. 모델 하나와 관련 파일의 총용량은 최대 512 MiB이며 한 번에 파일과 폴더를 합해 최대 4,096개까지 가져올 수 있습니다.'
      }
    ],
    shortcuts: [
      { label: '모델 라이브러리 열기', keys: 'Shift+A' },
      { label: '회전축 고정', keys: 'R → X/Y/Z' },
      { label: '쇼케이스 열기', keys: 'S' },
      { label: '참고 창 구도 초기화', keys: 'F' },
      { label: '원근 투영과 직교 투영 전환', keys: 'O' },
      { label: '항상 위에 표시 전환', keys: 'P' },
      { label: '투명 PNG 복사', keys: 'Ctrl+C' },
      { label: '따라 그리기 시작', keys: 'L' },
      { label: '따라 그리기 종료', keys: 'Ctrl+Alt+R' },
      { label: '레퍼런스 보드 열기', keys: 'B' },
      { label: '현재 자료를 보드로 보내기', keys: 'Ctrl+B' },
      { label: '보드에 파일 추가', keys: 'Ctrl+I' },
      { label: '보드에서 실행 취소 / 다시 실행', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  },
  es: {
    labels: {
      title: 'Ref Raven · Ventana 3D transparente para artistas',
      description: 'Ventana 3D transparente y tablero de referencias para dibujar en Windows. Gira un modelo en línea y aprende a pegar un PNG transparente o calcar en Krita.',
      features: 'Funciones',
      install: 'Descarga',
      guide: 'Guía',
      faq: 'Preguntas frecuentes',
      home: 'Página personal',
      back: 'Volver a la página personal',
      language: 'Idioma del sitio',
      menu: 'Menú de navegación',
      tool: 'REFERENCIAS 3D PARA DIBUJO',
      tagline: 'Referencias 3D sobre tu lienzo',
      intro: 'Arrastra un modelo y gíralo hasta encontrar el ángulo ideal. Pégalo en Krita como PNG transparente o fija la ventana y calca el contorno sobre el lienzo.',
      download: 'Descargar para Windows',
      source: 'Ver código',
      live: 'VISTA PREVIA',
      drag: 'Arrastra el maletín para girarlo',
      canvas: 'Maletín 3D interactivo. Arrastra para girarlo.',
      normal: 'Color',
      clay: 'Arcilla',
      wire: 'Malla',
      less: 'Alejar',
      more: 'Acercar',
      reset: 'Restablecer ángulo y zoom',
      export: 'Descargar esta vista como PNG transparente',
      error: 'No se pudo iniciar la vista 3D. Se muestra una captura de la aplicación.',
      fallback: 'Maletín de ejemplo en la ventana de Ref Raven',
      workspace: 'ESPACIO DE TRABAJO',
      featureTitle: 'De la referencia al primer trazo',
      workflowBuild: 'Demostración de 15 segundos',
      workflowTitle: 'Coloca el cuervo en el lienzo de Krita',
      workflowDescription: 'En la biblioteca, pasa del maletín a la lanza y luego al cuervo. Gíralo sobre el eje Y y copia un PNG transparente. En Krita, pulsa Ctrl+V para pegarlo en una capa nueva y ajusta su tamaño y posición.',
      workflowMP4: 'Descargar MP4',
      workflowGIF: 'Descargar GIF',
      workflowOpen: 'Abrir GIF',
      enlarge: 'Ampliar captura de pantalla',
      close: 'Cerrar',
      start: 'PRIMEROS PASOS',
      requirements: 'Windows x64 · Necesitas un controlador gráfico compatible con WebGL 2.',
      versionNote: 'Ref Raven v1.0.0 está disponible en seis idiomas. Para cambiar de idioma, pulsa el globo de la barra superior. En «Ajustes de visualización» puedes personalizar los atajos y elegir los controles de Blender, Maya o 3ds Max.',
      release: 'Ver versión en GitHub',
      portable: 'Descomprime y ejecuta',
      unpack: 'Extrae todo el ZIP para Windows. Abre la carpeta win-unpacked y haz doble clic en Ref Raven.exe. Si cambias la aplicación de sitio, mueve la carpeta completa.',
      access: 'Esta versión no tiene firma digital. Descárgala desde la sección Releases del proyecto en GitHub.',
      build: 'Ejecutar desde el código fuente',
      buildNote: 'Instala Node.js 22.12 o posterior y npm. Ejecuta estos comandos en orden desde la raíz del repositorio.',
      pack: 'Para generar la carpeta de la aplicación para Windows, ejecuta npm run package.',
      quick: 'GUÍA RÁPIDA',
      guideTitle: 'Tu primera sesión en Krita',
      hotkeys: 'Atajos predeterminados',
      help: 'AYUDA'
    },
    photos: [
      {
        title: 'Ventana transparente',
        body: 'Gira, desplaza y amplía el modelo. Comprueba las proporciones en vista ortográfica o estudia la forma en los modos de arcilla, malla o silueta.',
        alt: 'Maletín 3D naranja con ejes y barras de herramientas en la ventana transparente'
      },
      {
        title: 'Pegar en Krita',
        body: 'Copia el PNG con Ctrl+C y pégalo en Krita con Ctrl+V. Al ocultar la capa blanca, la cuadrícula muestra las zonas transparentes alrededor del modelo.',
        alt: 'Maletín pegado en un lienzo de Krita con la cuadrícula de transparencia alrededor'
      },
      {
        title: 'Tablero de referencias',
        body: 'Organiza imágenes y modelos en otra ventana. Haz doble clic en un modelo para ajustar el ángulo y envíalo a la ventana flotante. Guarda los archivos y su distribución en un proyecto .raven.',
        alt: 'Maletín 3D en el centro del tablero y otra referencia en la esquina superior izquierda'
      }
    ],
    steps: [
      {
        title: 'Coloca la referencia sobre el lienzo',
        body: 'Abre un lienzo en Krita e inicia Ref Raven. Arrastra la barra de título para colocar la ventana sobre el lienzo. Suelta un modelo o una imagen, o pulsa Shift+A para abrir la biblioteca de modelos y haz doble clic en el maletín, el cuervo o la lanza.'
      },
      {
        title: 'Ajusta el ángulo y el tamaño',
        body: 'Arrastra con el botón izquierdo para girar y con el derecho para desplazar. Usa la rueda para acercar o alejar la vista alrededor del puntero. Reduce la opacidad con el control inferior para alinear el contorno con tu boceto.'
      },
      {
        title: 'Gira sobre un eje',
        body: 'Pulsa R y luego X, Y o Z para fijar un eje global. Repite la tecla del eje para usar el eje local del modelo. Mueve el ratón o escribe un ángulo. Pulsa Enter para confirmar o Esc para cancelar.'
      },
      {
        title: 'Pega o calca',
        body: 'Pulsa Ctrl+C en la ventana flotante y Ctrl+V en Krita. Para calcar directamente, pulsa L en la ventana flotante. Así podrás dibujar en el lienzo que hay debajo. Pulsa Ctrl+Alt+R para salir.'
      }
    ],
    faq: [
      {
        q: '¿Qué modelos e imágenes puedo importar?',
        a: 'Ref Raven admite modelos GLB, glTF, OBJ/MTL, FBX y STL. También puedes arrastrar un ZIP para cargar un modelo por archivo comprimido. Los formatos de imagen admitidos son PNG, JPEG, WebP, BMP, GIF y AVIF.'
      },
      {
        q: '¿Por qué faltan las texturas?',
        a: 'Si es posible, elige un GLB con texturas integradas. Para glTF, OBJ o FBX, conserva la estructura original y arrastra la carpeta completa con el modelo, los materiales y las texturas. Las texturas KTX2 aún no son compatibles.'
      },
      {
        q: '¿Cómo reutilizo una carpeta de modelos?',
        a: 'Pulsa Shift+A para abrir la biblioteca de modelos. Elige una carpeta o arrástrala a la biblioteca. Busca por nombre de archivo o ruta relativa y haz doble clic en una miniatura para abrir el modelo. Ref Raven recuerda la carpeta. Si cambias un modelo o una textura, pulsa el botón de actualización junto a la carpeta.'
      },
      {
        q: '¿El PNG incluye el lienzo o las barras de herramientas?',
        a: 'Solo se copia la parte visible de la referencia sobre un fondo transparente. El lienzo, las barras de herramientas y los ejes quedan fuera. Se conserva la opacidad actual. Si la imagen queda muy tenue, súbela al 100 % y vuelve a copiar.'
      },
      {
        q: '¿Puedo desactivar el destello y el sonido del obturador?',
        a: 'En «Ajustes de visualización», a la izquierda, puedes desactivar por separado «Destello al copiar» y «Sonido de obturador al copiar». Solo se activan si la copia se completa correctamente. Si el sistema tiene activada la reducción de movimiento, se omite el destello.'
      },
      {
        q: '¿Cómo recupero los controles después de calcar?',
        a: 'Pulsa Ctrl+Alt+R o haz clic en el icono del cuervo en la bandeja del sistema de Windows. Si otra aplicación ya usa ese atajo, Ref Raven te avisa y mantiene los controles visibles.'
      },
      {
        q: '¿Cómo exporto una animación de giro?',
        a: 'Abre un modelo 3D en la ventana flotante y pulsa S para abrir «Exhibición». Elige el fondo, un eje local y la duración de cada vuelta (3–12 segundos). Exporta un GIF en bucle o un MP4 sin sonido. Con Ctrl+S puedes guardar el fotograma actual con su fondo en PNG.'
      },
      {
        q: '¿Puedo girar modelos en el tablero?',
        a: 'Sí. Haz doble clic en el modelo, cambia el ángulo y pulsa «Aplicar» para actualizar la vista previa. Para seguir ajustándolo sobre el lienzo, selecciona el modelo y pulsa «Enviar a ventana flotante».'
      },
      {
        q: '¿Qué incluye un proyecto del tablero?',
        a: 'En el tablero, pulsa Ctrl+S para guardar los archivos originales, las vistas y la distribución en un proyecto .raven. Pulsa Ctrl+O para abrirlo de nuevo. Cada modelo y sus recursos pueden sumar hasta 512 MiB. Puedes importar hasta 4096 archivos o carpetas por lote.'
      }
    ],
    shortcuts: [
      { label: 'Abrir la biblioteca de modelos', keys: 'Shift+A' },
      { label: 'Fijar el eje de giro', keys: 'R → X/Y/Z' },
      { label: 'Abrir Exhibición', keys: 'S' },
      { label: 'Restablecer la vista', keys: 'F' },
      { label: 'Alternar perspectiva y vista ortográfica', keys: 'O' },
      { label: 'Alternar siempre visible', keys: 'P' },
      { label: 'Copiar PNG transparente', keys: 'Ctrl+C' },
      { label: 'Empezar a calcar', keys: 'L' },
      { label: 'Salir del modo de calco', keys: 'Ctrl+Alt+R' },
      { label: 'Abrir el tablero', keys: 'B' },
      { label: 'Enviar la referencia al tablero', keys: 'Ctrl+B' },
      { label: 'Añadir archivos al tablero', keys: 'Ctrl+I' },
      { label: 'Deshacer / rehacer en el tablero', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  },
  ru: {
    labels: {
      title: 'Ref Raven · Прозрачное окно с 3D-референсами для художников',
      description: 'Прозрачное окно с 3D-моделями и доска референсов для Windows. Поверните модель в браузере и узнайте, как вставить PNG с прозрачным фоном или обвести контур в Krita.',
      features: 'Возможности',
      install: 'Скачать',
      guide: 'Как пользоваться',
      faq: 'Вопросы',
      home: 'Сайт автора',
      back: 'На сайт автора',
      language: 'Язык сайта',
      menu: 'Меню навигации',
      tool: '3D-РЕФЕРЕНСЫ ДЛЯ РИСОВАНИЯ',
      tagline: '3D-референсы поверх холста',
      intro: 'Перетащите модель и подберите ракурс. Вставьте PNG с прозрачным фоном в Krita или закрепите окно и обведите контур прямо на холсте.',
      download: 'Скачать для Windows',
      source: 'Исходный код',
      live: 'ПРЕДПРОСМОТР',
      drag: 'Потяните за кейс, чтобы повернуть',
      canvas: 'Интерактивный 3D-кейс. Перетаскивайте, чтобы повернуть.',
      normal: 'Цвет',
      clay: 'Глина',
      wire: 'Каркас',
      less: 'Уменьшить',
      more: 'Увеличить',
      reset: 'Сбросить ракурс и масштаб',
      export: 'Скачать текущий вид в формате PNG с прозрачным фоном',
      error: 'Не удалось запустить 3D-просмотр. Вместо него показан снимок экрана приложения.',
      fallback: 'Образец кейса в окне Ref Raven',
      workspace: 'РАБОЧАЯ ОБЛАСТЬ',
      featureTitle: 'От референса до первого штриха',
      workflowBuild: 'Демонстрация за 15 секунд',
      workflowTitle: 'Как поместить ворона на холст в Krita',
      workflowDescription: 'В библиотеке моделей выберите по очереди кейс, копьё и ворона. Поверните ворона вокруг оси Y и скопируйте PNG с прозрачным фоном. В Krita нажмите Ctrl+V, чтобы вставить его на новый слой, затем настройте размер и положение.',
      workflowMP4: 'Скачать MP4',
      workflowGIF: 'Скачать GIF',
      workflowOpen: 'Открыть GIF',
      enlarge: 'Увеличить снимок экрана',
      close: 'Закрыть',
      start: 'НАЧАЛО РАБОТЫ',
      requirements: 'Windows x64 · Нужен видеодрайвер с поддержкой WebGL 2.',
      versionNote: 'Ref Raven v1.0.0 доступен на шести языках. Для смены языка нажмите на глобус на верхней панели. В меню «Настройки отображения» можно изменить горячие клавиши и выбрать схему управления Blender, Maya или 3ds Max.',
      release: 'Открыть релиз на GitHub',
      portable: 'Распакуйте и запустите',
      unpack: 'Полностью распакуйте ZIP-архив для Windows. В папке win-unpacked дважды щёлкните по Ref Raven.exe. Если хотите переместить приложение, перенесите папку целиком.',
      access: 'У этой версии нет цифровой подписи. Скачивайте архив со страницы Releases проекта на GitHub.',
      build: 'Запуск из исходного кода',
      buildNote: 'Установите Node.js 22.12 или новее и npm. Выполните эти команды по порядку в корневой папке репозитория.',
      pack: 'Чтобы собрать папку приложения для Windows, выполните npm run package.',
      quick: 'КРАТКОЕ РУКОВОДСТВО',
      guideTitle: 'Первые шаги в Krita',
      hotkeys: 'Клавиши по умолчанию',
      help: 'ПОМОЩЬ'
    },
    photos: [
      {
        title: 'Прозрачное окно',
        body: 'Вращайте и перемещайте модель, меняйте масштаб. Проверьте пропорции в ортографической проекции или изучите форму в режиме глины, каркаса или силуэта.',
        alt: 'Оранжевый 3D-кейс, оси координат и панели инструментов в прозрачном окне'
      },
      {
        title: 'Вставка в Krita',
        body: 'Нажмите Ctrl+C, чтобы скопировать PNG, затем Ctrl+V в Krita. Белый слой скрыт, а шахматная сетка показывает прозрачные области вокруг модели.',
        alt: 'Кейс на холсте Krita с шахматной сеткой вокруг него'
      },
      {
        title: 'Доска референсов',
        body: 'Расположите изображения и модели в отдельном окне. Дважды щёлкните по модели, подберите ракурс и отправьте её в плавающее окно. Сохраните материалы и их расположение в файле .raven.',
        alt: '3D-кейс в центре доски и второй референс в левом верхнем углу'
      }
    ],
    steps: [
      {
        title: 'Разместите референс над холстом',
        body: 'Откройте холст в Krita и запустите Ref Raven. Переместите окно за заголовок на холст и перетащите в него модель или изображение. Можно также нажать Shift+A, чтобы открыть библиотеку моделей, и дважды щёлкнуть по кейсу, ворону или копью.'
      },
      {
        title: 'Подберите ракурс и масштаб',
        body: 'Ведите мышь с зажатой левой кнопкой, чтобы вращать модель, и с правой, чтобы перемещать. Колесо меняет масштаб вокруг указателя. Снизьте непрозрачность ползунком внизу и совместите контур с наброском.'
      },
      {
        title: 'Выберите ось вращения',
        body: 'Нажмите R, затем X, Y или Z для вращения вокруг мировой оси. Нажмите ту же клавишу оси ещё раз, чтобы перейти к локальной оси модели. Перемещайте мышь или введите угол. Нажмите Enter для подтверждения или Esc для отмены.'
      },
      {
        title: 'Вставьте или обведите',
        body: 'Нажмите Ctrl+C в плавающем окне, а затем Ctrl+V в Krita. Для обводки нажмите L в плавающем окне. Мышь будет работать с холстом под ним. Нажмите Ctrl+Alt+R для выхода.'
      }
    ],
    faq: [
      {
        q: 'Какие модели и изображения можно открыть?',
        a: 'Поддерживаются модели GLB, glTF, OBJ/MTL, FBX и STL. Из каждого ZIP-архива загружается одна модель. Доступные форматы изображений — PNG, JPEG, WebP, BMP, GIF и AVIF.'
      },
      {
        q: 'Почему не видны текстуры?',
        a: 'По возможности выбирайте GLB со встроенными текстурами. Для glTF, OBJ и FBX сохраните исходную структуру папок и перетащите всю папку с моделью, материалами и текстурами. Текстуры KTX2 пока не поддерживаются.'
      },
      {
        q: 'Как сохранить папку моделей для следующего сеанса?',
        a: 'Нажмите Shift+A, чтобы открыть библиотеку моделей. Выберите папку или перетащите её в окно. Найдите модель по имени файла или относительному пути и дважды щёлкните по миниатюре. Ref Raven запомнит папку. После замены модели или текстуры нажмите кнопку обновления рядом с папкой.'
      },
      {
        q: 'Попадут ли холст и панели инструментов в PNG?',
        a: 'В PNG попадёт только видимая часть референса на прозрачном фоне. Холст под окном, панели инструментов и оси не копируются. Непрозрачность сохраняется. Если изображение слишком бледное, установите 100 % и повторите копирование.'
      },
      {
        q: 'Как отключить вспышку и звук затвора при копировании?',
        a: 'Откройте слева «Настройки отображения». Параметры «Вспышка при копировании» и «Звук затвора при копировании» можно отключить по отдельности. Оба эффекта срабатывают после успешного копирования. Если в системе включено уменьшение движения, вспышки не будет.'
      },
      {
        q: 'Как вернуть управление окном после обводки?',
        a: 'Нажмите Ctrl+Alt+R или щёлкните по значку ворона в области уведомлений Windows. Если сочетание занято другой программой, Ref Raven предупредит об этом и оставит элементы управления доступными.'
      },
      {
        q: 'Как экспортировать анимацию вращения?',
        a: 'Откройте 3D-модель в плавающем окне и нажмите S, чтобы перейти в режим «Демонстрация». Выберите фон, локальную ось и время одного оборота (3–12 секунд). Экспортируйте зацикленный GIF или MP4 без звука. Нажмите Ctrl+S, чтобы сохранить текущий кадр с фоном в PNG.'
      },
      {
        q: 'Можно ли вращать модели на доске?',
        a: 'Да. Дважды щёлкните по модели, измените ракурс и нажмите «Применить», чтобы обновить превью. Чтобы продолжить на холсте, выберите модель и нажмите «В плавающее окно».'
      },
      {
        q: 'Что сохраняется в файле доски?',
        a: 'Нажмите Ctrl+S на доске, чтобы сохранить исходные файлы, ракурсы и расположение в проекте .raven. Откройте его снова нажатием Ctrl+O. На одну модель со всеми её ресурсами отводится до 512 МиБ. За раз можно импортировать до 4096 файлов и папок.'
      }
    ],
    shortcuts: [
      { label: 'Открыть библиотеку моделей', keys: 'Shift+A' },
      { label: 'Выбрать ось вращения', keys: 'R → X/Y/Z' },
      { label: 'Открыть режим «Демонстрация»', keys: 'S' },
      { label: 'Сбросить вид в окне', keys: 'F' },
      { label: 'Сменить тип проекции', keys: 'O' },
      { label: 'Закрепить поверх окон или открепить', keys: 'P' },
      { label: 'Скопировать прозрачный PNG', keys: 'Ctrl+C' },
      { label: 'Начать обводку', keys: 'L' },
      { label: 'Завершить обводку', keys: 'Ctrl+Alt+R' },
      { label: 'Открыть доску', keys: 'B' },
      { label: 'Отправить референс на доску', keys: 'Ctrl+B' },
      { label: 'Добавить файлы на доску', keys: 'Ctrl+I' },
      { label: 'Отменить / повторить на доске', keys: 'Ctrl+Z / Ctrl+Y' }
    ]
  }
}
