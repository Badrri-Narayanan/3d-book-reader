import { useBookStore } from '../../store/bookStore';
import { IconClose } from '../common/Icons';

/** Import progress, cancellation and errors — one row per file. */
export function ImportTray() {
  const jobs = useBookStore((s) => s.jobs);
  const cancel = useBookStore((s) => s.cancelJob);
  const dismiss = useBookStore((s) => s.dismissJob);
  if (!jobs.length) return null;
  return (
    <div className="fixed right-3 bottom-[calc(0.75rem+var(--safe-bottom))] z-30 flex w-[min(360px,calc(100vw-1.5rem))] flex-col gap-2" aria-live="polite" data-testid="import-tray">
      {jobs.map((j) => (
        <div key={j.id} className="glass fade-up rounded-2xl p-3.5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{j.fileName}</p>
              <p className={`mt-0.5 text-xs ${j.status === 'error' ? 'text-red-300' : 'text-parchment-200/70'}`}>{j.error ?? j.label}</p>
            </div>
            {j.status === 'importing' ? (
              <button type="button" className="rounded-full px-2.5 py-1 text-xs hover:bg-white/10" onClick={() => cancel(j.id)}>
                Cancel
              </button>
            ) : (
              <button type="button" className="icon-btn -m-2" aria-label="Dismiss" onClick={() => dismiss(j.id)}>
                <IconClose width={16} height={16} />
              </button>
            )}
          </div>
          {j.status === 'importing' && (
            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(j.progress * 100)}>
              <div className="h-full rounded-full bg-brass-400 transition-[width] duration-300" style={{ width: `${Math.max(4, j.progress * 100)}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
