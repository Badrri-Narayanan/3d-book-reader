// Generates test documents (no third-party content): PDFs of various shapes and sizes,
// and EPUBs with metadata, cover, navigation, styled text and images.
// Usage: node scripts/make-fixtures.mjs  →  tests/fixtures/*
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import JSZip from 'jszip';

const out = new URL('../tests/fixtures/', import.meta.url);
mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- PDF
function pdf({ title, author, pages, outline = [] }) {
  const objs = [];
  const add = (body) => (objs.push(body), objs.length);
  const catalog = add(null);
  const pagesObj = add(null);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
  const pageIds = [];
  const contents = [];
  for (const p of pages) {
    const stream = p.content;
    contents.push(add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`));
    pageIds.push(add(null));
  }
  // Second pass: page dictionaries (link annotations may point at other pages).
  pages.forEach((p, i) => {
    const annots = (p.links ?? []).map((l) => add(`<< /Type /Annot /Subtype /Link /Rect [${l.rect.join(' ')}] /Border [0 0 0] ${l.url ? `/A << /S /URI /URI (${l.url}) >>` : `/Dest [${pageIds[l.page]} 0 R /Fit]`} >>`));
    objs[pageIds[i] - 1] = `<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${p.w} ${p.h}] /Contents ${contents[i]} 0 R /Resources << /Font << /F1 ${font} 0 R /F2 ${fontB} 0 R >> >>${annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : ''} >>`;
  });
  let outlinesRef = '';
  if (outline.length) {
    const outlines = add(null);
    const itemIds = outline.map(() => add(null));
    itemIds.forEach((id, i) => {
      const o = outline[i];
      objs[id - 1] = `<< /Title (${o.title}) /Parent ${outlines} 0 R /Dest [${pageIds[o.page]} 0 R /Fit]${i > 0 ? ` /Prev ${itemIds[i - 1]} 0 R` : ''}${i < itemIds.length - 1 ? ` /Next ${itemIds[i + 1]} 0 R` : ''} >>`;
    });
    objs[outlines - 1] = `<< /Type /Outlines /First ${itemIds[0]} 0 R /Last ${itemIds[itemIds.length - 1]} 0 R /Count ${itemIds.length} >>`;
    outlinesRef = ` /Outlines ${outlines} 0 R /PageMode /UseOutlines`;
  }
  const info = add(`<< /Title (${title}) /Author (${author}) /Producer (Bookscape fixtures) >>`);
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R${outlinesRef} >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  let body = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

const esc = (s) => s.replace(/[()\\]/g, (c) => `\\${c}`);
const textBlock = (x, y, size, lines, font = 'F1', lead = size * 1.4) =>
  `BT /${font} ${size} Tf ${lead} TL ${x} ${y} Td ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
const LOREM = 'Reading is a conversation across time. Each page holds a small piece of a larger argument, and the eye moves line by line through it.';

function textPage(w, h, n, heading) {
  const lines = [];
  for (let i = 0; i < Math.floor((h - 160) / 16); i++) lines.push(`${n}.${i + 1}  ${LOREM.slice(0, Math.floor((w - 120) / 5.6))}`);
  return { w, h, content: `${textBlock(60, h - 70, 20, [heading], 'F2')}\n${textBlock(60, h - 110, 10, lines, 'F1', 16)}\n${textBlock(w / 2 - 10, 30, 9, [String(n)])}` };
}

function diagramPage(w, h, n) {
  let c = textBlock(60, h - 70, 20, ['Figure and table'], 'F2');
  // A bar chart (vector "image") and a ruled table.
  const colors = ['0.85 0.45 0.3', '0.3 0.55 0.8', '0.4 0.7 0.45', '0.8 0.7 0.3'];
  [120, 220, 170, 260].forEach((v, i) => (c += `\n${colors[i]} rg ${80 + i * 90} ${h - 380} 60 ${v * 0.9} re f`));
  c += `\n0 0 0 RG 1 w 70 ${h - 382} m ${w - 70} ${h - 382} l S`;
  const top = h - 460;
  for (let r = 0; r <= 5; r++) c += `\n0.2 0.2 0.2 RG 0.6 w 70 ${top - r * 24} m ${w - 70} ${top - r * 24} l S`;
  for (let col = 0; col <= 3; col++) c += `\n${70 + col * ((w - 140) / 3)} ${top} m ${70 + col * ((w - 140) / 3)} ${top - 120} l S`;
  const cells = [['Format', 'Pages', 'Notes'], ['PDF', 'Fixed', 'Exact layout'], ['EPUB', 'Reflow', 'Typeset'], ['Sample', 'Reflow', 'Built in'], ['Total', '3', 'Adapters']];
  cells.forEach((row, r) => row.forEach((t, col) => (c += `\n0 0 0 rg ${textBlock(78 + col * ((w - 140) / 3), top - 17 - r * 24, 10, [t], r === 0 ? 'F2' : 'F1')}`)));
  c += `\n0 0 0 rg ${textBlock(w / 2 - 10, 30, 9, [String(n)])}`;
  return { w, h, content: c };
}

// Small A4 document with an outline, a diagram page and a landscape page.
const A4 = [595, 842];
writeFileSync(
  new URL('small.pdf', out),
  pdf({
    title: 'Fixture Small PDF',
    author: 'Bookscape Tests',
    pages: [
      { ...textPage(...A4, 1, 'Chapter One'), links: [{ rect: [60, 40, 260, 60], url: 'https://example.com/bookscape' }, { rect: [300, 40, 500, 60], page: 2 }] },
      { ...textPage(612, 792, 2, 'A US Letter page') },
      diagramPage(...A4, 3),
      { ...textPage(842, 595, 4, 'A landscape page') },
      textPage(...A4, 5, 'Chapter Two'),
      { ...textPage(400, 400, 6, 'A square page') },
    ],
    outline: [{ title: 'Chapter One', page: 0 }, { title: 'Figures', page: 2 }, { title: 'Chapter Two', page: 4 }],
  }),
);

// Large document: 400 pages.
writeFileSync(
  new URL('large.pdf', out),
  pdf({ title: 'Fixture Large PDF', author: 'Bookscape Tests', pages: Array.from({ length: 400 }, (_, i) => (i % 25 === 7 ? diagramPage(...A4, i + 1) : textPage(...A4, i + 1, `Section ${i + 1}`))) }),
);

// Landscape slides.
writeFileSync(new URL('landscape.pdf', out), pdf({ title: 'Fixture Slides', author: 'Bookscape Tests', pages: Array.from({ length: 8 }, (_, i) => textPage(960, 540, i + 1, `Slide ${i + 1}`)) }));

writeFileSync(new URL('not-a-pdf.pdf', out), 'This is plain text pretending to be a PDF.');
writeFileSync(new URL('corrupt.epub', out), Buffer.from('PK\x03\x04garbage-garbage-garbage', 'latin1'));

// ---------------------------------------------------------------- PNG (for EPUB images)
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function png(w, h, pixel) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y);
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- EPUB
async function epub(file, { title, author, chapters, withCover = true }) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  const items = chapters.map((c, i) => `<item id="ch${i}" href="text/ch${i}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const spine = chapters.map((_, i) => `<itemref idref="ch${i}"/>`).join('');
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${title.replace(/\W/g, '')}</dc:identifier><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>${withCover ? '<meta name="cover" content="cover-img"/>' : ''}</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${withCover ? '<item id="cover-img" href="images/cover.png" media-type="image/png" properties="cover-image"/>' : ''}<item id="fig" href="images/figure.png" media-type="image/png"/>${items}</manifest>
<spine>${spine}</spine></package>`);
  zip.file('OEBPS/nav.xhtml', `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${chapters.map((c, i) => `<li><a href="text/ch${i}.xhtml">${c.title}</a></li>`).join('')}</ol></nav></body></html>`);
  chapters.forEach((c, i) =>
    zip.file(`OEBPS/text/ch${i}.xhtml`, `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${c.title}</title><style>p{text-indent:1em}</style></head><body>${c.body}</body></html>`),
  );
  if (withCover) zip.file('OEBPS/images/cover.png', png(300, 450, (x, y) => [40 + (y / 450) * 60, 60 + (x / 300) * 40, 110 + (y / 450) * 80]));
  zip.file('OEBPS/images/figure.png', png(240, 140, (x, y) => ((x >> 4) + (y >> 4)) % 2 ? [220, 180, 90] : [70, 110, 160]));
  const buf = await zip.generateAsync({ type: 'nodebuffer', mimeType: 'application/epub+zip' });
  writeFileSync(new URL(file, out), buf);
}

