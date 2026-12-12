/// <reference lib="webworker" />
import { SOUNDS, type SoundId } from './sounds';

/** Builds sound buffers off the main thread so page turns never stutter. */
self.onmessage = (e: MessageEvent<{ id: SoundId; req: number }>) => {
  const { id, req } = e.data;
  try {
    const def = SOUNDS[id];
    const clips = def.kind === 'bed' ? [def.bed!()] : def.events!.make();
    const transfer = clips.flatMap(([l, r]) => [l.buffer, r.buffer]);
    (self as unknown as Worker).postMessage({ req, id, clips }, transfer as Transferable[]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ req, id, error: String(err) });
  }
};
