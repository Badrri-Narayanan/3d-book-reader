import { IconBack, IconCollapse, IconExpand, IconMinus, IconMore, IconPlus, IconSettings } from '../common/Icons';
import { IconButton } from '../common/IconButton';
import { ThemeSwitch } from './ThemeSwitch';
import { selectCurrentPage, spreadPages, useReaderStore } from '../../store/readerStore';

interface Props {
  hidden: boolean;
  onBack: () => void;
  fullscreen: { immersive: boolean; toggle: () => void; supported: boolean };
}

export function TopBar({ hidden, onBack, fullscreen }: Props) {
  const title = useReaderStore((s) => s.title);
  const pageCount = useReaderStore((s) => s.pageCount);
  const current = useReaderStore(selectCurrentPage);
  const layout = useReaderStore((s) => s.layout);
  const position = useReaderStore((s) => s.position);
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const cameraCommand = useReaderStore((s) => s.cameraCommand);
  const spread = spreadPages(position, pageCount);
  const label =
    layout === 'double' && spread.left !== null && spread.right !== null ? `${spread.left + 1}–${spread.right + 1}` : `${current + 1}`;

  return (
    <header className="chrome chrome-top toolbar-container safe-pad absolute inset-x-0 top-0 z-20 pt-[max(0.5rem,var(--safe-top))]" data-hidden={hidden}>
      <div className="glass mx-auto flex max-w-5xl items-center gap-1 rounded-full px-1.5 py-1">
        <IconButton label="Back to bookshelf" onClick={onBack} data-testid="back-button">
          <IconBack />
        </IconButton>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate font-display text-[0.95rem] leading-tight">{title}</p>
          <p className="text-[0.7rem] opacity-60" aria-live="polite" data-testid="page-indicator">
            {pageCount ? `Page ${label} of ${pageCount}` : 'Loading…'}
          </p>
        </div>
        <div className="hide-compact flex items-center gap-1">
          <ThemeSwitch />
          <IconButton label="Zoom out" onClick={() => cameraCommand('zoomOut')}>
            <IconMinus />
          </IconButton>
          <IconButton label="Zoom in" onClick={() => cameraCommand('zoomIn')}>
            <IconPlus />
          </IconButton>
          <IconButton label="Reading settings" onClick={() => setOverlay('settings')} data-testid="settings-button">
            <IconSettings />
          </IconButton>
        </div>
        <IconButton label={fullscreen.immersive ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen.toggle} data-testid="fullscreen-button">
          {fullscreen.immersive ? <IconCollapse /> : <IconExpand />}
        </IconButton>
        <div className="show-compact">
          <IconButton label="More options" onClick={() => setOverlay('menu')} data-testid="menu-button">
            <IconMore />
          </IconButton>
        </div>
      </div>
    </header>
  );
}
