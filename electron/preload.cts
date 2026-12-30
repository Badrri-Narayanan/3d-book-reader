import { contextBridge, ipcRenderer } from 'electron';

/**
 * The only bridge between the page and the desktop shell. It carries no file-system or
 * process access: the shell tells the page which files the reader opened, each as a
 * one-time URL the page can fetch. Sandboxed preload scripts must be CommonJS, hence .cts.
 */
interface OpenedFile {
  name: string;
  size: number;
  url: string;
}

contextBridge.exposeInMainWorld('bookscapeDesktop', {
  platform: process.platform,
  onOpenFiles(listener: (files: OpenedFile[]) => void): void {
    ipcRenderer.removeAllListeners('bookscape:open-files');
    ipcRenderer.on('bookscape:open-files', (_event, files: OpenedFile[]) => listener(files));
    // Files opened before the page was listening are queued in the shell until this arrives.
    ipcRenderer.send('bookscape:ready');
  },
});
