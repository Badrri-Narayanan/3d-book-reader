/**
 * Converts (X)HTML chapter content into a flat list of typographic blocks.
 *
 * EPUB content is reflowable HTML; a WebGL texture needs pixels. Rather than trying to
 * screenshot a live iframe (unreliable: tainted canvases, fonts, CSS), we extract the
 * semantic structure — headings, paragraphs, emphasis, lists, quotes, images — and
 * typeset it ourselves onto canvas pages (see EpubTypesetter). This gives exact,
 * deterministic pagination for any page size and typography setting.
 *
 * Known limitations (documented in the README): author CSS classes, floats, complex
 * tables, embedded fonts and fixed-layout EPUBs are approximated, not reproduced.
 */

export interface InlineStyle {
  bold: boolean;
  italic: boolean;
  mono: boolean;
  sup: boolean;
  smallCaps: boolean;
  /** Link target, resolved against the chapter's own path (`chapter.xhtml#id`) or absolute (https:, mailto:). */
  href?: string;
}

export interface Run {
  text: string;
  style: InlineStyle;
}

export type BlockKind = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'blockquote' | 'li' | 'pre' | 'caption' | 'center';

export type Block =
  | { type: 'text'; kind: BlockKind; runs: Run[]; align?: 'left' | 'center' | 'right'; depth: number; marker?: string }
  | { type: 'image'; src: string; alt: string }
  | { type: 'rule' };

export interface ExtractedFlow {
  blocks: Block[];
  /** element id → block index, so TOC fragment links (#section-2) can be resolved. */
  anchors: Map<string, number>;
}

const PLAIN: InlineStyle = { bold: false, italic: false, mono: false, sup: false, smallCaps: false };

const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'header', 'footer', 'aside', 'main', 'nav', 'body',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'li', 'pre', 'figure',
  'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'dl', 'dt', 'dd', 'hr', 'center', 'address',
]);
const SKIP_TAGS = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'noscript', 'iframe', 'video', 'audio', 'object', 'math', 'rp', 'rt']);

const headingKind = (tag: string): BlockKind | null => {
  if (tag === 'h1') return 'h1';
  if (tag === 'h2') return 'h2';
  if (tag === 'h3') return 'h3';
  if (/^h[4-6]$/.test(tag)) return 'h4';
  return null;
};

const readAlign = (el: Element): 'left' | 'center' | 'right' | undefined => {
  const style = (el.getAttribute('style') ?? '').toLowerCase();
  const m = /text-align\s*:\s*(left|center|right)/.exec(style);
  if (m) return m[1] as 'left' | 'center' | 'right';
  const attr = el.getAttribute('align')?.toLowerCase();
  if (attr === 'center' || attr === 'right' || attr === 'left') return attr;
  // Many EPUBs centre via class names; this is a heuristic, not CSS evaluation.
  const cls = (el.getAttribute('class') ?? '').toLowerCase();
  if (/\b(center|centre|centered|title|chapter-title|dedication|epigraph-center)\b/.test(cls)) return 'center';
  return undefined;
};

/** Resolves a link against the chapter's path inside the book; absolute URLs pass through. */
export function resolveHref(href: string, chapterHref: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  try {
    const u = new URL(href, `http://book.invalid/${chapterHref}`);
    return decodeURIComponent(u.pathname.slice(1)) + u.hash;
  } catch {
    return href;
  }
}

