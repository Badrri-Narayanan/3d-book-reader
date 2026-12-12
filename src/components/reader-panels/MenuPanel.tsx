import type { ReactNode } from 'react';
import { Panel } from '../common/Panel';
import { useReaderStore, type Overlay } from '../../store/readerStore';
import { IconGrid, IconHash, IconLandscape, IconList, IconMonitor, IconSettings, IconSpeaker } from '../common/Icons';

const ITEMS: { overlay: Exclude<Overlay, null>; label: string; icon: ReactNode }[] = [
  { overlay: 'display', label: 'Display & camera', icon: <IconMonitor /> },
  { overlay: 'environment', label: 'Environment & sounds', icon: <IconLandscape /> },
  { overlay: 'speech', label: 'Read aloud', icon: <IconSpeaker /> },
  { overlay: 'goto', label: 'Go to page', icon: <IconHash /> },
  { overlay: 'thumbnails', label: 'Page thumbnails', icon: <IconGrid /> },
  { overlay: 'toc', label: 'Contents & bookmarks', icon: <IconList /> },
  { overlay: 'settings', label: 'Reading settings', icon: <IconSettings /> },
];

/** Compact screens: one menu that opens every tool, instead of a crowded toolbar. */
export function MenuPanel() {
  const open = useReaderStore((s) => s.overlay === 'menu');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  return (
    <Panel open={open} title="Reader" onClose={() => setOverlay(null)} testId="menu-panel">
      <ul className="grid grid-cols-2 gap-2">
        {ITEMS.map((it) => (
          <li key={it.overlay}>
            <button type="button" onClick={() => setOverlay(it.overlay)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-black/10 px-3 text-left text-sm hover:bg-white/10">
              {it.icon}
              {it.label}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
