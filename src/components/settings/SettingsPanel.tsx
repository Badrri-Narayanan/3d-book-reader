import type { ReactNode } from 'react';
import { Panel } from '../common/Panel';
import { useReaderStore } from '../../store/readerStore';
import { effectiveQuality, useSettingsStore, type MotionPreference } from '../../store/settingsStore';
import { useThemeStore } from '../../store/themeStore';
import { ThemeSwitch } from '../reader-toolbar/ThemeSwitch';
import type { LayoutPreference, QualityPreference, Typography } from '../../types/settings';
import { IconMinus, IconPlus } from '../common/Icons';

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="py-3">
      <div className="mb-2 flex items-baseline justify-between text-sm">
        <span>{label}</span>
        {hint && <span className="text-xs opacity-50">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange, name }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex rounded-full bg-black/15 p-1 text-xs">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={`min-h-9 flex-1 rounded-full px-2 ${value === o.id ? 'bg-white/90 text-ink-900' : 'opacity-70 hover:opacity-100'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Stepper({ value, onChange, min, max, step, format, label }: { value: number; onChange: (v: number) => void; min: number; max: number; step: number; format: (v: number) => string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" className="icon-btn bg-black/10" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
        <IconMinus width={16} height={16} />
      </button>
      <span className="flex-1 text-center text-sm tabular-nums">{format(value)}</span>
      <button type="button" className="icon-btn bg-black/10" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, +(value + step).toFixed(2)))}>
        <IconPlus width={16} height={16} />
      </button>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-black/25 transition peer-checked:bg-brass-400 peer-focus-visible:outline-2 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

export function SettingsPanel({ reflowable, compactExtras }: { reflowable: boolean; compactExtras?: ReactNode }) {
  const overlay = useReaderStore((s) => s.overlay);
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const repaginating = useReaderStore((s) => s.repaginating);
  const settings = useSettingsStore();
  const environment = useThemeStore((s) => s.environment);
  const setEnvironment = useThemeStore((s) => s.setEnvironment);
  const theme = useThemeStore((s) => s.theme);
  const t = settings.typography;
  const setT = (patch: Partial<Typography>) => settings.setTypography(patch);
  const open = overlay === 'settings' || overlay === 'menu';
  const actual = effectiveQuality(settings);

  return (
    <Panel open={open} title={overlay === 'menu' ? 'Options' : 'Reading settings'} onClose={() => setOverlay(null)} testId="settings-panel">
      {compactExtras}
      <div className="divide-y divide-white/10">
        <Row label="Theme">
          <ThemeSwitch />
        </Row>
        {theme === 'realistic' && (
          <Row label="Surroundings">
            <Segmented name="Surroundings" value={environment} onChange={setEnvironment} options={[{ id: 'desk', label: 'Wooden desk' }, { id: 'clean', label: 'Clean' }]} />
          </Row>
        )}
        <Row label="Page layout">
          <Segmented<LayoutPreference> name="Page layout" value={settings.layout} onChange={(layout) => settings.update({ layout })} options={[{ id: 'auto', label: 'Auto' }, { id: 'single', label: 'Single' }, { id: 'double', label: 'Spread' }]} />
        </Row>
        {reflowable && (
          <>
            <Row label="Typeface" hint={repaginating ? 'Setting pages…' : undefined}>
              <Segmented name="Typeface" value={t.fontFamily} onChange={(fontFamily) => setT({ fontFamily })} options={[{ id: 'serif', label: 'Serif' }, { id: 'sans', label: 'Sans' }, { id: 'dyslexic', label: 'Legible' }]} />
            </Row>
            <Row label="Text size">
              <Stepper label="text size" value={t.fontSize} min={14} max={34} step={2} onChange={(fontSize) => setT({ fontSize })} format={(v) => `${v}`} />
            </Row>
            <Row label="Line spacing">
              <Stepper label="line spacing" value={t.lineHeight} min={1.2} max={2} step={0.1} onChange={(lineHeight) => setT({ lineHeight })} format={(v) => v.toFixed(1)} />
            </Row>
            <Row label="Margins">
              <Stepper label="margins" value={t.margin} min={0.6} max={1.6} step={0.2} onChange={(margin) => setT({ margin })} format={(v) => `${Math.round(v * 100)}%`} />
            </Row>
            <div className="py-1">
              <Toggle label="Justify text" checked={t.justify} onChange={(justify) => setT({ justify })} />
            </div>
          </>
        )}
        <Row label="Rendering quality" hint={settings.quality === 'auto' ? `Auto · ${actual}` : undefined}>
          <Segmented<QualityPreference>
            name="Rendering quality"
            value={settings.quality}
            onChange={(quality) => settings.update({ quality })}
            options={[{ id: 'auto', label: 'Auto' }, { id: 'high', label: 'High' }, { id: 'balanced', label: 'Balanced' }, { id: 'performance', label: 'Fast' }]}
          />
        </Row>
        <Row label="Motion">
          <Segmented<MotionPreference> name="Motion" value={settings.motion} onChange={(motion) => settings.update({ motion })} options={[{ id: 'system', label: 'System' }, { id: 'full', label: 'Full' }, { id: 'reduce', label: 'Reduced' }]} />
        </Row>
        <div className="py-2">
          <Toggle label="Mouse wheel zooms" checked={settings.wheelZoom} onChange={(wheelZoom) => settings.update({ wheelZoom })} />
          <Toggle label="Auto-hide controls" checked={settings.autoHideControls} onChange={(autoHideControls) => settings.update({ autoHideControls })} />
        </div>
        <div className="pt-3 text-xs leading-relaxed opacity-60">
          <p className="mb-1 font-medium">Shortcuts</p>
          <p>← → or Space: turn pages · Home/End: first/last · B: bookmark · T: contents · F: fullscreen · Z/X: zoom · R: reset view · Esc: close</p>
        </div>
      </div>
    </Panel>
  );
}
