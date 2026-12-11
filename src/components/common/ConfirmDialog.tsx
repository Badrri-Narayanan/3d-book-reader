import { useEffect, useRef } from 'react';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="glass fade-up w-full max-w-sm rounded-3xl p-6">
        <h2 id="confirm-title" className="font-display text-xl">{title}</h2>
        <p className="mt-2 text-sm text-parchment-200/80">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" className="rounded-full px-4 py-2.5 text-sm hover:bg-white/10" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className={`rounded-full px-4 py-2.5 text-sm font-medium ${danger ? 'bg-red-500/90 text-white hover:bg-red-500' : 'bg-brass-400 text-ink-950 hover:bg-brass-300'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
