import type { Block, BlockKind, ExtractedFlow, InlineStyle, Run } from './FlowExtractor';
import type { Typography } from '../../types/settings';
import { throwIfAborted, yieldToMain } from '../../utils/async';

/**
 * A small book typesetter: lays out extracted chapter blocks onto fixed-size pages.
 *
 * Coordinates are in "layout units" for a page REF_WIDTH wide; the renderer scales them
 * to whatever texture resolution is needed, so pagination never depends on device pixels
 * — only on page shape and typography. That keeps page numbers stable across devices.
 */
export const REF_WIDTH = 600;

export interface FlowPos {
  chapter: number;
  block: number;
  char: number;
}

export type DrawOp =
  | { kind: 'text'; x: number; y: number; text: string; font: string; color: string; href?: string }
  | { kind: 'image'; chapter: number; src: string; x: number; y: number; w: number; h: number }
  | { kind: 'rule'; x1: number; x2: number; y: number };

export interface PageLayout {
  ops: DrawOp[];
  start: FlowPos;
  chapter: number;
  chapterTitle?: string;
  chapterStart: boolean;
}

export interface TypesetChapter {
  href: string;
  title?: string;
  flow: ExtractedFlow;
}

export interface TypesetEnv {
  /** Width of `text` in layout units when drawn with CSS `font`. */
  measure: (text: string, font: string) => number;
  /** Natural size of an image referenced from a chapter, or null if it can't be loaded. */
  imageSize?: (chapter: number, src: string) => Promise<{ w: number; h: number } | null>;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export const FONT_STACKS: Record<Typography['fontFamily'], { body: string; heading: string; mono: string }> = {
  serif: { body: '"Literata", Georgia, "Times New Roman", serif', heading: '"Fraunces", Georgia, serif', mono: 'ui-monospace, Menlo, Consolas, monospace' },
  sans: { body: '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif', heading: '"Inter", system-ui, sans-serif', mono: 'ui-monospace, Menlo, Consolas, monospace' },
  dyslexic: { body: 'Verdana, "Trebuchet MS", system-ui, sans-serif', heading: 'Verdana, system-ui, sans-serif', mono: 'ui-monospace, Menlo, monospace' },
};

interface KindStyle {
  size: number; // multiplier of base size
  weight: number;
  italic?: boolean;
  before: number; // em
  after: number; // em
  heading?: boolean;
  color?: string;
}

const KIND: Record<BlockKind, KindStyle> = {
  h1: { size: 1.75, weight: 600, before: 1.4, after: 1.1, heading: true },
  h2: { size: 1.42, weight: 600, before: 1.3, after: 0.8, heading: true },
  h3: { size: 1.18, weight: 600, before: 1.1, after: 0.5, heading: true },
  h4: { size: 1.02, weight: 600, before: 0.9, after: 0.35, heading: true },
  p: { size: 1, weight: 400, before: 0, after: 0 },
  center: { size: 1, weight: 400, before: 0.3, after: 0.3 },
  blockquote: { size: 0.94, weight: 400, before: 0.35, after: 0.35 },
  li: { size: 0.98, weight: 400, before: 0.12, after: 0.12 },
  pre: { size: 0.8, weight: 400, before: 0.4, after: 0.4 },
  caption: { size: 0.82, weight: 400, italic: true, before: 0.3, after: 0.6, color: '#5d554b' },
};

const INK = '#1c1916';
/** Links are set in a quiet blue-black so they read as links without shouting. */
const LINK_INK = '#24406b';

interface Token {
  text: string;
  font: string;
  width: number;
  space: boolean;
  char: number; // char offset within the block
  sup: boolean;
  href?: string;
}

interface Line {
  tokens: Token[];
  width: number;
  indent: number;
  last: boolean;
}

export class Typesetter {
  readonly pageHeight: number;
  private readonly marginX: number;
  private readonly marginTop: number;
  private readonly marginBottom: number;
  private readonly fonts: (typeof FONT_STACKS)[keyof typeof FONT_STACKS];

  constructor(
    readonly aspect: number,
    readonly typography: Typography,
  ) {
    this.pageHeight = REF_WIDTH / aspect;
    const m = typography.margin;
    this.marginX = 52 * m;
    this.marginTop = 64 * m;
    this.marginBottom = 66 * m;
    this.fonts = FONT_STACKS[typography.fontFamily] ?? FONT_STACKS.serif;
  }

  get contentWidth(): number {
    return REF_WIDTH - this.marginX * 2;
  }

  private fontFor(kind: BlockKind, s: InlineStyle, size: number): string {
    const ks = KIND[kind];
    const italic = s.italic !== Boolean(ks.italic) ? 'italic ' : '';
    const weight = s.bold || ks.heading ? 600 : ks.weight;
    const fam = s.mono || kind === 'pre' ? this.fonts.mono : ks.heading ? this.fonts.heading : this.fonts.body;
    return `${italic}${weight} ${size.toFixed(2)}px ${fam}`;
  }

