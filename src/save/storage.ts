import { invoke, isTauri } from '@tauri-apps/api/core';
import type { SaveMeta } from './format';

/**
 * Where saves live. In the Mac app: files in the app data directory
 * (~/Library/Application Support/com.epochs.game/saves), written by the Rust
 * commands in src-tauri/src/lib.rs. In the browser (dev): IndexedDB.
 */
export interface SaveStore {
  readonly where: string;
  list(): Promise<SaveMeta[]>;
  read(slot: string): Promise<string | null>;
  write(slot: string, text: string, meta: SaveMeta): Promise<void>;
  remove(slot: string): Promise<void>;
}

export function openStore(): SaveStore {
  return isTauri() ? new TauriStore() : new IdbStore();
}

const newestFirst = (a: SaveMeta, b: SaveMeta) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0);

class TauriStore implements SaveStore {
  readonly where = 'app data folder';
  async list(): Promise<SaveMeta[]> {
    const metas = await invoke<string[]>('save_list');
    const out: SaveMeta[] = [];
    for (const m of metas) {
      try {
        out.push(JSON.parse(m) as SaveMeta);
      } catch {
        /* skip a damaged index entry */
      }
    }
    return out.sort(newestFirst);
  }
  async read(slot: string): Promise<string | null> {
    return invoke<string | null>('save_read', { slot });
  }
  async write(slot: string, text: string, meta: SaveMeta): Promise<void> {
    await invoke('save_write', { slot, data: text, meta: JSON.stringify(meta) });
  }
  async remove(slot: string): Promise<void> {
    await invoke('save_delete', { slot });
  }
}

const DB = 'epochs-saves';
const DATA = 'data';
const META = 'meta';

class IdbStore implements SaveStore {
  readonly where = 'browser storage';
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(DATA);
        req.result.createObjectStore(META);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  private async tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(stores, mode);
      const req = fn(t);
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error ?? new Error('Save storage is full or unavailable.'));
    });
  }

  async list(): Promise<SaveMeta[]> {
    const all = (await this.tx<SaveMeta[]>([META], 'readonly', (t) => t.objectStore(META).getAll() as IDBRequest<SaveMeta[]>)) ?? [];
    return all.sort(newestFirst);
  }
  async read(slot: string): Promise<string | null> {
    return (await this.tx<string>([DATA], 'readonly', (t) => t.objectStore(DATA).get(slot) as IDBRequest<string>)) ?? null;
  }
  async write(slot: string, text: string, meta: SaveMeta): Promise<void> {
    await this.tx([DATA, META], 'readwrite', (t) => {
      t.objectStore(DATA).put(text, slot);
      t.objectStore(META).put(meta, slot);
    });
  }
  async remove(slot: string): Promise<void> {
    await this.tx([DATA, META], 'readwrite', (t) => {
      t.objectStore(DATA).delete(slot);
      t.objectStore(META).delete(slot);
    });
  }
}