const para = (n, words = 90) =>
  Array.from({ length: n }, (_, i) => `<p>${i === 0 ? '<em>It began</em> quietly. ' : ''}${'The lamp threw a warm circle across the desk, and the pages turned with a soft, papery sound. '.repeat(Math.ceil(words / 18)).trim()} <strong>(${i + 1})</strong></p>`).join('\n');

await epub('sample.epub', {
  title: 'Fixture Reflowable Book',
  author: 'Ada Example',
  chapters: [
    { title: 'Chapter 1: Beginnings', body: `<h1>Chapter 1</h1><h2>Beginnings</h2><p>Skip ahead to <a href="ch2.xhtml#c3">Chapter 3</a>, or visit <a href="https://example.com/epub">the website</a>.</p>${para(8)}<blockquote><p>A quotation, set apart from the text.</p></blockquote><ul><li>First point</li><li>Second point</li></ul>` },
    { title: 'Chapter 2: Pictures', body: `<h1>Chapter 2</h1><p>Here is an illustration:</p><img src="../images/figure.png" alt="Checkered figure"/><p class="caption">Figure 1. A test pattern.</p>${para(6)}` },
    { title: 'Chapter 3: Endings', body: `<h1 id="c3">Chapter 3</h1>${para(10)}<hr/><p style="text-align:center">The End</p>` },
  ],
});
await epub('no-metadata.epub', { title: '', author: '', withCover: false, chapters: [{ title: 'One', body: `<p>Minimal book without title or author.</p>${para(2)}` }] });
// ---------------------------------------------------------------- Comics
// Page images: big readable page numbers drawn as blocky digits, so tests can tell pages apart.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
function comicPage(n, w = 400, h = 600, hue = 0) {
  const label = String(n);
  const cell = 24;
  const ox = (w - label.length * 4 * cell) / 2;
  const oy = h / 2 - 2.5 * cell;
  return png(w, h, (x, y) => {
    // panel borders
    if (x < 12 || y < 12 || x > w - 13 || y > h - 13 || Math.abs(y - h * 0.3) < 4) return [20, 20, 20];
    for (let i = 0; i < label.length; i++) {
      const gx = Math.floor((x - ox - i * 4 * cell) / cell);
      const gy = Math.floor((y - oy) / cell);
      if (gx >= 0 && gx < 3 && gy >= 0 && gy < 5 && DIGITS[+label[i]][gy * 3 + gx] === '1') return [30, 30, 30];
    }
    return [235 - hue, 225, 205 + hue];
  });
}
const comicInfo = (title, writer, manga) => `<?xml version="1.0"?><ComicInfo><Series>${title}</Series><Number>1</Number><Writer>${writer}</Writer><LanguageISO>${manga ? 'ja' : 'en'}</LanguageISO><Manga>${manga ? 'YesAndRightToLeft' : 'No'}</Manga></ComicInfo>`;

