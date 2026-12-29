/** 只缓存预览和校验信息，不保存原始模型。调用方负责比对版本与依赖，
 * 因为只有当前目录清单能判断曾经缺失的贴图（版本为 null）是否已经出现。
 */
export interface StoredThumbnail {
  key: string
  scope: string
  revision: string
  dependencies: [string, string | null][]
  png: Blob
}

interface Entry {
  key: string
  scope: string
  bytes: number
  used: number
}

interface Stores {
  thumbnails: IDBObjectStore
  entries: IDBObjectStore
  stats: IDBObjectStore
}

const limit = 256 * 1024 * 1024
let connection: Promise<IDBDatabase> | undefined

/** 同一窗口共享首次打开的请求。其他窗口升级或删除缓存时主动释放连接，
 * 浏览器意外关闭数据库时也清掉旧句柄，下次访问自动重连。
 */
function database(): Promise<IDBDatabase> {
  if (connection) return connection
  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('ref-raven-thumbnails', 1)
    open.onupgradeneeded = () => {
      const db = open.result
      db.createObjectStore('thumbnails', { keyPath: 'key' })
      const entries = db.createObjectStore('entries', { keyPath: 'key' })
      entries.createIndex('scope', 'scope')
      entries.createIndex('used', 'used')
      db.createObjectStore('stats').put(0, 'bytes')
    }
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject()
    open.onsuccess = () => {
      const db = open.result
      // 阻塞后已经退回实时渲染。迟到的连接不能覆盖下一次重新发起的请求。
      if (connection !== pending) return db.close()
      db.onversionchange = db.onclose = () => {
        if (connection === pending) connection = undefined
        db.close()
      }
      resolve(db)
    }
  })
  connection = pending
  void pending.catch(() => { if (connection === pending) connection = undefined })
  return pending
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/**
 * 数据、访问索引和容量计数在同一事务内更新，避免多个窗口同时写入时互相覆盖计数。
 * 事务内只等待 IndexedDB 请求，图片解码和模型解析留在事务之外。单个请求成功后
 * 仍可能因配额不足而回滚，必须等 complete 或 abort 才能结束本次操作。
 */
async function transaction<T>(action: (stores: Stores) => Promise<T>): Promise<T | undefined> {
  try {
    const db = await database()
    const tx = db.transaction(['thumbnails', 'entries', 'stats'], 'readwrite')
    const committed = new Promise<boolean>(resolve => {
      tx.oncomplete = () => resolve(true)
      tx.onabort = () => resolve(false)
    })
    try {
      const value = await action({
        thumbnails: tx.objectStore('thumbnails'), entries: tx.objectStore('entries'), stats: tx.objectStore('stats')
      })
      if (await committed) return value
    } catch {
      try { tx.abort() } catch { /* 数据库可能已主动中止事务。 */ }
      await committed
    }
  } catch { /* 禁用存储或连接已失效时，将缓存视为未命中，不阻止浏览模型。 */ }
}

function valid(value: unknown): value is StoredThumbnail {
  if (!value || typeof value !== 'object') return false
  const { key, scope, revision, dependencies, png } = value as Partial<StoredThumbnail>
  return typeof key === 'string' && typeof scope === 'string' && typeof revision === 'string'
    && png instanceof Blob && png.size > 0 && png.size <= limit && (!png.type || png.type === 'image/png')
    && Array.isArray(dependencies) && dependencies.every(item => Array.isArray(item) && item.length === 2
      && typeof item[0] === 'string' && (item[1] === null || typeof item[1] === 'string'))
}

function entrySize(entry: Entry | undefined): number {
  return entry && Number.isSafeInteger(entry.bytes) && entry.bytes > 0 ? entry.bytes : 0
}

/** 计数器缺失或损坏时才从轻量索引恢复；普通写入只读一个数字和被覆盖项的旧大小。
 * 目录清理只遍历 scope 索引命中的记录。超出预算则按最近访问时间从旧到新淘汰。
 */
async function account({ entries, thumbnails, stats }: Stores, delta: number, scope?: string) {
  const previous: unknown = await result(stats.get('bytes'))
  let total = typeof previous === 'number' && Number.isSafeInteger(previous) && previous >= 0
    ? previous + delta : -1
  if (total < 0) {
    const rows: Entry[] = await result(entries.getAll())
    total = rows.reduce((sum, row) => sum + entrySize(row), 0)
  }
  if (scope !== undefined || total > limit) {
    const request = scope === undefined ? entries.index('used').openCursor() : entries.index('scope').openCursor(scope)
    while (scope !== undefined || total > limit) {
      const cursor = await result(request)
      if (!cursor) break
      total -= entrySize(cursor.value)
      thumbnails.delete(cursor.primaryKey)
      cursor.delete()
      cursor.continue()
    }
  }
  stats.put(Math.max(0, total), 'bytes')
}

async function remove(stores: Stores, key: string, entry: Entry | undefined) {
  stores.thumbnails.delete(key)
  stores.entries.delete(key)
  await account(stores, -entrySize(entry))
}

export function readThumbnail(key: string): Promise<StoredThumbnail | undefined> {
  return transaction(async stores => {
    const [record, entry]: [unknown, Entry | undefined] = await Promise.all([
      result(stores.thumbnails.get(key)), result(stores.entries.get(key))
    ])
    if (record === undefined && !entry) return
    // 旧数据结构、残缺的索引或空 Blob 均按未命中处理。PNG 内容由显示端解码时校验。
    if (!valid(record) || record.key !== key || !entry || entry.scope !== record.scope || !entrySize(entry)) {
      await remove(stores, key, entry)
      return
    }
    // 命中只更新几个字段，不让浏览器再次序列化整张 PNG 和全部依赖。
    stores.entries.put({ ...entry, used: Date.now() })
    return record
  })
}

export async function writeThumbnail(record: StoredThumbnail): Promise<void> {
  if (!valid(record)) return
  const { key, scope, revision, dependencies, png } = record
  // 预算包括 PNG 字节和字符串的近似开销，避免大量依赖或长路径挤占磁盘。
  const bytes = png.size + 2 * JSON.stringify([key, scope, revision, dependencies]).length
  if (bytes > limit) return
  await transaction(async stores => {
    const old: Entry | undefined = await result(stores.entries.get(key))
    stores.thumbnails.put(record)
    stores.entries.put({ key, scope, bytes, used: Date.now() } satisfies Entry)
    await account(stores, bytes - entrySize(old))
  })
}

export async function removeThumbnail(key: string): Promise<void> {
  await transaction(async stores => remove(stores, key, await result(stores.entries.get(key))))
}

export async function clearThumbnails(scope: string): Promise<void> {
  await transaction(stores => account(stores, 0, scope))
}
