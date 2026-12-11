/** Normalise free-form metadata strings coming from PDF Info dictionaries and OPF files. */
export const cleanMetaString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const v = value.replace(/\s+/g, ' ').trim();
  if (!v || /^untitled$/i.test(v) || /^unknown$/i.test(v)) return undefined;
  return v;
};

/** "my_great-book (v2).pdf" → "My Great Book (v2)" — used when metadata has no title. */
export const titleFromFileName = (fileName: string): string => {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return 'Untitled';
  return base.replace(/\b\w/g, (c) => c.toUpperCase());
};

/** Common physical page shapes; used to give an EPUB (which has no page size) a book-like shape. */
export const NOVEL_ASPECT = 6 / 9;

export const clampAspect = (aspect: number): number => {
  if (!Number.isFinite(aspect) || aspect <= 0) return NOVEL_ASPECT;
  return Math.min(1.8, Math.max(0.45, aspect));
};
