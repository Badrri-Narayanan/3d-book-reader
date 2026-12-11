import type { BookRecord, Bookmark, ReadingProgress } from '../../types/book';

/**
 * Minimal promise wrapper around IndexedDB (no dependency).
 * Stores: books (metadata), files (original document Blobs), progress, bookmarks.
 */
const DB_NAME = 'bookscape-3d';
const DB_VERSION = 1;

type StoreName = 'books' | 'files' | 'progress' | 'bookmarks';

interface FileRecord {
  id: string;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser (private mode?)'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('progress')) db.createObjectStore('progress', { keyPath: 'bookId' });
      if (!db.objectStoreNames.contains('bookmarks')) {
        const s = db.createObjectStore('bookmarks', { keyPath: 'id' });
        s.createIndex('bookId', 'bookId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'));
    req.onblocked = () => reject(new Error('Storage is blocked by another open tab'));
  });
  dbPromise.catch(() => (dbPromise = null));
  return dbPromise;
}

const wrap = <T,>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function tx<T>(stores: StoreName | StoreName[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await open();
  const t = db.transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('Transaction aborted'));
  });
  const result = await fn(t);
  await done;
  return result;
}

export const IndexedDbService = {
  async listBooks(): Promise<BookRecord[]> {
    return tx('books', 'readonly', (t) => wrap(t.objectStore('books').getAll() as IDBRequest<BookRecord[]>));
  },
  async getBook(id: string): Promise<BookRecord | undefined> {
    return tx('books', 'readonly', (t) => wrap(t.objectStore('books').get(id) as IDBRequest<BookRecord | undefined>));
  },
  async putBook(book: BookRecord): Promise<void> {
    await tx('books', 'readwrite', (t) => wrap(t.objectStore('books').put(book)));
  },
  async addBookWithFile(book: BookRecord, blob: Blob): Promise<void> {
    await tx(['books', 'files'], 'readwrite', async (t) => {
      t.objectStore('files').put({ id: book.id, blob } satisfies FileRecord);
      t.objectStore('books').put(book);
    });
  },
  async getFile(id: string): Promise<Blob | undefined> {
    const rec = await tx('files', 'readonly', (t) => wrap(t.objectStore('files').get(id) as IDBRequest<FileRecord | undefined>));
    return rec?.blob;
  },
  async deleteBook(id: string): Promise<void> {
    await tx(['books', 'files', 'progress', 'bookmarks'], 'readwrite', async (t) => {
      t.objectStore('books').delete(id);
      t.objectStore('files').delete(id);
      t.objectStore('progress').delete(id);
      const idx = t.objectStore('bookmarks').index('bookId');
      const keys = await wrap(idx.getAllKeys(id));
      keys.forEach((k) => t.objectStore('bookmarks').delete(k));
    });
  },
  async getProgress(bookId: string): Promise<ReadingProgress | undefined> {
    return tx('progress', 'readonly', (t) => wrap(t.objectStore('progress').get(bookId) as IDBRequest<ReadingProgress | undefined>));
  },
  async putProgress(p: ReadingProgress): Promise<void> {
    await tx('progress', 'readwrite', (t) => wrap(t.objectStore('progress').put(p)));
  },
  async listBookmarks(bookId: string): Promise<Bookmark[]> {
    const all = await tx('bookmarks', 'readonly', (t) => wrap(t.objectStore('bookmarks').index('bookId').getAll(bookId) as IDBRequest<Bookmark[]>));
    return all.sort((a, b) => a.pageIndex - b.pageIndex);
  },
  async putBookmark(b: Bookmark): Promise<void> {
    await tx('bookmarks', 'readwrite', (t) => wrap(t.objectStore('bookmarks').put(b)));
  },
  async deleteBookmark(id: string): Promise<void> {
    await tx('bookmarks', 'readwrite', (t) => wrap(t.objectStore('bookmarks').delete(id)));
  },
  /** Removes reading data (progress + bookmarks) but keeps the books. */
  async clearReadingData(): Promise<void> {
    await tx(['progress', 'bookmarks'], 'readwrite', async (t) => {
      t.objectStore('progress').clear();
      t.objectStore('bookmarks').clear();
    });
  },
  async clearAll(): Promise<void> {
    await tx(['books', 'files', 'progress', 'bookmarks'], 'readwrite', async (t) => {
      (['books', 'files', 'progress', 'bookmarks'] as const).forEach((s) => t.objectStore(s).clear());
    });
  },
  async estimate(): Promise<{ usage: number; quota: number } | null> {
    if (!navigator.storage?.estimate) return null;
    const e = await navigator.storage.estimate();
    return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
  },
  async requestPersistence(): Promise<boolean> {
    try {
      return (await navigator.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  },
};
