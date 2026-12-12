import type { ReactNode } from 'react';
import { Panel } from '../common/Panel';
import { useReaderStore } from '../../store/readerStore';
import { useReadingModeStore } from '../../store/readingModeStore';
import { READING_MODES, type ReadingModeId } from '../../three/themes/readingModes';
import { ThemeSwitch } from '../reader-toolbar/ThemeSwitch';
import { ViewpointPicker } from './ViewpointPicker';
import { ViewModePicker } from '../viewer/ViewControls';
import { IconButton } from '../common/IconButton';
import { IconMinus, IconPlus, IconReset } from '../common/Icons';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-b border-white/10 py-3 last:border-0">
    <h3 className="mb-2 text-xs uppercase tracking-wider opacity-60">{title}</h3>
    {children}
  </section>
);

export function DisplayPanel() {
  const open = useReaderStore((s) => s.overlay === 'display');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const cameraCommand = useReaderStore((s) => s.cameraCommand);
  const { mode, warmth, brightness, nightLight, set } = useReadingModeStore();

  return (
    <Panel open={open} title="Display" onClose={() => setOverlay(null)} testId="display-panel">
      <Section title="View">
        <ViewModePicker />
      </Section>
      <Section title="Reading mode">
        <div role="radiogroup" aria-label="Reading mode" className="grid grid-cols-4 gap-2">
          {(Object.keys(READING_MODES) as ReadingModeId[]).map((id) => {
            const m = READING_MODES[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={mode === id}
                onClick={() => set({ mode: id, ...(id === 'warm' && !nightLight ? { nightLight: true } : {}) })}
                className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 text-[0.7rem] transition hover:bg-white/10 ${mode === id ? 'ring-2 ring-brass-400' : ''}`}
                data-testid={`mode-${id}`}
              >
                <span className="grid h-10 w-full place-items-center rounded-xl font-display text-base shadow-inner" style={{ background: m.swatch[0], color: m.swatch[1] }}>
                  Aa
                </span>
                {m.label}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Night Light">
        <label className="flex min-h-11 cursor-pointer items-center justify-between text-sm">
          <span>Warm screen filter</span>
          <input type="checkbox" role="switch" className="h-5 w-5 accent-[var(--color-brass-400)]" checked={nightLight} onChange={(e) => set({ nightLight: e.target.checked })} data-testid="night-light-toggle" />
        </label>
        <label className={`mt-1 block text-xs ${nightLight ? '' : 'opacity-40'}`}>
          Warmth · {Math.round(warmth * 100)}%
          <input type="range" className="page-slider" min={0} max={100} value={Math.round(warmth * 100)} disabled={!nightLight} style={{ ['--fill' as string]: `${warmth * 100}%` }} onChange={(e) => set({ warmth: Number(e.target.value) / 100 })} />
        </label>
        <label className="mt-1 block text-xs">
          Brightness · {Math.round(brightness * 100)}%
          <input type="range" className="page-slider" min={35} max={100} value={Math.round(brightness * 100)} style={{ ['--fill' as string]: `${((brightness - 0.35) / 0.65) * 100}%` }} onChange={(e) => set({ brightness: Number(e.target.value) / 100 })} data-testid="brightness" />
        </label>
      </Section>
      <Section title="Book style">
        <ThemeSwitch />
      </Section>
      <Section title="Camera">
        <ViewpointPicker />
        <div className="mt-2 flex items-center justify-center gap-2">
          <IconButton label="Zoom out" onClick={() => cameraCommand('zoomOut')}>
            <IconMinus />
          </IconButton>
          <IconButton label="Reset view" onClick={() => cameraCommand('reset')}>
            <IconReset />
          </IconButton>
          <IconButton label="Zoom in" onClick={() => cameraCommand('zoomIn')}>
            <IconPlus />
          </IconButton>
        </div>
      </Section>
    </Panel>
  );
}
