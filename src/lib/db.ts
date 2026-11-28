/**
 * 极简 IndexedDB 封装：无第三方依赖，只做本项目需要的读写。
 * 实体存储以 `id` 为主键；`meta` 存储以 `key` 为主键。
 */

const DB_NAME = 'account-atlas'
const DB_VERSION = 1

export const ENTITY_STORES = ['software', 'accounts', 'emails', 'relations', 'secrets', 'audit'] as const
export type EntityStore = (typeof ENTITY_STORES)[number]
export type AnyStore = EntityStore | 'meta'

let dbPromise: Promise<IDBDatabase> | null = null

/**
 * IndexedDB 用结构化克隆，无法克隆 Vue/Pinia 的响应式 Proxy。
 * 所有写入先转成纯 JSON 数据，避免 DataCloneError（本项目模型均为 JSON 安全类型）。
 */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        for (const name of ENTITY_STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

function request<T>(store: AnyStore, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
  )
}

export function getAll<T>(store: EntityStore): Promise<T[]> {
  return request<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>)
}

export function getOne<T>(store: EntityStore, id: string): Promise<T | undefined> {
  return request<T | undefined>(store, 'readonly', (s) => s.get(id) as IDBRequest<T | undefined>)
}

export function putOne<T>(store: EntityStore, value: T): Promise<IDBValidKey> {
  return request<IDBValidKey>(store, 'readwrite', (s) => s.put(toPlain(value)))
}

export function putMany<T>(store: EntityStore, values: T[]): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite')
        const s = tx.objectStore(store)
        for (const v of values) s.put(toPlain(v))
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
  )
}

export function deleteOne(store: EntityStore, id: string): Promise<void> {
  return request<undefined>(store, 'readwrite', (s) => s.delete(id) as IDBRequest<undefined>).then(() => undefined)
}

export function clearStore(store: EntityStore): Promise<void> {
  return request<undefined>(store, 'readwrite', (s) => s.clear() as IDBRequest<undefined>).then(() => undefined)
}

export function getMeta<T>(key: string): Promise<T | undefined> {
  return request<{ key: string; value: T } | undefined>('meta', 'readonly', (s) => s.get(key) as IDBRequest<{ key: string; value: T } | undefined>).then(
    (row) => row?.value
  )
}

export function setMeta<T>(key: string, value: T): Promise<void> {
  return request<IDBValidKey>('meta', 'readwrite', (s) => s.put(toPlain({ key, value }))).then(() => undefined)
}
