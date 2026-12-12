import { create } from 'zustand';
import type { BookRecord } from '../types/book';
import { IndexedDbService } from '../services/storage/IndexedDbService';
import { importBookFile } from '../services/book/BookImportService';
import { BookMetadataService } from '../services/book/BookMetadataService';
import { createId } from '../utils/id';
import { isAbortError } from '../utils/async';

export interface ImportJob {
  id: string;
  fileName: string;
  status: 'importing' | 'done' | 'error' | 'cancelled';
  progress: number;
  label: string;
  error?: string;
  bookId?: string;
  controller: AbortController;
}

interface BookState {
  books: BookRecord[];
  loaded: boolean;
  storageError: string | null;
  jobs: ImportJob[];
  load: () => Promise<void>;
  importFiles: (files: File[]) => Promise<void>;
  cancelJob: (id: string) => void;
  dismissJob: (id: string) => void;
  removeBook: (id: string) => Promise<void>;
  updateBook: (id: string, patch: Partial<Pick<BookRecord, 'title' | 'author' | 'lastOpenedAt' | 'progress' | 'rtl'>>) => Promise<void>;
  clearAll: () => Promise<void>;
}

export const useBookStore = create<BookState>((set, get) => {
  const patchJob = (id: string, patch: Partial<ImportJob>) => set({ jobs: get().jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) });

  return {
    books: [],
    loaded: false,
    storageError: null,
    jobs: [],
    load: async () => {
      try {
        const books = await IndexedDbService.listBooks();
        set({ books, loaded: true, storageError: null });
      } catch (e) {
        set({ loaded: true, storageError: e instanceof Error ? e.message : 'Storage unavailable' });
      }
    },
    importFiles: async (files) => {
      const jobs: ImportJob[] = files.map((f) => ({ id: createId(), fileName: f.name, status: 'importing', progress: 0, label: 'Waiting', controller: new AbortController() }));
      set({ jobs: [...get().jobs.filter((j) => j.status === 'importing'), ...jobs] });
      void IndexedDbService.requestPersistence();
      // Sequential: keeps memory bounded when many large files are dropped at once.
      for (let i = 0; i < files.length; i++) {
        const job = jobs[i];
        if (job.controller.signal.aborted) continue;
        try {
          const book = await importBookFile(files[i], {
            signal: job.controller.signal,
            onProgress: (progress, label) => patchJob(job.id, { progress, label }),
          });
          set({ books: [...get().books, book] });
          patchJob(job.id, { status: 'done', progress: 1, label: 'Added to library', bookId: book.id });
          setTimeout(() => get().dismissJob(job.id), 4000);
        } catch (e) {
          if (isAbortError(e) || job.controller.signal.aborted) patchJob(job.id, { status: 'cancelled', label: 'Cancelled' });
          else {
            console.error('[Bookscape] Import failed', e);
            patchJob(job.id, { status: 'error', label: 'Import failed', error: e instanceof Error ? e.message : String(e) });
          }
        }
      }
    },
    cancelJob: (id) => {
      const job = get().jobs.find((j) => j.id === id);
      job?.controller.abort();
      patchJob(id, { status: 'cancelled', label: 'Cancelled' });
      setTimeout(() => get().dismissJob(id), 1500);
    },
    dismissJob: (id) => set({ jobs: get().jobs.filter((j) => j.id !== id) }),
    removeBook: async (id) => {
      await IndexedDbService.deleteBook(id);
      set({ books: get().books.filter((b) => b.id !== id) });
    },
    updateBook: async (id, patch) => {
      const next = await BookMetadataService.update(id, patch);
      if (next) set({ books: get().books.map((b) => (b.id === id ? next : b)) });
    },
    clearAll: async () => {
      await IndexedDbService.clearAll();
      set({ books: [] });
    },
  };
});