const inlineStyleFor = (el: Element, parent: InlineStyle, chapterHref: string): InlineStyle => {
  const tag = el.localName.toLowerCase();
  const s: InlineStyle = { ...parent };
  const href = tag === 'a' ? (el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href')) : null;
  if (href) s.href = resolveHref(href, chapterHref);
  if (tag === 'b' || tag === 'strong') s.bold = true;
  if (tag === 'i' || tag === 'em' || tag === 'cite' || tag === 'var' || tag === 'dfn') s.italic = !parent.italic || tag === 'cite';
  if (tag === 'code' || tag === 'kbd' || tag === 'samp' || tag === 'tt') s.mono = true;
  if (tag === 'sup') s.sup = true;
  const style = (el.getAttribute('style') ?? '').toLowerCase();
  if (/font-weight\s*:\s*(bold|[6-9]00)/.test(style)) s.bold = true;
  if (/font-style\s*:\s*italic/.test(style)) s.italic = true;
  if (/font-variant\s*:\s*small-caps/.test(style)) s.smallCaps = true;
  const cls = (el.getAttribute('class') ?? '').toLowerCase();
  if (/\b(italic|emphasis|em)\b/.test(cls)) s.italic = true;
  if (/\b(bold|strong)\b/.test(cls)) s.bold = true;
  if (/\b(smallcaps|small-caps|sc)\b/.test(cls)) s.smallCaps = true;
  return s;
};

export function extractFlow(root: Element, chapterHref = ''): ExtractedFlow {
  const blocks: Block[] = [];
  const anchors = new Map<string, number>();
  let runs: Run[] = [];
  let current: { kind: BlockKind; align?: 'left' | 'center' | 'right'; depth: number; marker?: string } = { kind: 'p', depth: 0 };
  const pendingAnchors: string[] = [];

  const flush = () => {
    // Normalise whitespace across run boundaries.
    const isPre = current.kind === 'pre';
    const cleaned: Run[] = [];
    for (const r of runs) {
      // Collapse HTML whitespace; keep non-breaking spaces (they must not become break points).
      const text = isPre ? r.text : r.text.replace(/[ \t\n\r\f\v]+/g, ' ');
      if (text) cleaned.push({ text, style: r.style });
    }
    if (!isPre) {
      // trim leading/trailing spaces of the whole block, collapse doubled spaces between runs
      while (cleaned.length && !cleaned[0].text.trim()) cleaned.shift();
      while (cleaned.length && !cleaned[cleaned.length - 1].text.trim()) cleaned.pop();
      if (cleaned.length) {
        cleaned[0] = { ...cleaned[0], text: cleaned[0].text.replace(/^ +/, '') };
        const last = cleaned.length - 1;
        cleaned[last] = { ...cleaned[last], text: cleaned[last].text.replace(/ +$/, '') };
        for (let i = 1; i < cleaned.length; i++) {
          if (cleaned[i - 1].text.endsWith(' ') && cleaned[i].text.startsWith(' ')) cleaned[i] = { ...cleaned[i], text: cleaned[i].text.slice(1) };
        }
      }
    }
    if (cleaned.some((r) => r.text.trim())) {
      for (const a of pendingAnchors.splice(0)) anchors.set(a, blocks.length);
      blocks.push({ type: 'text', kind: current.kind, runs: cleaned, align: current.align, depth: current.depth, marker: current.marker });
      current = { ...current, marker: undefined };
    }
    runs = [];
  };

  const pushImage = (src: string | null, alt: string) => {
    if (!src) return;
    flush();
    for (const a of pendingAnchors.splice(0)) anchors.set(a, blocks.length);
    blocks.push({ type: 'image', src, alt });
  };

  const walk = (node: Node, style: InlineStyle, depth: number, listCounter: { n: number; ordered: boolean } | null) => {
    if (node.nodeType === 3) {
      runs.push({ text: node.nodeValue ?? '', style });
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.localName.toLowerCase();
    if (SKIP_TAGS.has(tag)) return;
    if ((el.getAttribute('style') ?? '').replace(/\s/g, '').includes('display:none') || el.hasAttribute('hidden')) return;
    const id = el.getAttribute('id');
    if (id) pendingAnchors.push(id);

    if (tag === 'img') return pushImage(el.getAttribute('src'), el.getAttribute('alt') ?? '');
    if (tag === 'image') return pushImage(el.getAttribute('href') ?? el.getAttribute('xlink:href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href'), '');
    if (tag === 'svg') {
      el.querySelectorAll('image').forEach((img) => walk(img, style, depth, listCounter));
      return;
    }
    if (tag === 'br') {
      if (current.kind === 'pre') runs.push({ text: '\n', style });
      else {
        // A line break inside a paragraph (common in poetry): split into a new block that keeps the kind.
        const keep = { ...current };
        flush();
        current = keep;
      }
      return;
    }
    if (tag === 'hr') {
      flush();
      blocks.push({ type: 'rule' });
      return;
    }

    if (!BLOCK_TAGS.has(tag)) {
      const s = inlineStyleFor(el, style, chapterHref);
      el.childNodes.forEach((c) => walk(c, s, depth, listCounter));
      return;
    }

    // Block-level element: flush what came before, then set the block context.
    flush();
    const prev = current;
    const align = readAlign(el) ?? (tag === 'center' ? 'center' : undefined);
    let nextCounter = listCounter;
    let nextDepth = depth;
    const h = headingKind(tag);
    if (h) current = { kind: h, align, depth };
    else if (tag === 'blockquote') { nextDepth = depth + 1; current = { kind: 'blockquote', align, depth: nextDepth }; }
    else if (tag === 'pre') current = { kind: 'pre', depth };
    else if (tag === 'figcaption' || tag === 'caption' || /\bcaption\b/i.test(el.getAttribute('class') ?? '')) current = { kind: 'caption', align: 'center', depth };
    else if (tag === 'ul' || tag === 'ol') { nextDepth = depth + 1; nextCounter = { n: 0, ordered: tag === 'ol' }; }
    else if (tag === 'li') {
      const c = listCounter ?? { n: 0, ordered: false };
      c.n += 1;
      current = { kind: 'li', align, depth: Math.max(1, depth), marker: c.ordered ? `${c.n}.` : '•' };
    } else if (tag === 'dd') current = { kind: 'blockquote', align, depth: depth + 1 };
    else current = { kind: prev.kind === 'blockquote' || prev.kind === 'li' ? prev.kind : 'p', align: align ?? (prev.kind === 'blockquote' ? prev.align : undefined), depth };

    const s = h ? { ...style, bold: false } : inlineStyleFor(el, style, chapterHref);
    if (tag === 'tr') {
      // Tables are flattened to one line per row; cells are separated by an en space + bar.
      const cells = Array.from(el.children).filter((c) => /^t[dh]$/.test(c.localName));
      cells.forEach((cell, i) => {
        if (i > 0) runs.push({ text: '  |  ', style });
        cell.childNodes.forEach((c) => walk(c, cell.localName === 'th' ? { ...s, bold: true } : s, nextDepth, nextCounter));
      });
    } else {
      el.childNodes.forEach((c) => walk(c, s, nextDepth, nextCounter));
    }
    flush();
    current = { ...prev, marker: undefined };
  };

  const body = root.querySelector('body') ?? root;
  walk(body, PLAIN, 0, null);
  flush();
  return { blocks, anchors };
}
