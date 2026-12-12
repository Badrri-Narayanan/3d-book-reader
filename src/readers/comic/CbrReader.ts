import { createExtractorFromData, type Extractor } from 'node-unrar-js';
// Vite emits the WebAssembly decoder as a hashed asset with a base-relative URL (GitHub Pages safe).
import wasmUrl from 'node-unrar-js/esm/js/unrar.wasm?url';
import { ImageArchiveReader } from './ImageArchiveReader';
import { DocumentError } from '../interfaces/BookReaderAdapter';

let wasmBinary: Promise<ArrayBuffer> | null = null;
const loadWasm = () => (wasmBinary ??= fetch(wasmUrl).then((r) => {
  if (!r.ok) throw new Error(`Could not load the RAR decoder (${r.status})`);
  return r.arrayBuffer();
}));

/**
 * CBR: a RAR archive of page images, decoded with unrar compiled to WebAssembly
 * (node-unrar-js). Files are extracted individually as pages are needed.
 */
export class CbrReader extends ImageArchiveReader {
  readonly format = 'cbr' as const;
  private data: ArrayBuffer | null = null;
  private extractor: Extractor<Uint8Array> | null = null;

  private async getExtractor(): Promise<Extractor<Uint8Array>> {
    if (!this.extractor) {
      if (!this.data) throw new Error('Archive not open');
      this.extractor = await createExtractorFromData({ data: this.data, wasmBinary: await loadWasm() });
    }
    return this.extractor;
  }

  protected async openArchive(data: ArrayBuffer): Promise<string[]> {
    this.data = data.slice(0);
    try {
      const list = (await this.getExtractor()).getFileList();
      return [...list.fileHeaders].filter((h) => !h.flags.directory).map((h) => h.name);
    } catch (e) {
      const reason = (e as { reason?: string }).reason ?? '';
      if (/PASSWORD|ENCRYPT/i.test(reason)) throw new DocumentError('This comic archive is password protected.', 'encrypted');
      throw new DocumentError('This file is not a valid CBR (RAR) archive.', 'invalid');
    }
  }

  protected async readEntry(name: string): Promise<Uint8Array> {
    const extract = async () => {
      const { files } = (await this.getExtractor()).extract({ files: [name] });
      for (const f of files) if (f.extraction) return f.extraction;
      throw new Error(`Missing archive entry ${name}`);
    };
    try {
      return await extract();
    } catch {
      // Some decoder builds don't allow re-use after an extraction; start a fresh one once.
      this.extractor = null;
      return extract();
    }
  }

  destroy(): void {
    super.destroy();
    this.extractor = null;
    this.data = null;
  }
}
