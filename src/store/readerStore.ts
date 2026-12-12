import { create } from 'zustand';
import type { Bookmark, TocEntry } from '../types/book';

export type Side = 'left' | 'right';
export type EffectiveLayout = 'single' | 'double';

/** Pages visible at a leaf position: left = verso of the previous leaf, right = recto of the next. */
export function spreadPages(position: number, pageCount: number): { left: number | null; right: number | null } {
  const l = 2 * position - 1;
  const r = 2 * position;
  return { left: l >= 0 && l < pageCount ? l : null, right: r < pageCount ? r : null };
}

/** The page the reader is "on" — what the indicator shows and what progress saves. */
export function currentPageFor(position: number, focus: Side, layout: EffectiveLayout, pageCount: number): number {
  const { left, right } = spreadPages(position, pageCount);
  if (layout === 'single') return (focus === 'left' ? left ?? right : right ?? left) ?? 0;
  return left ?? right ?? Math.max(0, pageCount - 1);
}

/** Leaf position and focused side that show page `index`. */
export function locateAt(index: number): { position: number; focus: Side } {
  return { position: Math.ceil(index / 2), focus: index % 2 === 1 ? 'left' : 'right' };
}

export interface NavActions {
  next: () => void;
  prev: () => void;
  goToPage: (index: number) => void;
  /** Record the page the reader scrolled to (continuous view) without animating anything. */
  syncTo: (index: number) => void;
  open: () => void;
  close: () => Promise<void>;
}

export type Overlay = null | 'toc' | 'settings' | 'bookmarks' | 'menu' | 'shortcuts' | 'search' | 'goto' | 'thumbnails' | 'display' | 'environment' | 'speech';
export type CameraCommand = 'zoomIn' | 'zoomOut' | 'reset';

interface ReaderState {
  bookId: string | null;
  title: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  loadProgress: number;
  loadLabel: string;
  error: string | null;
  pageCount: number;
  position: number;
  focus: Side;
  layout: EffectiveLayout;
  isOpen: boolean;
  /** True while the pages are being re-typeset after a typography change. */
  repaginating: boolean;
  reflowable: boolean;
  /** Right-to-left reading direction (manga). */
  rtl: boolean;
  format: string;
  /** The effective view mode (resolved from the preference and the device). */
  view: 'single' | 'double' | 'scroll' | '3d';
  language: string | undefined;
  toc: TocEntry[];
  bookmarks: Bookmark[];
  overlay: Overlay;
  chromeVisible: boolean;
  nav: NavActions | null;
  camera: { command: CameraCommand | null; nonce: number };
  set: (patch: Partial<ReaderState>) => void;
  setOverlay: (overlay: Overlay) => void;
  cameraCommand: (command: CameraCommand) => void;
  reset: () => void;
}

const INITIAL = {
  bookId: null,
  title: '',
  status: 'idle' as const,
  loadProgress: 0,
  loadLabel: '',
  error: null,
  pageCount: 0,
  position: 0,
  focus: 'right' as Side,
  layout: 'double' as EffectiveLayout,
  isOpen: false,
  repaginating: false,
  reflowable: false,
  rtl: false,
  format: '',
  view: '3d' as const,
  language: undefined,
  toc: [],
  bookmarks: [],
  overlay: null,
  chromeVisible: true,
  nav: null,
  camera: { command: null, nonce: 0 },
};

export const useReaderStore = create<ReaderState>((set, get) => ({
  ...INITIAL,
  set: (patch) => set(patch),
  setOverlay: (overlay) => set({ overlay }),
  cameraCommand: (command) => set({ camera: { command, nonce: get().camera.nonce + 1 } }),
  // View and layout describe the screen, not the book; ReaderPage owns them, so opening a book keeps them.
  reset: () => set({ ...INITIAL, view: get().view, layout: get().layout, camera: { command: null, nonce: get().camera.nonce } }),
}));

export const selectCurrentPage = (s: ReaderState) => currentPageFor(s.position, s.focus, s.layout, s.pageCount);
