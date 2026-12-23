// Keep the two languages in the same order so switching languages preserves context.
window.ravenGuide = {
  zh: {
    steps: [
      {
        title: '把参考放到画布上',
        body: '先在 Krita 打开画布，再启动 Ref Raven。拖动顶栏把悬浮窗移到画布上方，拖入模型或图片。也可以先用示例箱子试手。'
      },
      {
        title: '调整角度和大小',
        body: '左键拖动旋转模型，右键拖动平移，滚轮围绕指针缩放。用底部滑块调低不透明度，对照草稿检查轮廓。'
      },
      {
        title: '粘贴或直接描图',
        body: '点击「复制 PNG」，切回 Krita 按 Ctrl+V 粘贴。想直接描线，就在悬浮窗按 L，让鼠标穿透到画布。按 Ctrl+Alt+R 退出描图。'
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
        q: '复制的 PNG 会包含画布或工具栏吗？',
        a: 'PNG 只包含悬浮窗范围内的参考，背景透明，不含下方的画布、工具栏或坐标轴。它会保留当前不透明度。如果粘贴后颜色太淡，先把滑块调到 100% 再复制。'
      },
      {
        q: '进入描图后，怎么重新操作悬浮窗？',
        a: '按 Ctrl+Alt+R，或单击 Windows 系统托盘里的乌鸦图标。若其他程序已占用这个快捷键，Ref Raven 会提示冲突并保留窗口控件。'
      },
      {
        q: '参考板上的模型还能转动吗？',
        a: '可以。参考板平时显示静态预览。双击模型调整视角，点击「应用」更新预览。要继续在画布上摆放，选中模型并点击「送到悬浮窗」。'
      },
      {
        q: '参考板工程里保存了什么？',
        a: '在参考板按 Ctrl+S 保存 .raven 工程，素材、视角和排版会一起存入文件。按 Ctrl+O 重新打开。单个模型及其资源合计最多 512 MiB，单批最多 4096 个文件或目录项。'
      }
    ],
    shortcuts: [
      { label: '悬浮窗重置构图', keys: 'F' },
      { label: '切换透视与正交视图', keys: 'O' },
      { label: '切换悬浮窗置顶', keys: 'P' },
      { label: '复制透明 PNG', keys: 'Ctrl+C' },
      { label: '进入描图', keys: 'L' },
      { label: '退出描图', keys: 'Ctrl+Alt+R' },
      { label: '打开参考板', keys: 'B' },
      { label: '将当前参考加入参考板', keys: 'Ctrl+B' },
      { label: '在参考板中添加素材', keys: 'Ctrl+I' }
    ]
  },
  en: {
    steps: [
      {
        title: 'Place a reference over your canvas',
        body: 'Open a canvas in Krita, then launch Ref Raven. Drag the title bar over your canvas and drop in a model or image. You can also try the sample case.'
      },
      {
        title: 'Find the right angle',
        body: 'Left-drag to rotate the model, right-drag to pan, and scroll to zoom around the pointer. Lower the opacity with the bottom slider to line up the edges with your sketch.'
      },
      {
        title: 'Paste or trace',
        body: 'Click Copy PNG (复制 PNG), switch to Krita and press Ctrl+V. To trace directly, press L in the overlay to pass mouse input through to the canvas. Press Ctrl+Alt+R to exit.'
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
        q: 'Will the PNG include my canvas or the toolbars?',
        a: 'The PNG contains only the visible portion of your reference on a transparent background. It leaves out the canvas underneath, the toolbars and the axes. If the result looks faint, set opacity to 100% and copy again.'
      },
      {
        q: 'How do I get the controls back after tracing?',
        a: 'Press Ctrl+Alt+R or click the raven icon in the Windows system tray. If another app already uses this shortcut, Ref Raven warns you and keeps the controls visible.'
      },
      {
        q: 'Can I still rotate models on the board?',
        a: 'Yes. The board normally shows a still preview. Double-click a model to change the angle, then click Apply (应用). To position it over your canvas, select it and click Send to overlay (送到悬浮窗).'
      },
      {
        q: 'What does a saved board contain?',
        a: 'Press Ctrl+S on the board to save a .raven project with the original assets, views and layout. Press Ctrl+O to reopen it. Each model and its assets can total up to 512 MiB. Each import accepts up to 4,096 files or folder entries.'
      }
    ],
    shortcuts: [
      { label: 'Reset the overlay view', keys: 'F' },
      { label: 'Toggle orthographic view', keys: 'O' },
      { label: 'Toggle always on top', keys: 'P' },
      { label: 'Copy a transparent PNG', keys: 'Ctrl+C' },
      { label: 'Start tracing', keys: 'L' },
      { label: 'Exit tracing', keys: 'Ctrl+Alt+R' },
      { label: 'Open the board', keys: 'B' },
      { label: 'Send the reference to the board', keys: 'Ctrl+B' },
      { label: 'Add files to the board', keys: 'Ctrl+I' }
    ]
  }
}
