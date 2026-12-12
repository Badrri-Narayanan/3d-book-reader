import type { ReactNode } from 'react';
import { IconBack, IconCollapse, IconExpand, IconLandscape, IconMore, IconSearch, IconSettings, IconSpeaker, IconMonitor } from '../common/Icons';
import { IconButton } from '../common/IconButton';
import { selectCurrentPage, spreadPages, useReaderStore } from '../../store/readerStore';
import { useSpeechStore } from '../../store/speechStore';

interface Props {
  hidden: boolean;
  onBack: () => void;
  fullscreen: { immersive: boolean; toggle: () => void; supported: boolean };
  /** View-mode switcher (3D, single, two pages, continuous). */
  viewButton?: ReactNode;
}

export function TopBar({ hidden, onBack, fullscreen, viewButton }: Props) {
  const title = useReaderStore((s) => s.title);
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const layout = useReaderStore((s) => s.layout);
  const position = useReaderStore((s) => s.position);
  const overlay = useReaderStore((s) => s.overlay);
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const speaking = useSpeechStore((s) => s.status !== 'idle');
  const spread = spreadPages(position, pageCount);
  const label = layout === 'double' && spread.left !== null && spread.right !== null ? `${spread.left + 1}–${spread.right + 1}` : `${current + 1}`;
  const toggle = (o: Parameters<typeof setOverlay>[0]) => setOverlay(overlay === o ? null : o);

  return (
    <header className="chrome chrome-top toolbar-container safe-pad absolute inset-x-0 top-0 z-20 pt-[max(0.5rem,var(--safe-top))]" data-hidden={hidden}>
      <div className="glass mx-auto flex max-w-5xl items-center gap-0.5 rounded-full px-1.5 py-1">
        <IconButton label="Back to bookshelf" onClick={onBack} data-testid="back-button">
          <IconBack />
        </IconButton>
        <button type="button" className="min-w-0 flex-1 rounded-2xl px-2 py-1 text-left transition hover:bg-white/5" onClick={() => toggle('goto')} title="Go to page (G)" data-testid="goto-button">
          <p className="truncate font-display text-[0.95rem] leading-tight">{title}</p>
          <p className="text-[0.7rem] opacity-60" aria-live="polite" data-testid="page-indicator">
            {pageCount ? `Page ${label} of ${pageCount}` : 'Loading…'}
          </p>
        </button>
        {viewButton}
        <IconButton label="Search (Ctrl+F)" active={overlay === 'search'} onClick={() => toggle('search')} data-testid="search-button">
          <IconSearch />
        </IconButton>
        <div className="hide-compact flex items-center gap-0.5">
          <IconButton label="Read aloud (L)" active={overlay === 'speech' || speaking} onClick={() => toggle('speech')} data-testid="speech-button">
            <IconSpeaker />
          </IconButton>
          <IconButton label="Environment & sounds (E)" active={overlay === 'environment'} onClick={() => toggle('environment')} data-testid="environment-button">
            <IconLandscape />
          </IconButton>
          <IconButton label="Display: reading mode, Night Light, camera (D)" active={overlay === 'display'} onClick={() => toggle('display')} data-testid="display-button">
            <IconMonitor />
          </IconButton>
          <IconButton label="Reading settings" active={overlay === 'settings'} onClick={() => toggle('settings')} data-testid="settings-button">
            <IconSettings />
          </IconButton>
        </div>
        <IconButton label={fullscreen.immersive ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen.toggle} data-testid="fullscreen-button">
          {fullscreen.immersive ? <IconCollapse /> : <IconExpand />}
        </IconButton>
        <div className="show-compact">
          <IconButton label="More options" active={overlay === 'menu'} onClick={() => toggle('menu')} data-testid="menu-button">
            <IconMore />
          </IconButton>
        </div>
      </div>
    </header>
  );
}
