import { Viewer, decodeImage } from './viewer.js'
import { isImageFile } from './importer.js'

let renderer
function preview(data, width, height, name, is3D, pose) {
  const src = typeof data === 'string' ? data : URL.createObjectURL(data)
  return {src, width, height, name, is3D, pose, dispose: () => URL.revokeObjectURL(src)}
}

async function modelPreview(viewer) {
  const blob = await viewer.snapshot()
  return preview(blob, 960, 960, viewer.asset.name, true, viewer.pose)
}

export async function createPreview(files, progress, pose) {
  if (files[0] && isImageFile(files[0])) {
    const {image, url} = await decodeImage(files[0])
    return preview(url, image.naturalWidth, image.naturalHeight, files[0].name, false, pose)
  }
  // The board queues imports, so even large boards need only one GPU context.
  renderer ??= new Viewer(document.createElement('canvas'))
  renderer.resize(960, 960, 1)
  try {
    await renderer.load(files, progress, pose)
    return await modelPreview(renderer)
  } finally {
    renderer.clear()
  }
}

export async function editPreview(files, pose) {
  const dialog = document.createElement('dialog')
  dialog.className = 'edit-preview'
  dialog.innerHTML = `
    <header>调整模型视角<button class="reset">重置</button></header>
    <canvas></canvas>
    <footer>
      <span>左键旋转　右键平移　滚轮缩放</span>
      <button class="cancel">取消</button>
      <button class="primary">应用</button>
    </footer>`
  document.body.append(dialog)
  const viewer = new Viewer(dialog.querySelector('canvas'))
  try {
    viewer.resize(960, 960, 1)
    viewer.interactive()
    // Pointer distances use CSS pixels even when rendering at preview quality.
    await viewer.load(files, undefined, pose)
    dialog.showModal()
    const size = () => {
      viewer.width = viewer.height = viewer.canvas.clientWidth
    }
    size()
    const observer = new ResizeObserver(size)
    observer.observe(viewer.canvas)
    dialog.querySelector('.reset').onclick = () => viewer.reset()
    dialog.querySelector('.primary').onclick = () => dialog.close('apply')
    dialog.querySelector('.cancel').onclick = () => dialog.close()
    await new Promise(resolve => dialog.onclose = resolve)
    observer.disconnect()
    if (dialog.returnValue === 'apply') return await modelPreview(viewer)
    return null
  } finally {
    dialog.remove()
    viewer.dispose()
  }
}
