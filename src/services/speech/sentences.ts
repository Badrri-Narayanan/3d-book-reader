export interface Sentence {
  start: number;
  end: number;
  text: string;
}

const MAX_CHUNK = 220;

/**
 * Split page text into speakable sentences with character offsets. Uses Intl.Segmenter
 * (locale-aware) when available. Very long sentences are cut at commas/spaces, because
 * some engines silently stop speaking long utterances.
 */
export function splitSentences(text: string, locale?: string): Sentence[] {
  const raw: Sentence[] = [];
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(t: string): Iterable<{ segment: string; index: number }> } }).Segmenter;
  if (Seg) {
    for (const s of new Seg(locale, { granularity: 'sentence' }).segment(text)) raw.push({ start: s.index, end: s.index + s.segment.length, text: s.segment });
  } else {
    const re = /[^.!?。！？]+[.!?。！？]+["'”’)\]]*\s*|[^.!?。！？]+$/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) raw.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  const out: Sentence[] = [];
  for (const s of raw) {
    if (!s.text.trim()) continue;
    if (s.text.length <= MAX_CHUNK) {
      out.push(trim(s));
      continue;
    }
    let from = s.start;
    while (from < s.end) {
      let to = Math.min(s.end, from + MAX_CHUNK);
      if (to < s.end) {
        const slice = text.slice(from, to);
        const cut = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '), slice.lastIndexOf(' '));
        if (cut > MAX_CHUNK * 0.4) to = from + cut + 1;
      }
      out.push(trim({ start: from, end: to, text: text.slice(from, to) }));
      from = to;
    }
  }
  return out.filter((s) => s.text.length > 0);
}

function trim(s: Sentence): Sentence {
  const lead = s.text.length - s.text.trimStart().length;
  const t = s.text.trim();
  return { start: s.start + lead, end: s.start + lead + t.length, text: t };
}
