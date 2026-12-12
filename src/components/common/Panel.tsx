import { useEffect, useRef, type ReactNode } from 'react';
import { IconClose } from './Icons';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  side?: 'right' | 'left';
  testId?: string;
  /** Wider drawer (galleries, thumbnails). */
  wide?: boolean;
  /**
   * Non-modal: no dimming backdrop and the book stays interactive (search, read-aloud),
   * so readers can keep turning pages with the panel open.
   */
  modeless?: boolean;
}

/**
 * Side drawer on large screens, bottom sheet on small ones. Escape closes it; focus moves
 * into the panel on open and back to the opener on close.
 */
export function Panel({ open, title, onClose, children, side = 'right', testId, wide = false, modeless = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const t = window.setTimeout(() => ref.current?.querySelector<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])')?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey, true);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  const sideCls = side === 'right' ? 'sm:right-3 sm:left-auto' : 'sm:left-3 sm:right-auto';
  return (
    <div className={`fixed inset-0 z-40 ${modeless ? 'pointer-events-none' : ''}`} data-testid={testId}>
      {!modeless && <div className="absolute inset-0 bg-black/30 sm:bg-black/10" onClick={onClose} aria-hidden="true" />}
      <div
        ref={ref}
        role="dialog"
        aria-modal={!modeless}
        aria-label={title}
        className={`glass fade-up pointer-events-auto absolute inset-x-0 bottom-0 ${modeless ? 'max-h-[52dvh]' : 'max-h-[78dvh]'} overflow-hidden rounded-t-3xl sm:top-[calc(4.5rem+var(--safe-top))] sm:bottom-auto ${wide ? 'sm:w-[min(480px,calc(100vw-1.5rem))]' : 'sm:w-[min(380px,calc(100vw-1.5rem))]'} sm:max-h-[calc(100dvh-6.5rem)] sm:rounded-3xl ${sideCls} flex flex-col`}
        style={{ paddingBottom: 'var(--safe-bottom)' }}
      >
        <div className="flex items-center justify-between px-5 pt-3 pb-1">
          <h2 className="font-display text-lg">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}
