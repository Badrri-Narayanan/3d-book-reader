import { FlowBookReader, type FlowSource } from '../common/FlowBookReader';
import { SAMPLE_AUTHOR, SAMPLE_CHAPTERS, SAMPLE_TITLE } from './sampleContent';
import { canvasToBlob, createCanvas, get2d } from '../common/canvas';

/** The built-in sample book: original HTML chapters fed through the EPUB typesetter. */
export class SampleReader extends FlowBookReader {
  readonly format = 'sample' as const;

  protected async loadSource(): Promise<FlowSource> {
    const parser = new DOMParser();
    return {
      title: SAMPLE_TITLE,
      author: SAMPLE_AUTHOR,
      language: 'en',
      chapters: SAMPLE_CHAPTERS.map((c) => ({
        href: c.href,
        title: c.href === 'title.xhtml' ? undefined : c.title,
        root: parser.parseFromString(`<html><body>${c.html}</body></html>`, 'text/html').documentElement,
      })),
      toc: SAMPLE_CHAPTERS.filter((c) => c.href !== 'title.xhtml').map((c) => ({ label: c.title, href: c.href, depth: 0 })),
    };
  }

  protected async loadImageBlob(_chapter: number, src: string): Promise<Blob | null> {
    if (src !== 'sample:anatomy') return null;
    return canvasToBlob(drawAnatomyDiagram(), 'image/png');
  }

  async getCoverImage(): Promise<Blob | null> {
    return null;
  }
}

/** A small labelled line drawing of a book's anatomy, drawn procedurally. */
function drawAnatomyDiagram(): HTMLCanvasElement {
  const c = createCanvas(900, 520);
  const ctx = get2d(c);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 900, 520);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2b2622';
  ctx.lineJoin = 'round';
  // Closed book in perspective.
  ctx.beginPath();
  ctx.moveTo(250, 120); ctx.lineTo(560, 80); ctx.lineTo(700, 150); ctx.lineTo(390, 200); ctx.closePath();
  ctx.fillStyle = '#e9dcc4'; ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(390, 200); ctx.lineTo(700, 150); ctx.lineTo(700, 250); ctx.lineTo(390, 300); ctx.closePath();
  ctx.fillStyle = '#f7f1e6'; ctx.fill(); ctx.stroke();
  for (let i = 1; i < 9; i++) {
    ctx.beginPath(); ctx.lineWidth = 1; ctx.moveTo(392, 200 + i * 11); ctx.lineTo(698, 150 + i * 11); ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(250, 120); ctx.quadraticCurveTo(225, 170, 250, 220); ctx.lineTo(390, 300); ctx.lineTo(390, 200); ctx.closePath();
  ctx.fillStyle = '#8c5a3c'; ctx.fill(); ctx.stroke();
  ctx.font = '600 26px Georgia, serif';
  ctx.fillStyle = '#2b2622';
  const label = (text: string, x: number, y: number, tx: number, ty: number) => {
    ctx.beginPath(); ctx.lineWidth = 1.5; ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(text, tx + (tx < x ? -ctx.measureText(text).width - 8 : 8), ty + 8);
  };
  label('Board (cover)', 480, 130, 560, 40);
  label('Spine', 300, 230, 150, 300);
  label('Fore-edge', 620, 230, 760, 330);
  label('Text block', 520, 250, 470, 420);
  label('Head', 640, 140, 770, 110);
  return c;
}
