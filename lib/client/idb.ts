// A tiny key-value store on IndexedDB. Sealed copies are stored as raw bytes, never as text.
const NAME = 'archivers', STORE = 'kv';
let opened: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (opened ??= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => { opened = null; rej(r.error); };
  }));
}
function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then((d) => new Promise<T>((res, rej) => {
    const tx = d.transaction(STORE, mode);
    const rq = fn(tx.objectStore(STORE));
    tx.oncomplete = () => res(rq.result as T);
    tx.onerror = tx.onabort = () => rej(tx.error ?? rq.error);
  }));
}
export const idb = {
  get: <T,>(key: string) => run<T | undefined>('readonly', (s) => s.get(key)),
  set: (key: string, value: unknown) => run<IDBValidKey>('readwrite', (s) => s.put(value, key)),
  del: (key: string) => run<undefined>('readwrite', (s) => s.delete(key)),
  keys: () => run<IDBValidKey[]>('readonly', (s) => s.getAllKeys()),
};
