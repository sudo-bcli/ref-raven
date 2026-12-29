import { Rotate3d, createElement } from 'lucide'
import { Viewer, decodeImage } from './viewer.ts'
import { isImageFile } from './importer.ts'
import { queryWithin } from './ui.ts'
import { onLanguageChange, t } from './i18n.ts'
import { board } from './locales/board.ts'
import { mountNavigationPicker, navigationHint, onNavigationChange } from './navigation.ts'
import { mountRotation } from './rotation-control.ts'
import type { Pose, Preview, Progress, ReferenceFile } from './types.ts'

let renderer: Viewer | undefined

// 图片沿用解码阶段生成的 URL，模型用独立的 PNG 快照。两者统一交给
// 参考板历史管理器释放，避免撤销删除或视角编辑时拿到已经失效的 URL。
function preview(data: Blob | string, width: number, height: number, name: string,
  is3D: boolean, pose?: Partial<Pose>): Preview {
  const src = typeof data === 'string' ? data : URL.createObjectURL(data)
  return {src, width, height, name, is3D, pose, dispose: () => URL.revokeObjectURL(src)}
}

async function modelPreview(viewer: Viewer) {
  if (!viewer.asset) throw new Error(t(board.noModel))
  const blob = await viewer.snapshot()
  return preview(blob, 960, 960, viewer.asset.name, true, viewer.pose)
}

export async function createPreview(files: ReferenceFile[], progress: Progress, pose?: Partial<Pose>) {
  if (files[0] && isImageFile(files[0])) {
    const {image, url} = await decodeImage(files[0])
    return preview(url, image.naturalWidth, image.naturalHeight, files[0].name, false, pose)
  }
  // 参考板串行导入，所有静态预览共用一个离屏渲染器。拿到 PNG 后即可
  // 释放当前模型的几何和纹理，不需要为每张参考卡片常驻一个 WebGL 上下文。
  renderer ??= new Viewer(document.createElement('canvas'))
  renderer.resize(960, 960, 1)
  try {
    await renderer.load(files, progress, pose)
    return await modelPreview(renderer)
  } finally {
    renderer.clear()
  }
}

export async function editPreview(files: ReferenceFile[], pose?: Partial<Pose>) {
  const dialog = document.createElement('dialog')
  dialog.className = 'edit-preview'
  dialog.setAttribute('aria-labelledby', 'edit-title')
  dialog.innerHTML = `
    <header>
      <span id="edit-title"></span>
      <div class="edit-navigation"></div>
      <button id="edit-gizmo" aria-pressed="false" autofocus>${createElement(Rotate3d, {'aria-hidden':'true'}).outerHTML}</button>
      <button class="reset"></button>
    </header>
    <div class="edit-stage">
      <canvas aria-labelledby="edit-title" aria-describedby="edit-help"></canvas>
    </div>
    <footer>
      <span id="edit-help"></span>
      <button class="cancel"></button>
      <button class="primary"></button>
    </footer>`
  const find = queryWithin(dialog)
  const viewer = new Viewer(find<HTMLCanvasElement>('canvas'))
  let rotation: ReturnType<typeof mountRotation> | undefined
  // 导航预设与语言可分别在两个窗口切换。只更新提示和控件文字，保留当前
  // WebGL 上下文及尚未应用的视角。关闭弹窗时三处订阅都要解绑。
  function updateHint() {
    find('#edit-help').textContent = navigationHint()
  }
  function translateEditor() {
    find('#edit-title').textContent = t(board.edit)
    updateHint()
    find('.reset').textContent = t(board.reset)
    find('.cancel').textContent = t(board.cancel)
    find('.primary').textContent = t(board.apply)
  }
  translateEditor()
  const removePicker = mountNavigationPicker(find('.edit-navigation'))
  const stopLanguage = onLanguageChange(translateEditor)
  const stopNavigation = onNavigationChange(updateHint)
  document.body.append(dialog)
  // 输出固定为 960 像素。拖动的距离来自 CSS 像素，需随弹窗显示宽度更新，
  // 否则窗口变小时，画面平移会跟不上鼠标。
  const size = () => {
    // dialog.close 后仍可能排队投递一次零尺寸通知，保留最后一次有效的取景宽高。
    if (!dialog.open || !viewer.canvas.clientWidth) return
    viewer.width = viewer.height = viewer.canvas.clientWidth
    rotation?.refresh()
  }
  const observer = new ResizeObserver(size)
  try {
    viewer.resize(960, 960, 1)
    viewer.interactive()
    await viewer.load(files, undefined, pose)
    dialog.showModal()
    size()
    observer.observe(viewer.canvas)
    // 编辑器保留原有的 pivot 作为唯一姿态来源。环与读数位于画布的同级覆盖层，
    // 不会出现在 PNG 或工程内容中。弹窗显示后再挂载，此时可以安全取得画布尺寸。
    rotation = mountRotation(viewer, find('#edit-gizmo'), {enabled: () => dialog.open})
    find('.reset').onclick = () => {
      rotation?.cancel()
      viewer.reset()
    }
    find('.primary').onclick = () => {
      rotation?.confirm()
      dialog.close('apply')
    }
    find('.cancel').onclick = () => dialog.close()
    // Escape 和「取消」都走关闭事件，只有明确选择「应用」才提交新视角。
    await new Promise<void>(resolve => { dialog.onclose = () => resolve() })
    if (dialog.returnValue === 'apply') return await modelPreview(viewer)
    return null
  } finally {
    // 先解绑旋转工具的全局键盘和指针监听，再释放渲染器。下一次打开编辑器时
    // 不应有上一份模型残留的快捷键或正在进行的拖动。
    rotation?.dispose()
    stopNavigation()
    stopLanguage()
    removePicker()
    observer.disconnect()
    dialog.remove()
    viewer.dispose()
  }
}
