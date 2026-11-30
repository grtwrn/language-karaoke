// Shared shapes and the logic that turns timed lyric lines into practice clips.
import { normalize } from "./title";

/** One lyric line. An empty `text` marks a pause (instrumental break). */
export interface TimedLine {
  start: number; // seconds
  end?: number; // seconds; when missing, the next line's start is used
  text: string;
}

/** How a song is cut into clips: one per line, or stanzas of up to four lines. */
export type SplitBy = "line" | "stanza";

/** A line or stanza of the song with the stretch of video it is sung over. */
export interface Clip {
  title: string;
  text: string;
  start: number;
  end: number;
}

// "Lyrics by: ..." style credit lines that lyric files often carry at the top.
const CREDIT_LINE = /^\s*(作[词詞曲]|[编編]曲|[制製]作人?|[监監][制製]|[词詞曲]|演唱|原唱|和[声聲]|混音|吉他|出品|发行|發行|ＯＰ|OP|SP|lyrics?(\s+by)?|lyricist|written\s+by|composed\s+by|composer|music(\s+by)?|produced\s+by|producer|arranged\s+by|arranger|vocals?)\s*[:：]/i;

export function isCreditLine(text: string): boolean {
  return CREDIT_LINE.test(text);
}

/**
 * Gives untimed lyric lines evenly spaced times across the song, so each can
 * still get a rough clip. Empty strings become pause markers, which is where
 * stanzas break. The first 5% and last 3% are left for intro and outro.
 */
export function spreadLines(texts: string[], durationSeconds: number | null): TimedLine[] {
  const sungCount = texts.filter((t) => t.trim()).length;
  if (sungCount === 0) return [];
  const from = durationSeconds ? durationSeconds * 0.05 : 0;
  const slot = durationSeconds ? (durationSeconds * 0.92) / sungCount : 4;
  const lines: TimedLine[] = [];
  let sung = 0;
  for (const text of texts) {
    const start = from + sung * slot;
    if (text.trim()) {
      lines.push({ start, end: start + slot, text: text.trim() });
      sung += 1;
    } else if (sung > 0 && sung < sungCount) {
      lines.push({ start, text: "" });
    }
  }
  return lines;
}

/**
 * Parses LRC text ("[01:23.45] line") into timed lines, sorted by time.
 * Lines without a timestamp, metadata tags, and credit lines are dropped;
 * timestamped empty lines are kept as pause markers.
 */
export function parseLrc(lrc: string): TimedLine[] {
  const lines: TimedLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (stamps.length === 0) continue;
    const text = raw
      .replace(/\[[^\]]*\]/g, "") // line timestamps and tags
      .replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, "") // per-word timestamps
      .replace(/\s+/g, " ")
      .trim();
    if (isCreditLine(text)) continue;
    for (const stamp of stamps) {
      const start = Number(stamp[1]) * 60 + Number(stamp[2].replace(":", "."));
      if (Number.isFinite(start)) lines.push({ start, text });
    }
  }
  return lines.sort((a, b) => a.start - b.start);
}

const MAX_LINES_PER_STANZA = 4;
const MAX_LINE_SECONDS = 10; // a sung line rarely runs longer; anything more is an instrumental tail
const LAST_LINE_SECONDS = 8;
const LEAD_IN_SECONDS = 0.4;
const MIN_BREAK_SILENCE = 5; // seconds without singing before a gap counts as a stanza break

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Splits `count` items into the fewest groups of at most `max`, sized as evenly as possible. */
function evenGroupSizes(count: number, max: number): number[] {
  const groups = Math.ceil(count / max);
  const base = Math.floor(count / groups);
  const extra = count % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

const round = (seconds: number) => Math.round(seconds * 10) / 10;

/** A sung line with its end worked out. */
interface SungLine {
  start: number;
  end: number;
  text: string;
  breakBefore: boolean; // a pause marker came just before it
  knownEnd: boolean; // the source gave the end; otherwise it is the next line's start
}

/**
 * Groups lines into stanzas of up to four lines. A new section starts at a
 * pause marker or at a gap clearly longer than the song's usual line spacing;
 * long sections are then split evenly.
 */
function stanzaGroups(sung: SungLine[]): SungLine[][] {
  // A long gap is a break only if it is mostly silence: a long line simply
  // takes long to sing. Lyric files give no end times, so the singing time is
  // estimated from the line's length and the song's usual pace.
  const letters = (text: string) => Math.max(1, normalize(text).length);
  const gaps = sung.slice(1).map((line, i) => line.start - sung[i].start);
  const breakGap = Math.max(9, median(gaps) * 1.8);
  const secondsPerLetter = median(gaps.map((gap, i) => gap / letters(sung[i].text)));

  const sections: SungLine[][] = [];
  sung.forEach((line, i) => {
    let isBreak = i === 0 || line.breakBefore;
    if (!isBreak) {
      const previous = sung[i - 1];
      const gap = line.start - previous.start;
      const singing = previous.knownEnd ? previous.end - previous.start : letters(previous.text) * secondsPerLetter;
      isBreak = gap > breakGap && gap - singing > MIN_BREAK_SILENCE;
    }
    if (isBreak) sections.push([]);
    sections[sections.length - 1].push(line);
  });

  const groups: SungLine[][] = [];
  for (const section of sections) {
    let offset = 0;
    for (const size of evenGroupSizes(section.length, MAX_LINES_PER_STANZA)) {
      groups.push(section.slice(offset, offset + size));
      offset += size;
    }
  }
  return groups;
}

/**
 * Cuts the song into clips: one per sung line, or one per stanza.
 * A clip starts just before its first line and ends where the line after its
 * last one starts, but never runs on through an instrumental break or past
 * the end of the video.
 */
export function buildClips(input: TimedLine[], durationSeconds: number | null, splitBy: SplitBy = "line"): Clip[] {
  const all = [...input].sort((a, b) => a.start - b.start);
  const limit = durationSeconds && durationSeconds > 0 ? durationSeconds : Infinity;

  const sung: SungLine[] = [];
  let pendingBreak = false;
  all.forEach((line, i) => {
    const text = line.text.trim();
    if (!text) {
      pendingBreak = true; // a pause marker: it ends the line before it and starts a new stanza
      return;
    }
    const next = all[i + 1];
    let end = line.end ?? (next ? next.start : line.start + LAST_LINE_SECONDS);
    end = Math.min(end, line.start + MAX_LINE_SECONDS, limit);
    if (end <= line.start) end = Math.min(line.start + 1, limit);
    sung.push({ start: line.start, end, text, breakBefore: pendingBreak, knownEnd: line.end != null });
    pendingBreak = false;
  });
  if (sung.length === 0) return [];

  const groups = splitBy === "stanza" ? stanzaGroups(sung) : sung.map((line) => [line]);
  const label = splitBy === "stanza" ? "Stanza" : "Line";
  return groups.map((lines, i) => ({
    title: `${label} ${i + 1}`,
    text: lines.map((line) => line.text).join("\n"),
    start: round(Math.max(0, lines[0].start - LEAD_IN_SECONDS)),
    end: round(lines[lines.length - 1].end),
  }));
}
