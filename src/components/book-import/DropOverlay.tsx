import { IconUpload } from '../common/Icons';

export function DropOverlay({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-ink-950/70 p-6 backdrop-blur-sm">
      <div className="fade-up flex flex-col items-center gap-3 rounded-[2rem] border-2 border-dashed border-brass-400/70 px-14 py-12 text-center">
        <IconUpload width={36} height={36} className="text-brass-300" />
        <p className="font-display text-2xl">Drop to add to your library</p>
        <p className="text-sm text-parchment-200/70">PDF, EPUB, CBZ and CBR · stored only on this device</p>
      </div>
    </div>
  );
}
