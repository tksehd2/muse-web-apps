import type { NewNoteEntry, NoteEntry } from './types';

// Drift Web が使用する "yeobaek" DB とのスキーマ衝突を避けるため別名にする
export const DEFAULT_DB_NAME = 'yeobaek-notes';
const DB_VERSION = 1;
const STORE_NAME = 'entries';
const DATE_INDEX = 'forDate';

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function isReconnectableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err && typeof err.name === 'string' ? err.name : '';
  const message = 'message' in err && typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return (
    name === 'InvalidStateError' ||
    name === 'UnknownError' ||
    name === 'AbortError' ||
    message.includes('closing') ||
    message.includes('closed') ||
    message.includes('connection')
  );
}

function compareEntries(a: NoteEntry, b: NoteEntry): number {
  const byTime = a.createdAt.localeCompare(b.createdAt);
  return byTime !== 0 ? byTime : a.id - b.id;
}

export class NoteDatabase {
  private readonly dbName: string;
  private db: IDBDatabase | null = null;
  private opening: Promise<IDBDatabase> | null = null;

  constructor(dbName: string = DEFAULT_DB_NAME) {
    this.dbName = dbName;
  }

  private async open(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.opening) return this.opening;

    this.opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: 'id',
            autoIncrement: true,
          });
          store.createIndex(DATE_INDEX, 'forDate', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        // iOS Safari のバックグラウンド復帰等で接続が強制終了されたら次回自動再接続する
        db.onclose = () => {
          if (this.db === db) this.db = null;
        };
        db.onversionchange = () => {
          db.close();
          if (this.db === db) this.db = null;
        };
        this.db = db;
        this.opening = null;
        resolve(db);
      };
      req.onerror = () => {
        this.opening = null;
        reject(req.error ?? new Error('IndexedDB open failed'));
      };
      req.onblocked = () => {
        this.opening = null;
        reject(new Error('IndexedDB open blocked'));
      };
    });

    return this.opening;
  }

  resetConnection(): void {
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // 既に閉じられている場合は無視する
      }
      this.db = null;
    }
    this.opening = null;
  }

  close(): void {
    this.resetConnection();
  }

  // トランザクションの oncomplete（ディスク永続化完了）まで必ず待機し、
  // 接続断エラー時はハンドルを張り直して 1 回だけリトライする
  private async runTx<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const db = await this.open();
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const txDone = new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
          tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
        });

        const result = await work(store);
        await txDone;
        return result;
      } catch (err) {
        lastError = err;
        if (attempt === 0 && isReconnectableError(err)) {
          this.resetConnection();
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  async verifyConnection(): Promise<void> {
    await this.runTx('readonly', async (store) => {
      await reqToPromise(store.count());
    });
  }

  async dayEntries(date: string): Promise<NoteEntry[]> {
    return this.runTx('readonly', async (store) => {
      const index = store.index(DATE_INDEX);
      const rows = (await reqToPromise(index.getAll(date))) as NoteEntry[];
      return rows.sort(compareEntries);
    });
  }

  async countsBetween(from: string, toInclusive: string): Promise<Map<string, number>> {
    return this.runTx('readonly', async (store) => {
      const counts = new Map<string, number>();
      const index = store.index(DATE_INDEX);
      const range = IDBKeyRange.bound(from, toInclusive, false, false);
      await new Promise<void>((resolve, reject) => {
        const req = index.openKeyCursor(range);
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          const key = String(cursor.key);
          counts.set(key, (counts.get(key) ?? 0) + 1);
          cursor.continue();
        };
        req.onerror = () => reject(req.error ?? new Error('IndexedDB cursor failed'));
      });
      return counts;
    });
  }

  async addEntry(
    text: string,
    forDate: string,
    createdAt: string = new Date().toISOString(),
  ): Promise<NoteEntry> {
    const payload: NewNoteEntry = { text, forDate, createdAt };
    const id = await this.runTx('readwrite', async (store) => {
      const key = await reqToPromise(store.add(payload));
      return Number(key);
    });
    return { id, text, forDate, createdAt };
  }

  async updateEntryText(id: number, text: string): Promise<NoteEntry> {
    return this.runTx('readwrite', async (store) => {
      const existing = (await reqToPromise(store.get(id))) as NoteEntry | undefined;
      if (!existing) {
        throw new Error('수정할 기록을 찾을 수 없습니다.');
      }
      const updated: NoteEntry = { ...existing, text };
      await reqToPromise(store.put(updated));
      return updated;
    });
  }

  async deleteEntry(id: number): Promise<void> {
    await this.runTx('readwrite', async (store) => {
      await reqToPromise(store.delete(id));
    });
  }

  async restoreEntry(entry: NoteEntry): Promise<NoteEntry> {
    await this.runTx('readwrite', async (store) => {
      await reqToPromise(store.put(entry));
    });
    return entry;
  }

  async allEntries(): Promise<NoteEntry[]> {
    return this.runTx('readonly', async (store) => {
      const rows = (await reqToPromise(store.getAll())) as NoteEntry[];
      return rows.sort(compareEntries);
    });
  }

  async importEntries(rows: NewNoteEntry[]): Promise<number> {
    return this.runTx('readwrite', async (store) => {
      const existing = (await reqToPromise(store.getAll())) as NoteEntry[];
      const seen = new Set<string>(
        existing.map((e) => `${e.forDate}|${e.createdAt}|${e.text}`),
      );
      let inserted = 0;
      for (const row of rows) {
        const key = `${row.forDate}|${row.createdAt}|${row.text}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await reqToPromise(store.add(row));
        inserted++;
      }
      return inserted;
    });
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // 永続化ストレージ権限が付与できない環境では静かに無視する
  }
  return false;
}
