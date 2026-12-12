import { useEffect, useRef, useState } from 'react';
import { IconButton } from '../common/IconButton';
import { IconMinus, IconNext, IconPlus, IconPrev } from '../common/Icons';
import { useReaderStore } from '../../store/readerStore';
import { useSettingsStore, type ViewPreference, type ZoomMode } from '../../store/settingsStore';
import { stepZoom } from './layout';

export const VIEW_OPTIONS: { id: ViewPreference; label: string; hint: string; icon: string }[] = [
  { id: 'auto', label: 'Auto', hint: '3D book, or single pages on phones held upright', icon: 'M4 12h16M12 4v16' },
  { id: '3d', label: '3D Book', hint: 'The animated 3D book', icon: 'M3 6c3-1.5 6-1.5 9 .5 3-2 6-2 9-.5v13c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5z M12 6.5v13' },
  { id: 'single', label: 'Single Page', hint: 'One page at a time, like a PDF reader', icon: 'M7 3h10v18H7z' },
  { id: 'double', label: 'Two Pages', hint: 'Two pages side by side', icon: 'M2.5 4h9v16h-9z M12.5 4h9v16h-9z' },
  { id: 'scroll', label: 'Continuous', hint: 'All pages in one vertical scroll', icon: 'M7 2h10v8H7z M7 13h10v9H7z' },
];

const Glyph = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** Radio list of view modes (used in the toolbar popover, Display panel and mobile menu). */
export function ViewModePicker({ onPick }: { onPick?: () => void }) {
  const view = useSettingsStore((s) => s.view);
  const update = useSettingsStore((s) => s.update);
  return (
    <div role="radiogroup" aria-label="View mode" className="grid grid-cols-5 gap-1">
      {VIEW_OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={view === o.id}
          title={o.hint}
          onClick={() => {
            update({ view: o.id });
            onPick?.();
          }}
          className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[0.65rem] leading-tight transition hover:bg-white/10 ${view === o.id ? 'bg-white/15 ring-2 ring-brass-400' : ''}`}
          data-testid={`viewmode-${o.id}`}
        >
          <Glyph d={o.icon} />
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Toolbar button with a popover for switching views without leaving the book. */
export function ViewModeButton() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const effective = useReaderStore((s) => s.view);
  const current = VIEW_OPTIONS.find((o) => o.id === effective) ?? VIEW_OPTIONS[1];
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <IconButton label={`View: ${current.label} (1–4)`} active={open} onClick={() => setOpen(!open)} data-testid="view-button" aria-haspopup="true" aria-expanded={open}>
        <Glyph d={current.icon} />
      </IconButton>
      {open && (
        <div className="glass fade-up absolute top-12 right-0 z-30 w-[min(360px,calc(100vw-1.5rem))] rounded-3xl p-3">
          <p className="mb-2 px-1 text-xs uppercase tracking-wider opacity-60">View</p>
          <ViewModePicker onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

const ZOOM_LABEL: Record<Exclude<ZoomMode, 'custom'>, string> = { page: 'Fit page', width: 'Fit width', actual: 'Actual size' };

/** Browser-style zoom for the conventional viewers. */
export function ZoomBar({ hidden, currentScale }: { hidden: boolean; currentScale: number }) {
  const zoomMode = useSettingsStore((s) => s.zoomMode);
  const zoom = useSettingsStore((s) => s.zoom);
  const update = useSettingsStore((s) => s.update);
  const scale = zoomMode === 'custom' ? zoom : currentScale;
  return (
    <div className="chrome chrome-bottom glass absolute right-3 bottom-[calc(4.8rem+var(--safe-bottom))] z-20 flex items-center gap-0.5 rounded-full px-1 py-0.5 text-xs" data-hidden={hidden} data-testid="zoom-bar">
      <IconButton label="Zoom out (Ctrl −)" onClick={() => update({ zoomMode: 'custom', zoom: stepZoom(scale, -1) })} className="!min-h-9 !min-w-9">
        <IconMinus width={16} height={16} />
      </IconButton>
      <span className="w-11 text-center tabular-nums" aria-live="polite" data-testid="zoom-level">
        {Math.round(scale * 100)}%
      </span>
      <IconButton label="Zoom in (Ctrl +)" onClick={() => update({ zoomMode: 'custom', zoom: stepZoom(scale, 1) })} className="!min-h-9 !min-w-9">
        <IconPlus width={16} height={16} />
      </IconButton>
      <label className="sr-only" htmlFor="zoom-mode">
        Zoom preset
      </label>
      <select
        id="zoom-mode"
        value={zoomMode === 'custom' ? '' : zoomMode}
        onChange={(e) => update({ zoomMode: e.target.value as ZoomMode })}
        className="min-h-9 rounded-full bg-transparent px-2 outline-none [&>option]:bg-ink-900"
        data-testid="zoom-mode"
      >
        {zoomMode === 'custom' && <option value="">Custom</option>}
        {(Object.keys(ZOOM_LABEL) as (keyof typeof ZOOM_LABEL)[]).map((m) => (
          <option key={m} value={m}>
            {ZOOM_LABEL[m]}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Large previous/next buttons at the screen edges. Always visible on touch screens (so
 * turning a page never depends on discovering a gesture); on desktop they follow the toolbars.
 */
export function EdgeNav({ hidden, coarse }: { hidden: boolean; coarse: boolean }) {
  const nav = useReaderStore((s) => s.nav);
  const rtl = useReaderStore((s) => s.rtl);
  const status = useReaderStore((s) => s.status);
  if (status !== 'ready') return null;
  const show = coarse || !hidden;
  const btn = 'glass pointer-events-auto grid h-10 w-10 place-items-center rounded-full opacity-60 transition active:scale-95 hover:opacity-100 sm:h-12 sm:w-12 sm:opacity-80';
  return (
    <div className={`pointer-events-none absolute inset-y-0 z-10 flex w-full items-center justify-between px-[max(0.4rem,var(--safe-left))] transition-opacity duration-300 ${show ? 'opacity-100' : 'opacity-0'}`} aria-hidden={!show}>
      <button type="button" className={btn} aria-label={rtl ? 'Next page' : 'Previous page'} onClick={() => (rtl ? nav?.next() : nav?.prev())} tabIndex={show ? 0 : -1} data-testid="edge-left">
        <IconPrev />
      </button>
      <button type="button" className={btn} aria-label={rtl ? 'Previous page' : 'Next page'} onClick={() => (rtl ? nav?.prev() : nav?.next())} tabIndex={show ? 0 : -1} data-testid="edge-right">
        <IconNext />
      </button>
    </div>
  );
}
