/** 一次只保留一张自定义背景。与可被淘汰的模型缩略图分库存放，
 * 这里不存原文件路径、目录权限，也不会随资产目录的刷新或清除一起消失。
 * 使用独立 Blob 可以同时处理文件选择、拖放和没有本地路径的剪贴板图片。
 */
export interface BackgroundCopy {
  name: string
  blob: Blob
}

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ref-raven-showcase', 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore('backgrounds')
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Could not open background store'))
    }
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else resolve(request.result)
    }
  })
}

/** 图片只在恢复、替换和忘记时访问。一次操作只使用一条请求，在事务真正提交后
 * 才报告成功。磁盘已满时即使 put 请求曾成功，事务仍有可能中止并恢复上一个值。
 */
async function transact(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<unknown> {
  const db = await openStore()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('backgrounds', mode)
      const request = action(transaction.objectStore('backgrounds'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? request.error)
    })
  } finally {
    db.close()
  }
}

export async function readBackground(): Promise<BackgroundCopy | undefined> {
  const item = await transact('readonly', store => store.get('last'))
  if (item === undefined) return
  const row = item as Partial<BackgroundCopy> | null
  if (typeof row?.name !== 'string' || !(row.blob instanceof Blob) || !row.blob.size) {
    throw new Error('Invalid stored background')
  }
  return { name: row.name, blob: row.blob }
}

export async function writeBackground(file: File) {
  // 浏览器提供的 File 可能仍然引用磁盘。读完字节流再保存，原图被挪走或覆盖也可复用。
  const blob = await new Response(file.stream()).blob()
  await transact('readwrite', store => store.put({ name: file.name, blob }, 'last'))
}

export async function forgetBackground() {
  await transact('readwrite', store => store.delete('last'))
}
