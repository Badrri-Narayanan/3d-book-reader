import JSZip from 'jszip';
import { ImageArchiveReader } from './ImageArchiveReader';

/** CBZ: a ZIP of page images. JSZip reads the directory; entries inflate on demand. */
export class CbzReader extends ImageArchiveReader {
  readonly format = 'cbz' as const;
  private zip: JSZip | null = null;

  protected async openArchive(data: ArrayBuffer): Promise<string[]> {
    this.zip = await JSZip.loadAsync(data);
    return Object.values(this.zip.files)
      .filter((f) => !f.dir)
      .map((f) => f.name);
  }

  protected async readEntry(name: string): Promise<Uint8Array> {
    const entry = this.zip?.file(name);
    if (!entry) throw new Error(`Missing archive entry ${name}`);
    return entry.async('uint8array');
  }

  destroy(): void {
    super.destroy();
    this.zip = null;
  }
}
