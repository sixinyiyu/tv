// Parsing LRC / enhanced word-sync lyrics for the music player. Pure and synchronous so it can be
// unit-tested and shared without touching native playback.
export interface LyricWord {
  /** Seconds from the start of the track. */
  time: number;
  text: string;
}

export interface LyricLine {
  /** Seconds from the start of the track; 0 for unsynced plain lyrics. */
  time: number;
  text: string;
  translation?: string;
  /** Word-level timestamps (LRC `<mm:ss.xx>` tags or LRCLIB `lyricsfile`). */
  words?: LyricWord[];
}

export interface ParsedLyrics {
  lines: LyricLine[];
  /** Whether `lines` carry timestamps. Plain lyrics are still returned with `synced: false`. */
  synced: boolean;
}

const METADATA_TAG = /^\[(ti|ar|al|au|by|re|ve|length|offset):/i;
const OFFSET_TAG = /\[offset:\s*([+-]?\d+)\s*\]/gi;
const LEADING_TIME_TAG = /^\s*\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;

function timeSeconds(minutes: string, seconds: string, fraction?: string): number {
  const mins = Number(minutes);
  const secs = Number(seconds);
  if (!Number.isFinite(mins) || !Number.isFinite(secs)) return 0;
  let frac = 0;
  if (fraction) {
    // Two digits are hundredths (`[00:01.23]`), three are milliseconds (`[00:01.234]`).
    frac = Number(fraction.padEnd(3, "0").slice(0, 3)) / 1000;
    if (!Number.isFinite(frac)) frac = 0;
  }
  return mins * 60 + secs + frac;
}

function unquoteYaml(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

/** Parses LRCLIB's simple YAML-like `lyricsfile`, which adds word-level timestamps. */
export function parseWordSync(text: string): ParsedLyrics {
  const lines: LyricLine[] = [];
  let currentLine: LyricLine | null = null;
  let currentWord: LyricWord | null = null;
  let inWords = false;

  const flushWord = () => {
    if (currentLine && currentWord && currentWord.text.length > 0) {
      (currentLine.words ??= []).push({ time: currentWord.time, text: currentWord.text });
    }
    currentWord = null;
  };
  const flushLine = () => {
    flushWord();
    if (currentLine && currentLine.text.trim().length > 0) lines.push(currentLine);
    currentLine = null;
    inWords = false;
  };

  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim() === "lines:") continue;
    const lineItem = /^-\s+text:\s*(.*)$/.exec(raw);
    if (lineItem) {
      flushLine();
      currentLine = { time: 0, text: unquoteYaml(lineItem[1]) };
      continue;
    }
    if (!currentLine) continue;
    if (/^\s+words:\s*$/.test(raw)) {
      flushWord();
      inWords = true;
      continue;
    }
    const wordItem = /^\s+-\s+text:\s*(.*)$/.exec(raw);
    if (wordItem) {
      flushWord();
      inWords = true;
      currentWord = { time: 0, text: unquoteYaml(wordItem[1]) };
      continue;
    }
    const start = /^\s+start_ms:\s*(\d+(?:\.\d+)?)/.exec(raw);
    if (start) {
      const seconds = Number(start[1]) / 1000;
      if (inWords && currentWord) currentWord.time = seconds;
      else currentLine.time = seconds;
      continue;
    }
    // Other metadata such as end_ms, language and per-word end times do not affect rendering.
  }
  flushLine();
  lines.sort((a, b) => a.time - b.time);
  return { lines, synced: lines.length > 0 };
}

/** Extracts LRC word tags from a timed line's text while returning the display text without tags. */
function extractWords(content: string, offsetSeconds: number): { text: string; words?: LyricWord[] } {
  WORD_TAG.lastIndex = 0;
  const matches: { time: number; index: number; end: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = WORD_TAG.exec(content)) !== null) {
    matches.push({
      time: Math.max(0, timeSeconds(match[1], match[2], match[3]) - offsetSeconds),
      index: match.index,
      end: WORD_TAG.lastIndex,
    });
  }
  if (matches.length === 0) return { text: content.trim() };
  const words: LyricWord[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const nextStart = i + 1 < matches.length ? matches[i + 1].index : content.length;
    const chunk = content.slice(matches[i].end, nextStart);
    if (chunk.length > 0) words.push({ time: matches[i].time, text: chunk });
  }
  const text = content.replace(WORD_TAG, "").trim();
  return { text, words: words.length > 1 ? words : undefined };
}

