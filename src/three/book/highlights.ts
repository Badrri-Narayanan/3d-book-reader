import type { Highlight } from '../materials/PaperMaterial';

type Source = 'search' | 'speech';

/**
 * Highlight rectangles by page, contributed by independent features (search, read-aloud).
 * The book reads this every frame; a version counter lets it skip unchanged work, and
 * listeners trigger a redraw with demand rendering.
 */
class HighlightRegistry {
  private layers = new Map<Source, Map<number, Highlight[]>>();
  private listeners = new Set<() => void>();
  version = 0;

  set(source: Source, pages: Map<number, Highlight[]>): void {
    this.layers.set(source, pages);
    this.bump();
  }

  clear(source: Source): void {
    if (!this.layers.has(source)) return;
    this.layers.delete(source);
    this.bump();
  }

  forPage(index: number): Highlight[] {
    const out: Highlight[] = [];
    // Search first, speech last so the spoken sentence draws on top.
    for (const source of ['search', 'speech'] as const) {
      const list = this.layers.get(source)?.get(index);
      if (list) out.push(...list);
    }
    return out;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private bump() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }
}

export const highlights = new HighlightRegistry();
