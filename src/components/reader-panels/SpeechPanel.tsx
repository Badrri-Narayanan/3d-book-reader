import { useMemo } from 'react';
import { Panel } from '../common/Panel';
import { IconButton } from '../common/IconButton';
import { IconNext, IconPause, IconPlay, IconPrev, IconStop } from '../common/Icons';
import { useReaderStore } from '../../store/readerStore';
import { useSpeechStore } from '../../store/speechStore';
import type { ReadAloud } from '../../services/speech/ReadAloud';
import { pickVoice } from '../../services/speech/ReadAloud';

function Transport({ ctrl, compact = false }: { ctrl: ReadAloud; compact?: boolean }) {
  const status = useSpeechStore((s) => s.status);
  return (
    <div className="flex items-center gap-1">
      {!compact && (
        <IconButton label="Previous sentence" onClick={() => ctrl.skip(-1)} disabled={status === 'idle'}>
          <IconPrev />
        </IconButton>
      )}
      {status === 'playing' ? (
        <IconButton label="Pause reading" onClick={() => ctrl.pause()} data-testid="speech-pause">
          <IconPause />
        </IconButton>
      ) : (
        <IconButton label={status === 'paused' ? 'Resume reading' : 'Read aloud from this page'} onClick={() => (status === 'paused' ? ctrl.resume() : void ctrl.start())} data-testid="speech-play">
          <IconPlay />
        </IconButton>
      )}
      <IconButton label="Stop reading" onClick={() => ctrl.stop()} disabled={status === 'idle'} data-testid="speech-stop">
        <IconStop />
      </IconButton>
      {!compact && (
        <IconButton label="Next sentence" onClick={() => ctrl.skip(1)} disabled={status === 'idle'}>
          <IconNext />
        </IconButton>
      )}
    </div>
  );
}

export function SpeechPanel({ ctrl, available }: { ctrl: ReadAloud; available: boolean }) {
  const open = useReaderStore((s) => s.overlay === 'speech');
  const setOverlay = useReaderStore((s) => s.setOverlay);
  const language = useReaderStore((s) => s.language);
  const { supported, status, rate, voiceURI, voices, autoTurn, sentence, page, message, set } = useSpeechStore();
  const active = pickVoice(voices, language, voiceURI);
  const sorted = useMemo(() => {
    const primary = (language || navigator.language || 'en').split('-')[0].toLowerCase();
    return [...voices].sort((a, b) => Number(b.lang.toLowerCase().startsWith(primary)) - Number(a.lang.toLowerCase().startsWith(primary)) || a.name.localeCompare(b.name));
  }, [voices, language]);

  return (
    <Panel open={open} title="Read aloud" onClose={() => setOverlay(null)} testId="speech-panel" modeless>
      {!supported ? (
        <p className="text-sm opacity-80">This browser doesn't provide speech synthesis. Try a recent Chrome, Edge, Safari or Firefox.</p>
      ) : !available ? (
        <p className="text-sm opacity-80">This book is made of images (a comic or a scan), so there is no text to read aloud. Optical character recognition is not built in.</p>
      ) : (
        <>
          <div className="flex items-center justify-center">
            <Transport ctrl={ctrl} />
          </div>
          <p className="mt-2 min-h-10 rounded-2xl bg-black/10 px-3 py-2 text-sm italic opacity-90" aria-live="polite" data-testid="speech-sentence">
            {status === 'idle' ? message ?? 'Starts from the page you are on. Pages turn by themselves; turn a page yourself and reading follows.' : `p. ${page + 1} · ${sentence}`}
          </p>
          <label className="mt-4 block text-xs">
            Speed · {rate.toFixed(2)}×
            <input
              type="range"
              className="page-slider"
              min={50}
              max={200}
              step={5}
              value={Math.round(rate * 100)}
              style={{ ['--fill' as string]: `${((rate - 0.5) / 1.5) * 100}%` }}
              onChange={(e) => set({ rate: Number(e.target.value) / 100 })}
              onPointerUp={() => ctrl.refresh()}
              onKeyUp={() => ctrl.refresh()}
            />
          </label>
          <label className="mt-3 block text-xs">
            Voice {language ? `· book language: ${language}` : ''}
            <select
              className="mt-1 min-h-11 w-full rounded-2xl bg-black/15 px-3 text-sm outline-none [&>option]:bg-ink-900"
              value={active?.voiceURI ?? ''}
              onChange={(e) => {
                set({ voiceURI: e.target.value || null });
                ctrl.refresh();
              }}
            >
              {!sorted.length && <option value="">System default</option>}
              {sorted.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang}){v.localService ? '' : ' · online'}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-between text-sm">
            Turn pages automatically
            <input type="checkbox" className="h-5 w-5" checked={autoTurn} onChange={(e) => set({ autoTurn: e.target.checked })} />
          </label>
          <p className="mt-2 text-xs opacity-60">Tip: start reading from any search result with its speaker button. Shortcut: L to play or pause.</p>
        </>
      )}
    </Panel>
  );
}

/** Floating mini player while reading aloud with the panel closed. */
export function SpeechMiniPlayer({ ctrl }: { ctrl: ReadAloud; hidden?: boolean }) {
  const status = useSpeechStore((s) => s.status);
  const sentence = useSpeechStore((s) => s.sentence);
  const overlay = useReaderStore((s) => s.overlay);
  if (status === 'idle' || overlay === 'speech') return null;
  return (
    <div className="glass absolute bottom-[calc(4.75rem+var(--safe-bottom))] left-1/2 z-20 flex max-w-[min(560px,calc(100vw-1.5rem))] -translate-x-1/2 items-center gap-2 rounded-full py-1 pr-1 pl-4" data-testid="speech-mini">
      <p className="min-w-0 flex-1 truncate text-xs italic opacity-85">{sentence || 'Reading…'}</p>
      <Transport ctrl={ctrl} compact />
    </div>
  );
}
