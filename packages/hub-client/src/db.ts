/**
 * Base compartida `PersonalHub`, con IndexedDB nativo.
 *
 * No usa Dexie a propósito: Dexie multiplica por 10 la versión de la base, y las apps y el hub
 * se actualizan por separado. Para que nadie falle con VersionError:
 *  - se abre siempre SIN versión (vale la que haya);
 *  - los cambios de esquema solo pueden agregar almacenes;
 *  - cada operación abre y cierra, así ninguna pestaña bloquea una actualización.
 */
export const DB_NAME = 'PersonalHub';
export const CHANNEL = 'personal-hub';
const TIMEOUT_MS = 8000;

export const STORES = {
  manifests: { keyPath: 'appId' as string | string[] },
  events: { keyPath: ['appId', 'id'] as string | string[] },
  backups: { keyPath: ['appId', 'id'] as string | string[] },
};
export type StoreName = keyof typeof STORES;
const NAMES = Object.keys(STORES) as StoreName[];

function open(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new DOMException('IndexedDB no está disponible', 'InvalidStateError'));
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      reject(new DOMException('La base compartida no respondió', 'TimeoutError'));
    }, TIMEOUT_MS);
    const request = version === undefined ? indexedDB.open(DB_NAME) : indexedDB.open(DB_NAME, version);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of NAMES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: STORES[name].keyPath });
      }
    };
    request.onerror = () => {
      clearTimeout(timer);
      if (!settled) reject(request.error);
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      db.onversionchange = () => db.close();
      if (settled) db.close();
      else resolve(db);
    };
  });
}

async function openReady(): Promise<IDBDatabase> {
  for (let attempt = 0; ; attempt++) {
    const db = await open();
    if (NAMES.every((n) => db.objectStoreNames.contains(n))) return db;
    // Faltan almacenes (base de una versión anterior): se agregan sin tocar los existentes.
    const next = db.version + 1;
    db.close();
    try {
      return await open(next);
    } catch (error) {
      // Otra pestaña actualizó primero: se reintenta con la versión que haya quedado.
      if ((error as DOMException)?.name !== 'VersionError' || attempt >= 3) throw error;
    }
  }
}

export type Stores = Record<StoreName, IDBObjectStore>;

export const req = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Ejecuta `work` en una sola transacción: o se guarda todo o no se guarda nada. */
export async function withStores<T>(mode: 'readonly' | 'readwrite', work: (stores: Stores) => Promise<T>): Promise<T> {
  const db = await openReady();
  try {
    const tx = db.transaction(NAMES, mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new DOMException('Transacción cancelada', 'AbortError'));
    });
    done.catch(() => undefined);
    let value: T;
    try {
      value = await work(Object.fromEntries(NAMES.map((n) => [n, tx.objectStore(n)])) as Stores);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* La transacción ya había terminado. */
      }
      throw error;
    }
    await done;
    return value;
  } finally {
    db.close();
  }
}

export type HubMessage =
  | { type: 'changed'; appId?: string }
  | { type: 'backup-request'; appId: string; requestId: string }
  | { type: 'backup-ack'; appId: string; requestId: string };

/** Aviso a las otras pestañas del mismo origen. Si el navegador no lo admite, el hub relee al recuperar el foco. */
export function broadcast(message: HubMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    /* Sin canal no hay aviso en vivo, pero los datos ya quedaron guardados. */
  }
}

export function listen(handler: (message: HubMessage) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e: MessageEvent<unknown>) => {
    const data = e.data as HubMessage | null;
    if (data && typeof data === 'object' && typeof data.type === 'string') handler(data);
  };
  return () => channel.close();
}