{
  const zip = new JSZip();
  // Deliberately unpadded names: natural sort must put 2 before 10.
  for (let i = 1; i <= 12; i++) zip.file(`pages/page${i}.png`, comicPage(i, 400, 600, 20));
  zip.file('ComicInfo.xml', comicInfo('Fixture Manga', 'Mika Test', true));
  zip.file('__MACOSX/pages/._page1.png', 'junk');
  writeFileSync(new URL('manga.cbz', out), await zip.generateAsync({ type: 'nodebuffer' }));
}

// Minimal RAR 4.x writer (stored entries, no compression) — enough for valid CBR fixtures.
function rar(files) {
  const crc16 = (buf) => crc32(buf) & 0xffff;
  const block = (body) => { const crc = Buffer.alloc(2); crc.writeUInt16LE(crc16(body)); return Buffer.concat([crc, body]); };
  const parts = [Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00])];
  const mainHead = Buffer.alloc(11); mainHead[0] = 0x73; mainHead.writeUInt16LE(0, 1); mainHead.writeUInt16LE(13, 3);
  parts.push(block(mainHead));
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'latin1');
    const h = Buffer.alloc(30 + nameBuf.length);
    h[0] = 0x74; h.writeUInt16LE(0x8000, 1); h.writeUInt16LE(32 + nameBuf.length, 3);
    h.writeUInt32LE(data.length, 5); h.writeUInt32LE(data.length, 9); h[13] = 3;
    h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(0x5c210000, 18); h[22] = 20; h[23] = 0x30;
    h.writeUInt16LE(nameBuf.length, 24); h.writeUInt32LE(0x81a4 << 16 >>> 0, 26); nameBuf.copy(h, 30);
    parts.push(block(h), data);
  }
  const end = Buffer.alloc(5); end[0] = 0x7b; end.writeUInt16LE(0x4000, 1); end.writeUInt16LE(7, 3);
  parts.push(block(end));
  return Buffer.concat(parts);
}
writeFileSync(new URL('comic.cbr', out), rar([...Array.from({ length: 8 }, (_, i) => ({ name: `${String(i + 1).padStart(3, '0')}.png`, data: comicPage(i + 1, 420, 640, 0) })), { name: 'ComicInfo.xml', data: Buffer.from(comicInfo('Fixture Comic', 'Ray Test', false)) }]));
writeFileSync(new URL('not-a-comic.cbr', out), 'definitely not a rar archive');

console.log('Fixtures written to tests/fixtures');
