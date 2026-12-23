// A .raven file consists of a length-prefixed JSON manifest and the original
// files concatenated once. Reading slices keeps large models out of the JS heap.
const signature = 'RAVEN01\n'
const maxHeader = 16 * 1024 * 1024

export function encodeBoard({items}) {
  const ids = new Map(), assets = [], blobs = []
  const entries = items.map(({files, pose, x, y, width, height}) => ({
    x, y, width, height, pose,
    files: files.map(file => {
      if (!ids.has(file)) {
        ids.set(file, assets.length)
        const {name, size, type} = file
        const path = file.relativePath || file.webkitRelativePath || name
        assets.push({name, size, type, path})
        blobs.push(file)
      }
      return ids.get(file)
    })
  }))
  const json = new TextEncoder().encode(JSON.stringify({items: entries, assets}))
  if (json.byteLength > maxHeader) throw new Error('参考板项目过多，请分开保存')
  const size = new DataView(new ArrayBuffer(4))
  size.setUint32(0, json.byteLength, true)
  return new Blob([signature, size, json, ...blobs], {type:'application/octet-stream'})
}

export async function decodeBoard(blob) {
  try {
    if (await blob.slice(0, 8).text() !== signature) throw new Error()
    const n = new DataView(await blob.slice(8, 12).arrayBuffer()).getUint32(0, true)
    if (n > maxHeader || n + 12 > blob.size) throw new Error()
    let offset = n + 12
    const {assets, items} = JSON.parse(await blob.slice(12, offset).text())
    if (!Array.isArray(items) || !items.length || !Array.isArray(assets)) throw new Error()
    const files = assets.map(({name, type, path, size}) => {
      if (typeof name !== 'string' || typeof path !== 'string' || typeof type !== 'string'
        || !Number.isSafeInteger(size) || size < 0 || offset + size > blob.size) throw new Error()
      const file = new File([blob.slice(offset, offset + size)], name, {type})
      file.relativePath = path
      offset += size
      return file
    })
    if (offset !== blob.size) throw new Error()
    for (const item of items) {
      if (!Array.isArray(item.files)) throw new Error()
      item.files = item.files.map(id => {
        if (!Number.isInteger(id) || !files[id]) throw new Error()
        return files[id]
      })
    }
    return {items}
  } catch {
    throw new Error('参考板文件损坏或版本不兼容')
  }
}

let saving = false
export async function saveBlob(blob) {
  if (saving) return false
  saving = true
  const send = window.raven.save
  const chunk = 4 * 1024 * 1024
  try {
    if (!await send('begin')) return false
    for (let i = 0; i < blob.size; i += chunk) {
      const bytes = new Uint8Array(await blob.slice(i, i + chunk).arrayBuffer())
      await send('append', bytes)
    }
    await send('finish')
    return true
  } catch (error) {
    await send('cancel')
    throw new Error('无法保存，请检查目标位置和磁盘空间', {cause: error})
  } finally {
    saving = false
  }
}
