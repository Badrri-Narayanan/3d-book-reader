import { useEffect, type ReactNode } from 'react';
import { Panel } from '../common/Panel';
import { IconButton } from '../common/IconButton';
import { IconClose, IconMute, IconPause, IconPlay, IconStop, IconVolume } from '../common/Icons';
import { useReaderStore } from '../../store/readerStore';
import { resolveEnvironment, useActiveEnvironment, useEnvironmentStore } from '../../store/environmentStore';
import { useAudioStore } from '../../store/audioStore';
import { useReadingModeStore } from '../../store/readingModeStore';
import { CATEGORIES, ENVIRONMENTS, envOrDefault } from '../../three/environments/registry';
import { PRESETS } from '../../three/environments/presets';
import type { TimeOfDay } from '../../three/environments/types';
import { SOUNDS, SOUND_GROUPS, type SoundId } from '../../services/audio/sounds';
import { ambient } from '../../services/audio/AmbientEngine';

const TIME_LABEL: Record<TimeOfDay, string> = { day: 'Day', sunset: 'Sunset', evening: 'Evening', night: 'Night' };

function Slider({ label, value, onChange, min = 0, max = 1, testId }: { label: ReactNode; value: number; onChange: (v: number) => void; min?: number; max?: number; testId?: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block text-xs">
      <span className="flex justify-between opacity-80">
        <span>{label}</span>
        <span className="tabular-nums">{Math.round(pct)}%</span>
      </span>
      <input type="range" className="page-slider" min={0} max={1000} value={Math.round(pct * 10)} style={{ ['--fill' as string]: `${pct}%` }} onChange={(e) => onChange(min + (Number(e.target.value) / 1000) * (max - min))} data-testid={testId} />
    </label>
  );
}

