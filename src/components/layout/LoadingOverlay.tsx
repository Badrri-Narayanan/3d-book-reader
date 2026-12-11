import { useReaderStore } from '../../store/readerStore';
import { IconBook } from '../common/Icons';

export function LoadingOverlay({ onBack }: { onBack: () => void }) {
  const status = useReaderStore((s) => s.status);
  const progress = useReaderStore((s) => s.loadProgress);
  const label = useReaderStore((s) => s.loadLabel);
  const error = useReaderStore((s) => s.error);
  if (status === 'ready' || status === 'idle') return null;
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-ink-950/60 p-6 backdrop-blur-sm" data-testid="loading-overlay">
      <div className="glass fade-up w-full max-w-xs rounded-3xl p-6 text-center" role={status === 'error' ? 'alert' : 'status'}>
        <IconBook width={34} height={34} className="mx-auto text-brass-300" />
        {status === 'error' ? (
          <>
            <p className="mt-3 font-display text-lg">This book couldn't be opened</p>
            <p className="mt-2 text-sm opacity-70">{error}</p>
            <button type="button" onClick={onBack} className="mt-5 rounded-full bg-brass-400 px-5 py-2.5 text-sm font-medium text-ink-950">
              Back to bookshelf
            </button>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm">{label || 'Opening book'}…</p>
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <div className="h-full rounded-full bg-brass-400 transition-[width] duration-300" style={{ width: `${Math.max(6, progress * 100)}%` }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
