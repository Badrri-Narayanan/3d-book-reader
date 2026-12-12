import { useSettingsStore } from '../../store/settingsStore';
import { VIEWPOINTS, VIEWPOINT_ORDER } from '../../three/scene/viewpoints';

/** Tiny diagrams of each camera position, so the choice is visual rather than verbal. */
const ICONS: Record<string, string> = {
  reading: 'M4 15l8-4 8 4-8 4z M12 3v6',
  classic: 'M4 9h16v8H4z M12 9v8',
  top: 'M5 6h14v12H5z M12 6v12',
  desk: 'M2 18l9-5 11 3-9 5z M18 4l-3 7',
  hand: 'M5 9l7-3 7 3-7 4z M5 9v4l7 4 7-4V9 M3 16c1 3 4 4 6 3 M21 16c-1 3-4 4-6 3',
  closeup: 'M6 5h12v14H6z M9 9h6 M9 12h6 M9 15h4',
  side: 'M3 15h18v2H3z M5 13h14v2H5z M20 6l-4 6',
  scene: 'M2 18h20 M4 18l5-7 4 4 3-3 6 6 M10 16h4',
};

export function ViewpointPicker() {
  const viewpoint = useSettingsStore((s) => s.viewpoint);
  const update = useSettingsStore((s) => s.update);
  return (
    <div role="radiogroup" aria-label="Camera viewpoint" className="grid grid-cols-4 gap-1.5">
      {VIEWPOINT_ORDER.map((id) => {
        const v = VIEWPOINTS[id];
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={viewpoint === id}
            title={v.hint}
            onClick={() => update({ viewpoint: id })}
            className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[0.68rem] transition hover:bg-white/10 ${viewpoint === id ? 'bg-white/15 ring-2 ring-brass-400' : ''}`}
            data-testid={`view-${id}`}
          >
            <svg width="26" height="22" viewBox="0 0 24 22" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[id]} />
            </svg>
            {v.label}
          </button>
        );
      })}
    </div>
  );
}
