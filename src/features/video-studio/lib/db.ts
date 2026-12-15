import type { CustomStyle, VideoItem } from '../types';
import { openRecord, sealRecord } from '@/security/localVault';

const DB = 'ai-video-studio';
type Store = 'videos' | 'projects' | 'styles' | 'voices';
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 2);
      r.onupgradeneeded = () => {
        for (const s of ['videos', 'projects', 'styles', 'voices']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
async function tx<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
// Todo registro se guarda cifrado (AES-GCM, ver security/localVault.ts); los registros antiguos en claro se leen igual y se cifran al volver a guardarse.
export const dbPut = async <T extends { id: string }>(s: Store, v: T) => { const sealed = await sealRecord(v); return tx(s, 'readwrite', (o) => o.put(sealed)); };
export const dbGet = async <T>(s: Store, id: string) => { const r = await tx<unknown>(s, 'readonly', (o) => o.get(id)); return r ? openRecord<T>(r) : undefined; };
export const dbAll = async <T>(s: Store) => { const rs = await tx<unknown[]>(s, 'readonly', (o) => o.getAll()); return Promise.all(rs.map((r) => openRecord<T>(r))); };
export const dbDel = (s: Store, id: string) => tx(s, 'readwrite', (o) => o.delete(id));

export const saveVideo = (v: VideoItem) => dbPut('videos', v);
export const loadVideos = async () => (await dbAll<VideoItem>('videos')).sort((a, b) => b.createdAt - a.createdAt);
export const saveStyle = (s: CustomStyle) => dbPut('styles', s);
export const loadStyles = () => dbAll<CustomStyle>('styles');
