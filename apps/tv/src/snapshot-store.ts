import type { DashboardSnapshot } from '@exito/shared';
const DB_NAME = 'exito-league-tv';
const STORE = 'snapshots';

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function saveSnapshot(snapshot: DashboardSnapshot): Promise<void> {
  const db = await database();
  await new Promise<void>((resolve, reject) => { const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(snapshot, 'latest'); request.onsuccess = () => resolve(); request.onerror = () => reject(request.error); });
  db.close();
}
export async function loadSnapshot(): Promise<DashboardSnapshot | null> {
  const db = await database();
  const value = await new Promise<DashboardSnapshot | undefined>((resolve, reject) => { const request = db.transaction(STORE).objectStore(STORE).get('latest'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  db.close(); return value?.source === 'IMPORT' ? value : null;
}

