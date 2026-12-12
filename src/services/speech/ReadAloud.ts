import type { PageText } from '../../readers/interfaces/BookReaderAdapter';
import { rectsForRange } from '../search/DocumentSearch';
import { splitSentences, type Sentence } from './sentences';
import { useSpeechStore } from '../../store/speechStore';
import { currentPageFor, spreadPages, useReaderStore } from '../../store/readerStore';
import { highlights } from '../../three/book/highlights';
import type { Highlight } from '../../three/materials/PaperMaterial';

const synth = () => window.speechSynthesis;

/** Best voice for a language: exact match, then same primary language, then the browser default. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string | undefined, preferred: string | null): SpeechSynthesisVoice | null {
  if (preferred) {
    const v = voices.find((x) => x.voiceURI === preferred);
    if (v) return v;
  }
  const want = (lang || navigator.language || 'en').toLowerCase();
  const primary = want.split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === want && v.localService) ??
    voices.find((v) => v.lang.toLowerCase() === want) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(primary) && v.default) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(primary)) ??
    voices.find((v) => v.default) ??
    voices[0] ??
    null
  );
}

/**
 * Read-aloud driver on top of the Web Speech API. Speaks one sentence per utterance
 * (robust across engines, and lets us highlight exactly what is being said), turns
 * pages when a page is finished, and restarts from wherever the reader navigates to.
 */
export class ReadAloud {
  private page = -1;
  private sentences: Sentence[] = [];
  private text: PageText | null = null;
  private index = 0;
  private token = 0; // invalidates callbacks from cancelled utterances
  private selfNavigating = false;
  private emptyRun = 0;
  private unsubscribe: (() => void) | null = null;

  constructor(private getPageText: (index: number) => Promise<PageText | null>) {}

  private get state() {
    return useSpeechStore.getState();
  }

  async start(fromPage?: number, fromChar = 0): Promise<void> {
    if (!this.state.supported) return;
    this.cancelSpeech();
    const r = useReaderStore.getState();
    if (!r.isOpen) r.nav?.open();
    const page = fromPage ?? currentPageFor(r.position, r.focus, r.layout, r.pageCount);
    this.state.set({ status: 'playing', message: null });
    this.watchNavigation();
    if (fromPage !== undefined && fromPage !== currentPageFor(r.position, r.focus, r.layout, r.pageCount)) {
      this.selfNavigating = true;
      r.nav?.goToPage(fromPage);
      await wait(r.layout === 'double' ? 900 : 700);
      this.selfNavigating = false;
    }
    await this.loadPage(page, fromChar);
  }

  pause(): void {
    if (this.state.status !== 'playing') return;
    this.cancelSpeech();
    this.state.set({ status: 'paused' });
  }

  resume(): void {
    if (this.state.status !== 'paused') return;
    this.state.set({ status: 'playing' });
    this.speak();
  }

  stop(): void {
    this.cancelSpeech();
    this.unsubscribe?.();
    this.unsubscribe = null;
    highlights.clear('speech');
    this.state.set({ status: 'idle', sentence: '', page: -1 });
  }

  /** Skip within the page (±1 sentence). */
  skip(delta: 1 | -1): void {
    if (this.state.status === 'idle') return;
    this.index = Math.max(0, Math.min(this.sentences.length - 1, this.index + delta));
    this.cancelSpeech();
    if (this.state.status === 'playing') this.speak();
    else this.highlight();
  }

  /** Apply a new rate or voice to the sentence being spoken. */
  refresh(): void {
    if (this.state.status !== 'playing') return;
    this.cancelSpeech();
    this.speak();
  }

  private watchNavigation() {
    if (this.unsubscribe) return;
    // If the reader turns pages themselves, continue reading from where they went.
    this.unsubscribe = useReaderStore.subscribe((s, prev) => {
      if (this.selfNavigating || this.state.status === 'idle') return;
      if (s.position === prev.position && s.focus === prev.focus) return;
      const visible = Object.values(spreadPages(s.position, s.pageCount));
      if (visible.includes(this.page) && s.layout === 'double') return;
      const page = currentPageFor(s.position, s.focus, s.layout, s.pageCount);
      if (page === this.page) return;
      this.cancelSpeech();
      void this.loadPage(page, 0, this.state.status === 'paused');
    });
  }

  private async loadPage(page: number, fromChar = 0, paused = false): Promise<void> {
    const token = ++this.token;
    this.page = page;
    this.text = await this.getPageText(page).catch(() => null);
    if (token !== this.token) return;
    const lang = useReaderStore.getState().language;
    this.sentences = this.text ? splitSentences(this.text.text, lang) : [];
    this.index = Math.max(0, this.sentences.findIndex((s) => s.end > fromChar));
    this.state.set({ page });
    if (!this.sentences.length) {
      // Blank or image-only page (illustration, scanned page): move on, but not forever.
      if (++this.emptyRun > 3) {
        this.stop();
        this.state.set({ message: 'No readable text found on these pages (they may be images or scans).' });
        return;
      }
      if (!paused) await this.advance();
      return;
    }
    this.emptyRun = 0;
    if (paused) this.highlight();
    else this.speak();
  }

  private highlight() {
    const s = this.sentences[this.index];
    if (!s || !this.text) {
      highlights.clear('speech');
      return;
    }
    const list: Highlight[] = rectsForRange(this.text, s.start, s.end).map((rect) => ({ rect, kind: 'speech' }));
    highlights.set('speech', new Map([[this.page, list]]));
    this.state.set({ sentence: s.text });
  }

  private speak() {
    const s = this.sentences[this.index];
    if (!s) {
      void this.advance();
      return;
    }
    const token = ++this.token;
    const u = new SpeechSynthesisUtterance(s.text);
    const lang = useReaderStore.getState().language;
    const voice = pickVoice(this.state.voices.length ? this.state.voices : synth().getVoices(), lang, this.state.voiceURI);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else if (lang) u.lang = lang;
    u.rate = this.state.rate;
    u.onstart = () => token === this.token && this.highlight();
    u.onend = () => {
      if (token !== this.token || this.state.status !== 'playing') return;
      this.index++;
      this.speak();
    };
    u.onerror = (e) => {
      if (token !== this.token || e.error === 'interrupted' || e.error === 'canceled') return;
      console.error('[Bookscape] Speech error', e.error);
      this.stop();
      this.state.set({ message: e.error === 'not-allowed' ? 'The browser blocked speech. Press play again.' : `Speech stopped (${e.error}).` });
    };
    this.highlight();
    synth().speak(u);
  }

  private async advance() {
    const r = useReaderStore.getState();
    const next = this.page + 1;
    if (next >= r.pageCount) {
      this.stop();
      this.state.set({ message: 'Reached the end of the book.' });
      return;
    }
    if (!this.state.autoTurn) {
      this.stop();
      return;
    }
    const visible = Object.values(spreadPages(r.position, r.pageCount));
    if (!(r.layout === 'double' && visible.includes(next))) {
      this.selfNavigating = true;
      r.nav?.next();
      await wait(r.layout === 'double' ? 1000 : 750);
      this.selfNavigating = false;
    }
    if (this.state.status === 'playing') await this.loadPage(next);
  }

  private cancelSpeech() {
    this.token++;
    if (this.state.supported) synth().cancel();
  }

  dispose(): void {
    this.stop();
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
