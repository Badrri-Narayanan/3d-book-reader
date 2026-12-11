import * as THREE from 'three';
import type { BookReaderAdapter } from '../interfaces/BookReaderAdapter';
import { isAbortError } from '../../utils/async';

interface Entry {
  texture: THREE.CanvasTexture;
  resolution: number;
  lastUsed: number;
}

export interface PageTextureCacheOptions {
  /** Page texture height in pixels (the width follows the page aspect ratio). */
  resolution: number;
  /** Maximum number of page textures kept on the GPU. */
  maxEntries: number;
  anisotropy: number;
  /** Called whenever a texture becomes available, so the scene can re-render. */
  onUpdate: () => void;
  onError?: (index: number, error: unknown) => void;
}

/**
 * Turns document pages into GPU textures lazily.
 *
 * - Only pages in the "wanted" window (current spread ± a few leaves) are rendered.
 * - Pages render one at a time in priority order; anything that leaves the window
 *   before it finishes is cancelled through its AbortSignal (pdf.js cancels the task).
 * - A small LRU keeps recently seen pages so turning back is instant, and evicted
 *   textures are disposed to free GPU memory immediately.
 */
export class PageTextureCache {
  private entries = new Map<number, Entry>();
  private wanted: number[] = [];
  private inFlight: { index: number; controller: AbortController } | null = null;
  private failed = new Set<number>();
  private disposed = false;
  private tick = 0;

  constructor(
    private adapter: BookReaderAdapter,
    private options: PageTextureCacheOptions,
  ) {}

  /** Texture for a page if it's ready (any resolution), otherwise null. */
  get(index: number): THREE.Texture | null {
    const e = this.entries.get(index);
    if (!e) return null;
    e.lastUsed = ++this.tick;
    return e.texture;
  }

  /** Set the pages that should be resident, most important first. */
  request(indices: number[]): void {
    const count = this.adapter.getPageCount();
    this.wanted = [...new Set(indices.filter((i) => i >= 0 && i < count))];
    const keep = new Set(this.wanted);
    if (this.inFlight && !keep.has(this.inFlight.index)) {
      this.inFlight.controller.abort();
      this.inFlight = null;
    }
    this.wanted.forEach((i) => {
      const e = this.entries.get(i);
      if (e) e.lastUsed = ++this.tick;
    });
    this.evict();
    void this.pump();
  }

  setResolution(resolution: number): void {
    if (resolution === this.options.resolution) return;
    this.options.resolution = resolution;
    void this.pump(); // stale entries are re-rendered in place; old textures stay visible meanwhile
  }

  setMaxEntries(maxEntries: number): void {
    this.options.maxEntries = maxEntries;
    this.evict();
  }

  /** Drop all textures, e.g. after EPUB re-pagination changed every page. */
  invalidateAll(): void {
    this.inFlight?.controller.abort();
    this.inFlight = null;
    this.entries.forEach((e) => e.texture.dispose());
    this.entries.clear();
    this.failed.clear();
    void this.pump();
  }

  private evict() {
    const keep = new Set(this.wanted);
    if (this.entries.size <= this.options.maxEntries) return;
    const victims = [...this.entries.entries()].filter(([i]) => !keep.has(i)).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    while (this.entries.size > this.options.maxEntries && victims.length) {
      const [i, e] = victims.shift()!;
      e.texture.dispose();
      this.entries.delete(i);
    }
  }

  private nextJob(): number | null {
    for (const i of this.wanted) {
      if (this.failed.has(i)) continue;
      const e = this.entries.get(i);
      if (!e || e.resolution !== this.options.resolution) return i;
    }
    return null;
  }

  private async pump(): Promise<void> {
    if (this.inFlight || this.disposed) return;
    const index = this.nextJob();
    if (index === null) return;
    const controller = new AbortController();
    this.inFlight = { index, controller };
    const height = this.options.resolution;
    const width = Math.round(height * this.adapter.getPageAspect());
    try {
      const canvas = await this.adapter.renderPage(index, { width, height, signal: controller.signal });
      if (controller.signal.aborted || this.disposed) return;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.options.anisotropy;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      const old = this.entries.get(index);
      this.entries.set(index, { texture, resolution: height, lastUsed: ++this.tick });
      // Dispose the previous resolution only after the new one is in place (no flash of blank paper).
      if (old) queueMicrotask(() => old.texture.dispose());
      this.evict();
      this.options.onUpdate();
    } catch (e) {
      if (!isAbortError(e) && !controller.signal.aborted) {
        this.failed.add(index);
        console.error(`[Bookscape] Failed to render page ${index + 1}`, e);
        this.options.onError?.(index, e);
      }
    } finally {
      if (this.inFlight?.controller === controller) this.inFlight = null;
      if (!this.disposed) void this.pump();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.inFlight?.controller.abort();
    this.entries.forEach((e) => e.texture.dispose());
    this.entries.clear();
  }
}