  private tokenize(block: Extract<Block, { type: 'text' }>, size: number, env: TypesetEnv): Token[] {
    const tokens: Token[] = [];
    let char = 0;
    const pushRun = (r: Run) => {
      const tSize = r.style.sup ? size * 0.65 : r.style.smallCaps ? size * 0.82 : size;
      const font = this.fontFor(block.kind, r.style, tSize);
      const text = r.style.smallCaps ? r.text.toUpperCase() : r.text;
      const parts = block.kind === 'pre' ? text.split(/(\n| +)/) : text.split(/( +)/);
      for (const part of parts) {
        if (!part) continue;
        const space = /^ +$/.test(part);
        tokens.push({ text: part, font, width: part === '\n' ? 0 : env.measure(part, font), space, char, sup: r.style.sup, href: r.style.href });
        char += part.length;
      }
    };
    block.runs.forEach(pushRun);
    return tokens;
  }

  /** Greedy line breaking; words longer than a line are split by characters. */
  private breakLines(tokens: Token[], maxWidth: number, firstIndent: number, env: TypesetEnv): Line[] {
    const lines: Line[] = [];
    let cur: Token[] = [];
    let width = 0;
    let indent = firstIndent;
    const commit = (last: boolean) => {
      while (cur.length && cur[cur.length - 1].space) width -= cur.pop()!.width;
      while (cur.length && cur[0].space) width -= cur.shift()!.width;
      if (cur.length) lines.push({ tokens: cur, width, indent, last });
      cur = [];
      width = 0;
      indent = 0;
    };
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.text === '\n') { commit(true); continue; }
      const avail = maxWidth - indent;
      if (!t.space && t.width > avail) {
        // Hard-split an over-long word (URLs, code).
        if (cur.length) commit(false);
        let chunk = '';
        let start = t.char;
        for (const ch of t.text) {
          const w = env.measure(chunk + ch, t.font);
          if (w > avail && chunk) {
            cur.push({ ...t, text: chunk, width: env.measure(chunk, t.font), char: start });
            width = cur[0].width;
            commit(false);
            start += chunk.length;
            chunk = '';
          }
          chunk += ch;
        }
        if (chunk) { const w = env.measure(chunk, t.font); cur.push({ ...t, text: chunk, width: w, char: start }); width += w; }
        continue;
      }
      if (width + t.width > avail && !t.space && cur.some((c) => !c.space)) commit(false);
      if (t.space && cur.length === 0) continue;
      cur.push(t);
      width += t.width;
    }
    commit(true);
    return lines;
  }

  async layout(chapters: TypesetChapter[], env: TypesetEnv): Promise<PageLayout[]> {
    const pages: PageLayout[] = [];
    const base = this.typography.fontSize;
    const lh = this.typography.lineHeight;
    const top = this.marginTop;
    const bottom = this.pageHeight - this.marginBottom;
    const left = this.marginX;
    const contentW = this.contentWidth;
    let page: PageLayout | null = null;
    let y = top;

    const newPage = (start: FlowPos, chapterTitle: string | undefined, chapterStart: boolean) => {
      page = { ops: [], start, chapter: start.chapter, chapterTitle, chapterStart };
      pages.push(page);
      y = top;
    };

    for (let ci = 0; ci < chapters.length; ci++) {
      throwIfAborted(env.signal);
      const ch = chapters[ci];
      const blocks = ch.flow.blocks;
      if (!blocks.length) continue;
      // Every chapter starts on a fresh page; headings get a "sink" like a printed book.
      newPage({ chapter: ci, block: 0, char: 0 }, ch.title, true);
      const firstIsHeading = blocks[0].type === 'text' && KIND[blocks[0].kind].heading;
      if (firstIsHeading) y = top + this.pageHeight * 0.1;
      let prevKind: BlockKind | 'image' | 'rule' | null = null;

      for (let bi = 0; bi < blocks.length; bi++) {
        const block = blocks[bi];
        const cur = (): PageLayout => page!;
        if (block.type === 'rule') {
          const gap = base * 0.9;
          if (y + gap * 2 > bottom) newPage({ chapter: ci, block: bi, char: 0 }, ch.title, false);
          y += gap;
          cur().ops.push({ kind: 'rule', x1: left + contentW * 0.4, x2: left + contentW * 0.6, y });
          y += gap;
          prevKind = 'rule';
          continue;
        }
        if (block.type === 'image') {
          const size = env.imageSize ? await env.imageSize(ci, block.src) : null;
          if (!size || size.w < 2 || size.h < 2) continue;
          const maxH = (bottom - top) * 0.92;
          let scale = Math.min(contentW / size.w, maxH / size.h, size.w < 160 ? 1 : 2.2);
          let h = size.h * scale;
          const remaining = bottom - y;
          if (h > remaining) {
            if (remaining > (bottom - top) * 0.45 && remaining > h * 0.6) { scale *= remaining / h; h = remaining; }
            else { newPage({ chapter: ci, block: bi, char: 0 }, ch.title, false); }
          }
          const w = size.w * scale;
          if (y > top) y += base * 0.4;
          cur().ops.push({ kind: 'image', chapter: ci, src: block.src, x: left + (contentW - w) / 2, y, w, h });
          y += h + base * 0.6;
          prevKind = 'image';
          continue;
        }

        const ks = KIND[block.kind];
        const size = base * ks.size;
        const lineBox = size * (ks.heading ? Math.max(1.2, lh * 0.85) : lh);
        const inset = block.depth * base * 1.4;
        const maxW = contentW - inset * (block.kind === 'blockquote' ? 2 : 1);
        const indentFirst = block.kind === 'p' && prevKind === 'p' && !block.align ? size * 1.4 : 0;
        const tokens = this.tokenize(block, size, env);
        const lines = this.breakLines(tokens, maxW, indentFirst, env);
        if (!lines.length) continue;

        let before = ks.before * base;
        if (block.kind === 'p' && prevKind !== 'p' && prevKind !== null) before = base * 0.35;
        if (block.kind === 'p' && !block.align && prevKind === 'p' && indentFirst === 0) before = base * 0.5;
        if (y === top || (page as PageLayout | null)?.ops.length === 0) before = 0;

        // Keep headings with at least two following lines.
        if (ks.heading) {
          const need = before + lines.length * lineBox + ks.after * base + 2 * base * lh;
          if (y + need > bottom && (page as PageLayout | null)?.ops.length) {
            newPage({ chapter: ci, block: bi, char: 0 }, ch.title, false);
            before = 0;
          }
        }
        y += before;

        // Ordered/unordered list marker.
        if (block.marker && lines.length) {
          if (y + lineBox > bottom) newPage({ chapter: ci, block: bi, char: lines[0].tokens[0]?.char ?? 0 }, ch.title, false);
          const mFont = this.fontFor(block.kind, { bold: false, italic: false, mono: false, sup: false, smallCaps: false }, size);
          const mw = env.measure(block.marker, mFont);
          cur().ops.push({ kind: 'text', x: left + inset - mw - size * 0.45, y: y + (lineBox - size) / 2 + size * 0.8, text: block.marker, font: mFont, color: INK });
        }

        for (let li = 0; li < lines.length; li++) {
          const line = lines[li];
          if (y + lineBox > bottom) {
            newPage({ chapter: ci, block: bi, char: line.tokens[0]?.char ?? 0 }, ch.title, false);
          }
          const baseline = y + (lineBox - size) / 2 + size * 0.8;
          const lineMax = maxW - line.indent;
          const align = block.align ?? (ks.heading && (block.kind === 'h1' || (block.kind === 'h2' && bi === 0)) ? 'center' : block.kind === 'caption' ? 'center' : undefined);
          const justify = !align && this.typography.justify && !line.last && (block.kind === 'p' || block.kind === 'blockquote' || block.kind === 'li');
          let x = left + inset + line.indent;
          if (align === 'center') x += (lineMax - line.width) / 2;
          else if (align === 'right') x += lineMax - line.width;
          const spaces = line.tokens.filter((t) => t.space).length;
          const extra = justify && spaces > 0 ? (lineMax - line.width) / spaces : 0;
          // Merge consecutive tokens with the same font into one draw call unless justifying.
          let buf = '';
          let bufFont = '';
          let bufX = x;
          let bufSup = false;
          let bufHref: string | undefined;
          const color = ks.color ?? INK;
          const flushBuf = () => {
            if (buf.trim()) {
              const op: DrawOp = { kind: 'text', x: bufX, y: bufSup ? baseline - size * 0.38 : baseline, text: buf, font: bufFont, color: bufHref ? LINK_INK : color };
              if (bufHref) op.href = bufHref;
              cur().ops.push(op);
            }
            buf = '';
          };
          for (const t of line.tokens) {
            if (t.space) {
              if (extra) { flushBuf(); x += t.width + extra; bufX = x; continue; }
            }
            if (t.font !== bufFont || t.sup !== bufSup || t.href !== bufHref) { flushBuf(); bufFont = t.font; bufSup = t.sup; bufHref = t.href; bufX = x; }
            buf += t.text;
            x += t.width;
          }
          flushBuf();
          y += lineBox;
        }
        y += ks.after * base;
        prevKind = block.kind;
      }
      env.onProgress?.((ci + 1) / chapters.length);
      if (ci % 2 === 1) await yieldToMain();
    }
    if (!pages.length) pages.push({ ops: [], start: { chapter: 0, block: 0, char: 0 }, chapter: 0, chapterStart: true });
    return pages;
  }
}

export const comparePos = (a: FlowPos, b: FlowPos): number => a.chapter - b.chapter || a.block - b.block || a.char - b.char;

/** Index of the last page whose start is at or before `pos` (binary search). */
export const pageIndexForPos = (pages: PageLayout[], pos: FlowPos): number => {
  let lo = 0;
  let hi = pages.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (comparePos(pages[mid].start, pos) <= 0) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
};