function SoundMixer() {
  const { playing, starting, master, ambience, music, muted, mix, keepMix, error, play, pause, stop, setLevels, setLayer, removeLayer, setKeepMix, setMix } = useAudioStore();
  const envId = useEnvironmentStore((s) => s.envId);
  const env = envOrDefault(envId);
  const available = (Object.keys(SOUNDS) as SoundId[]).filter((id) => !mix.some((m) => m.id === id));
  return (
    <section className="mt-5" aria-label="Ambient sound">
      <div className="flex items-center justify-between">
        <h3 className="text-xs uppercase tracking-wider opacity-60">Soundscape</h3>
        <div className="flex items-center">
          {playing ? (
            <IconButton label="Pause sounds" onClick={() => void pause()} data-testid="audio-pause">
              <IconPause />
            </IconButton>
          ) : (
            <IconButton label="Play sounds" onClick={() => void play()} disabled={starting} data-testid="audio-play">
              <IconPlay />
            </IconButton>
          )}
          <IconButton label="Stop sounds" onClick={() => void stop()}>
            <IconStop />
          </IconButton>
          <IconButton label={muted ? 'Unmute' : 'Mute'} active={muted} onClick={() => setLevels({ muted: !muted })} data-testid="audio-mute">
            {muted ? <IconMute /> : <IconVolume />}
          </IconButton>
        </div>
      </div>
      {!ambient.supported && <p className="text-xs text-red-300">This browser doesn't support Web Audio, so ambient sound is unavailable.</p>}
      {error && <p className="text-xs text-red-300">{error}</p>}
      {!playing && ambient.supported && <p className="text-xs opacity-60">{starting ? 'Preparing sounds…' : 'Sound never starts by itself — press play. Everything is synthesised in your browser.'}</p>}
      <div className="mt-2 space-y-2">
        <Slider label="Master" value={master} onChange={(v) => setLevels({ master: v })} testId="audio-master" />
        <Slider label="Ambience" value={ambience} onChange={(v) => setLevels({ ambience: v })} />
        <Slider label="Music" value={music} onChange={(v) => setLevels({ music: v })} />
      </div>
      <h4 className="mt-4 mb-1 text-xs opacity-70">Layers</h4>
      <ul className="space-y-1.5" data-testid="audio-layers">
        {mix.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <div className="flex-1">
              <Slider label={SOUNDS[m.id].label} value={m.volume} onChange={(v) => setLayer(m.id, v)} />
            </div>
            <button type="button" className="icon-btn !min-h-9 !min-w-9" aria-label={`Remove ${SOUNDS[m.id].label}`} onClick={() => removeLayer(m.id)}>
              <IconClose width={14} height={14} />
            </button>
          </li>
        ))}
        {!mix.length && <li className="text-xs opacity-60">No layers — add one below.</li>}
      </ul>
      <div className="mt-2 flex gap-2">
        <select
          aria-label="Add a sound layer"
          className="min-h-10 flex-1 rounded-xl bg-black/15 px-2 text-xs outline-none [&>optgroup]:bg-ink-900 [&>option]:bg-ink-900"
          value=""
          onChange={(e) => e.target.value && setLayer(e.target.value as SoundId, 0.6)}
          data-testid="audio-add"
        >
          <option value="">+ Add a sound…</option>
          {SOUND_GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {available
                .filter((id) => SOUNDS[id].group === g)
                .map((id) => (
                  <option key={id} value={id}>
                    {SOUNDS[id].label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <button type="button" className="rounded-xl bg-black/15 px-3 text-xs hover:bg-white/10" onClick={() => setMix(env.sounds)}>
          Use {env.name} sounds
        </button>
      </div>
      <label className="mt-2 flex min-h-10 cursor-pointer items-center justify-between text-xs">
        Keep my mix when changing environment
        <input type="checkbox" checked={keepMix} onChange={(e) => setKeepMix(e.target.checked)} />
      </label>
    </section>
  );
}

export function EnvironmentPanel() {
  const open = useReaderStore((s) => s.overlay === 'environment');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const { envId, time, timeMode, clockTime, brightness, animations, minimal, previewId, previewTime, set, preview, apply } = useEnvironmentStore();
  const audio = useAudioStore();
  const { env: shown, time: shownTime, auto: shownAuto } = useActiveEnvironment();
  // The applied scene as it looks now, ignoring any preview.
  const current = resolveEnvironment({ envId, time, timeMode, clockTime, previewId: null, previewTime: null });
  const pickTime = (t: TimeOfDay) => (previewId ? useEnvironmentStore.setState({ previewTime: t }) : set({ time: t, timeMode: 'manual' }));
  // Auto is a reader-wide mode, so choosing it while previewing also applies it to the current scene.
  const pickAuto = () => {
    if (previewId) useEnvironmentStore.setState({ previewTime: null });
    set({ timeMode: 'clock' });
  };

  // Previews also preview their sounds while audio is playing; cancel restores the mix.
  useEffect(() => {
    if (!audio.playing || audio.keepMix) return;
    if (previewId) void ambient.setMix(envOrDefault(previewId).sounds);
    else void ambient.setMix(audio.mix);
  }, [previewId, audio.playing, audio.keepMix, audio.mix]);

  const close = () => {
    preview(null);
    setOverlay(null);
  };
  const commit = (id: string, t?: TimeOfDay) => apply(id, t);

  return (
    <Panel open={open} title="Environment" onClose={close} testId="environment-panel" wide>
      <p className="mb-3 text-xs opacity-70" data-testid="environment-current">
        Now: <strong>{current.env.name}</strong>
        {current.env.times.length > 1 ? ` · ${TIME_LABEL[current.time]}${current.auto ? ' (auto)' : ''}` : ''}
      </p>

      {previewId && (
        <div className="sticky top-0 z-10 mb-3 flex items-center gap-2 rounded-2xl bg-brass-400 px-3 py-2 text-sm text-ink-950 shadow-lg" role="status">
          <span className="flex-1">
            Previewing <strong>{shown.name}</strong>
          </span>
          <button type="button" className="rounded-full px-3 py-1 hover:bg-black/10" onClick={() => preview(null)}>
            Cancel
          </button>
          <button type="button" className="rounded-full bg-ink-950 px-3 py-1 text-parchment-50" onClick={() => commit(previewId, previewTime ?? undefined)} data-testid="environment-apply">
            Apply
          </button>
        </div>
      )}

      <section aria-label="Reading presets">
        <h3 className="mb-2 text-xs uppercase tracking-wider opacity-60">Moods</h3>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.description}
              className="min-h-9 rounded-full bg-black/15 px-3 text-xs hover:bg-white/15"
              onClick={() => {
                apply(p.env, p.time);
                set({ brightness: p.brightness, animations: p.animations, minimal: Boolean(p.minimal) });
                audio.setMix(p.mix); // presets define their own mix, even if the reader keeps theirs
                useReadingModeStore.getState().set({ mode: p.readingMode });
              }}
              data-testid={`preset-${p.id}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      {CATEGORIES.map((cat) => (
        <section key={cat} className="mt-4" aria-label={cat}>
          <h3 className="mb-2 text-xs uppercase tracking-wider opacity-60">{cat}</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ENVIRONMENTS.filter((e) => e.category === cat).map((e) => {
              const active = e.id === envId;
              const previewing = e.id === previewId;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => (active && !previewId ? undefined : previewing ? commit(e.id, previewTime ?? undefined) : preview(e.id))}
                    onDoubleClick={() => commit(e.id)}
                    aria-pressed={active}
                    aria-label={`${e.name}${active ? ' (current)' : ''}. ${e.blurb}`}
                    className={`group w-full overflow-hidden rounded-2xl text-left transition ${previewing ? 'ring-2 ring-brass-300' : active ? 'ring-2 ring-white/60' : 'hover:ring-1 hover:ring-white/30'}`}
                    data-testid={`env-${e.id}`}
                  >
                    <div className="relative aspect-[16/10] w-full" style={{ background: e.preview }}>
                      {active && <span className="absolute top-1.5 left-1.5 rounded-full bg-black/50 px-2 py-0.5 text-[0.6rem] text-white">Current</span>}
                      {previewing && <span className="absolute top-1.5 left-1.5 rounded-full bg-brass-400 px-2 py-0.5 text-[0.6rem] text-ink-950">Tap again to apply</span>}
                    </div>
                    <div className="bg-black/20 px-2 py-1.5">
                      <p className="truncate text-xs font-medium">{e.name}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="mt-5" aria-label="Look">
        <h3 className="mb-2 text-xs uppercase tracking-wider opacity-60">Look</h3>
        {shown.times.length > 1 && (
          <div role="radiogroup" aria-label="Time of day" className="mb-3 flex rounded-full bg-black/15 p-1 text-xs">
            <button
              type="button"
              role="radio"
              aria-checked={shownAuto}
              title="Follow your device's clock"
              onClick={pickAuto}
              className={`min-h-9 flex-1 rounded-full ${shownAuto ? 'bg-white/90 text-ink-900' : 'opacity-75'}`}
              data-testid="time-auto"
            >
              Auto
            </button>
            {shown.times.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={!shownAuto && shownTime === t}
                onClick={() => pickTime(t)}
                className={`min-h-9 flex-1 rounded-full ${!shownAuto && shownTime === t ? 'bg-white/90 text-ink-900' : 'opacity-75'}`}
                data-testid={`time-${t}`}
              >
                {TIME_LABEL[t]}
              </button>
            ))}
          </div>
        )}
        <Slider label="Environment brightness" value={brightness} min={0.4} max={1.4} onChange={(v) => set({ brightness: v })} />
        <label className="mt-2 flex min-h-10 cursor-pointer items-center justify-between text-sm">
          Animations (rain, flames, water…)
          <input type="checkbox" checked={animations} onChange={(e) => set({ animations: e.target.checked })} data-testid="env-animations" />
        </label>
        <label className="flex min-h-10 cursor-pointer items-center justify-between text-sm">
          Minimal environment (low-power devices)
          <input type="checkbox" checked={minimal} onChange={(e) => set({ minimal: e.target.checked })} />
        </label>
      </section>

      <SoundMixer />
    </Panel>
  );
}
