import { describe, expect, it } from 'vitest';
import { extractFlow, resolveHref } from '../../src/readers/epub/FlowExtractor';
import { Typesetter, pageIndexForPos, type TypesetChapter } from '../../src/readers/epub/EpubTypesetter';
import { DEFAULT_TYPOGRAPHY } from '../../src/types/settings';

const doc = (html: string) => new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html').documentElement;
// Deterministic measurer: every character is 0.5em wide.
const measure = (text: string, font: string) => text.length * parseFloat(/([\d.]+)px/.exec(font)![1]) * 0.5;

describe('FlowExtractor', () => {
  it('extracts headings, paragraphs, emphasis, lists, quotes, images and anchors', () => {
    const { blocks, anchors } = extractFlow(
      doc(`<h1 id="top">Title</h1><p>Hello <em>world</em> and <strong>bold</strong>.</p>
           <ul><li>One</li><li>Two</li></ul><blockquote><p>Quote</p></blockquote>
           <img src="a.png" alt="A"/><hr/><p id="end" style="text-align:center">Fin</p><script>bad()</script>`),
    );
    const kinds = blocks.map((b) => (b.type === 'text' ? b.kind : b.type));
    expect(kinds).toEqual(['h1', 'p', 'li', 'li', 'blockquote', 'image', 'rule', 'p']);
    const p = blocks[1];
    expect(p.type === 'text' && p.runs.map((r) => [r.text, r.style.italic, r.style.bold])).toEqual([
      ['Hello ', false, false],
      ['world', true, false],
      [' and ', false, false],
      ['bold', false, true],
      ['.', false, false],
    ]);
    expect(blocks[2].type === 'text' && blocks[2].marker).toBe('•');
    expect(anchors.get('top')).toBe(0);
    expect(anchors.get('end')).toBe(7);
    expect(blocks[7].type === 'text' && blocks[7].align).toBe('center');
  });

  it('keeps links on runs, resolved against the chapter path', () => {
    expect(resolveHref('ch2.xhtml#n1', 'OEBPS/text/ch0.xhtml')).toBe('OEBPS/text/ch2.xhtml#n1');
    expect(resolveHref('#top', 'OEBPS/text/ch0.xhtml')).toBe('OEBPS/text/ch0.xhtml#top');
    expect(resolveHref('../notes/n.xhtml', 'OEBPS/text/ch0.xhtml')).toBe('OEBPS/notes/n.xhtml');
    expect(resolveHref('https://example.com/a', 'OEBPS/text/ch0.xhtml')).toBe('https://example.com/a');
    const { blocks } = extractFlow(doc(`<p>See <a href="ch2.xhtml#n1">note <em>one</em></a> or <a href="https://example.com">web</a>.</p>`), 'text/ch0.xhtml');
    const p = blocks[0];
    expect(p.type === 'text' && p.runs.map((r) => [r.text, r.style.href])).toEqual([
      ['See ', undefined],
      ['note ', 'text/ch2.xhtml#n1'],
      ['one', 'text/ch2.xhtml#n1'],
      [' or ', undefined],
      ['web', 'https://example.com'],
      ['.', undefined],
    ]);
  });

  it('flattens table rows and numbers ordered lists', () => {
    const { blocks } = extractFlow(doc(`<ol><li>a</li><li>b</li></ol><table><tr><th>H1</th><th>H2</th></tr><tr><td>x</td><td>y</td></tr></table>`));
    expect(blocks.map((b) => b.type === 'text' && b.marker)).toEqual(['1.', '2.', undefined, undefined]);
    expect(blocks[2].type === 'text' && blocks[2].runs.map((r) => r.text).join('')).toBe('H1 | H2');
  });
});

describe('Typesetter', () => {
  const chapters = (n: number): TypesetChapter[] =>
    Array.from({ length: n }, (_, i) => ({
      href: `ch${i}.xhtml`,
      title: `Chapter ${i + 1}`,
      flow: extractFlow(doc(`<h1>Chapter ${i + 1}</h1>${'<p>' + 'word '.repeat(400) + '</p>'.repeat(1)}<p>${'more text '.repeat(300)}</p>`)),
    }));

  it('paginates, starting every chapter on a new page', async () => {
    const ts = new Typesetter(2 / 3, DEFAULT_TYPOGRAPHY);
    const pages = await ts.layout(chapters(3), { measure });
    expect(pages.length).toBeGreaterThan(3);
    const starts = pages.filter((p) => p.chapterStart).map((p) => p.chapter);
    expect(starts).toEqual([0, 1, 2]);
    // Every text op sits inside the page.
    for (const p of pages) for (const op of p.ops) if (op.kind === 'text') expect(op.y).toBeLessThanOrEqual(ts.pageHeight);
  });

  it('produces more pages with larger type, and locations map back to pages', async () => {
    const small = await new Typesetter(2 / 3, { ...DEFAULT_TYPOGRAPHY, fontSize: 16 }).layout(chapters(2), { measure });
    const large = await new Typesetter(2 / 3, { ...DEFAULT_TYPOGRAPHY, fontSize: 30 }).layout(chapters(2), { measure });
    expect(large.length).toBeGreaterThan(small.length);
    const target = large[large.length - 2].start;
    expect(pageIndexForPos(large, target)).toBe(large.length - 2);
    expect(pageIndexForPos(large, { chapter: 1, block: 0, char: 0 })).toBe(large.findIndex((p) => p.chapter === 1));
  });

  it('carries links onto draw operations as separate, link-coloured runs', async () => {
    const flow = extractFlow(doc(`<p>Read <a href="#later">the later note</a> now.</p>`), 'ch0.xhtml');
    const [page] = await new Typesetter(2 / 3, DEFAULT_TYPOGRAPHY).layout([{ href: 'ch0.xhtml', flow }], { measure });
    const text = page.ops.filter((o) => o.kind === 'text');
    const linked = text.filter((o) => o.kind === 'text' && o.href);
    expect(linked.map((o) => o.kind === 'text' && o.text.trim())).toEqual(['the later note']);
    expect(linked[0].kind === 'text' && linked[0].href).toBe('ch0.xhtml#later');
    expect(text.find((o) => o.kind === 'text' && !o.href && o.text.includes('Read'))).toBeTruthy();
  });
});