function parseTimedLines(raw: string): ParsedLyrics {
  let offsetSeconds = 0;
  for (const match of raw.matchAll(OFFSET_TAG)) {
    const value = Number(match[1]);
    if (Number.isFinite(value)) offsetSeconds = value / 1000;
  }

  const timed = new Map<string, LyricLine>();
  const plain: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (METADATA_TAG.test(line)) continue;

    let rest = line;
    const times: number[] = [];
    while (true) {
      const tag = LEADING_TIME_TAG.exec(rest);
      if (!tag) break;
      times.push(Math.max(0, timeSeconds(tag[1], tag[2], tag[3]) - offsetSeconds));
      rest = rest.slice(tag[0].length);
    }
    if (times.length === 0) {
      plain.push(line);
      continue;
    }
    const content = rest.trim();
    if (!content) continue;
    const extracted = extractWords(content, offsetSeconds);
    for (const time of times) {
      const key = `${time.toFixed(3)}:${extracted.text}`;
      if (!timed.has(key)) {
        timed.set(key, { time, text: extracted.text, words: extracted.words });
      }
    }
  }

  if (timed.size > 0) {
    const lines = [...timed.values()].sort((a, b) => a.time - b.time);
    return { lines, synced: true };
  }
  return {
    lines: plain.map((text) => ({ time: 0, text })),
    synced: false,
  };
}

function nearestTranslation(time: number, translationTimes: { time: number; text: string }[]): string | undefined {
  let best: { delta: number; text: string } | null = null;
  for (const item of translationTimes) {
    const delta = Math.abs(item.time - time);
    if (!best || delta < best.delta) best = { delta, text: item.text };
  }
  // Translation LRCs are usually aligned exactly; allow a small drift for hand-edited files.
  return best && best.delta <= 0.35 ? best.text : undefined;
}

function attachTranslation(lines: LyricLine[], translation?: string | null): LyricLine[] {
  const value = translation?.trim();
  if (!value) return lines;
  const parsed = parseTimedLines(value);
  if (parsed.synced) {
    const timed = parsed.lines.map((line) => ({ time: line.time, text: line.text }));
    for (const line of lines) {
      const text = nearestTranslation(line.time, timed);
      if (text) line.translation = text;
    }
  } else if (parsed.lines.length > 0) {
    for (let i = 0; i < lines.length && i < parsed.lines.length; i += 1) {
      lines[i].translation = parsed.lines[i].text;
    }
  }
  return lines;
}

/**
 * Parses a track's lyrics. Prefers `wordSync` (LRCLIB `lyricsfile`) when available, then LRC;
 * plain text becomes unsynced lines. `translation` may itself be an LRC file or one line per lyric.
 */
export function parseLyrics(
  rawLrc: string | null | undefined,
  translation?: string | null,
  wordSync?: string | null,
): ParsedLyrics {
  if (wordSync?.trim()) {
    const wordParsed = parseWordSync(wordSync);
    if (wordParsed.lines.length > 0) {
      return { lines: attachTranslation(wordParsed.lines, translation), synced: true };
    }
  }
  const parsed = parseTimedLines(rawLrc ?? "");
  return { lines: attachTranslation(parsed.lines, translation), synced: parsed.synced };
}

/** Index of the last lyric line whose timestamp is at or before `seconds`, or -1 before the first line. */
export function findActiveLyricLine(lines: readonly LyricLine[], seconds: number): number {
  if (lines.length === 0) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= seconds) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** Index of the last word whose timestamp is at or before `seconds`, or -1 before the first word. */
export function findActiveLyricWord(line: LyricLine | null | undefined, seconds: number): number {
  const words = line?.words;
  if (!words || words.length === 0) return -1;
  let found = -1;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i].time <= seconds) found = i;
    else break;
  }
  return found;
}
