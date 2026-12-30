import { navigate } from '../../app/router';
import { useBookStore } from '../../store/bookStore';

/** A file the reader opened through the desktop shell, readable once from `url`. */
export interface OpenedFile {
  name: string;
  size: number;
  url: string;
}

/** Exposed by the desktop shell's preload script (electron/preload.cts); absent in a browser. */
export interface DesktopBridge {
  platform: string;
  onOpenFiles: (listener: (files: OpenedFile[]) => void) => void;
}

export const desktopBridge = (): DesktopBridge | undefined => (typeof window === 'undefined' ? undefined : (window as Window & { bookscapeDesktop?: DesktopBridge }).bookscapeDesktop);

export const isDesktop = (): boolean => desktopBridge() !== undefined;

/**
 * Opens files handed over by the operating system (double-click, "Open with", File → Open).
 * A file already in the library is opened rather than imported a second time, because
 * double-clicking the same book every evening must not fill the shelf with copies.
 */
export async function openDesktopFiles(entries: OpenedFile[]): Promise<void> {
  const store = useBookStore;
  if (!store.getState().loaded) await store.getState().load();
  const inLibrary = (entry: OpenedFile) => store.getState().books.find((b) => b.fileName === entry.name && b.fileSize === entry.size);

  const known = entries.map(inLibrary);
  const fresh = entries.filter((_, i) => !known[i]);
  if (entries.length === 1 && known[0]) {
    navigate({ name: 'read', bookId: known[0].id });
    return;
  }

  // Import progress and errors are shown on the bookshelf.
  navigate({ name: 'library' });
  if (!fresh.length) return;
  const files = await Promise.all(fresh.map(async (entry) => new File([await (await fetch(entry.url)).blob()], entry.name)));
  const before = new Set(store.getState().books.map((b) => b.id));
  await store.getState().importFiles(files);
  const added = store.getState().books.filter((b) => !before.has(b.id));
  if (entries.length === 1 && added.length === 1) navigate({ name: 'read', bookId: added[0].id });
}

export function initDesktop(): void {
  desktopBridge()?.onOpenFiles((files) => void openDesktopFiles(files).catch((e) => console.error('[Bookscape] Could not open files from the desktop', e)));
}
