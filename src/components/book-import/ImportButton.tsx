import { useRef } from 'react';
import { IconUpload } from '../common/Icons';

export function ImportButton({ onFiles, variant = 'primary' }: { onFiles: (files: File[]) => void; variant?: 'primary' | 'ghost' }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={
          variant === 'primary'
            ? 'inline-flex min-h-11 items-center gap-2 rounded-full bg-brass-400 px-5 text-sm font-semibold text-ink-950 shadow-lg shadow-brass-500/20 transition hover:bg-brass-300 active:scale-[0.98]'
            : 'inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-sm hover:bg-white/5'
        }
      >
        <IconUpload />
        Import books
      </button>
      <input
        ref={input}
        type="file"
        accept=".pdf,.epub,.cbz,.cbr,application/pdf,application/epub+zip,application/vnd.comicbook+zip,application/vnd.comicbook-rar"
        multiple
        hidden
        data-testid="file-input"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
