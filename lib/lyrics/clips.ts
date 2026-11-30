// Shared shapes and the logic that turns timed lyric lines into practice clips.

/** One lyric line. An empty `text` marks a pause (instrumental break). */
export interface TimedLine {
  start: number; // seconds
  end?: number; // seconds; when missing, the next line's start is used
  text: string;
}

/** One line of the song with the stretch of video it is sung over. */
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
 * still get a rough clip. Empty lines are skipped. The first 5% and last 3%
 * are left for intro and outro.
 */
export function spreadLines(texts: string[], durationSeconds: number | null): TimedLine[] {
  const sungCount = texts.filter((t) => t.trim()).length;
  if (sungCount === 0) return [];
  const from = durationSeconds ? durationSeconds * 0.05 : 0;
  const slot = durationSeconds ? (durationSeconds * 0.92) / sungCount : 4;
  return texts
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, i) => ({ start: from + i * slot, end: from + (i + 1) * slot, text }));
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

const MAX_LINE_SECONDS = 10; // a sung line rarely runs longer; anything more is an instrumental tail
const LAST_LINE_SECONDS = 8;
const LEAD_IN_SECONDS = 0.4;

const round = (seconds: number) => Math.round(seconds * 10) / 10;

/**
 * Gives every sung line its own clip. A clip starts just before its line and
 * ends where the next line starts, but never runs on through an instrumental
 * break or past the end of the video.
 */
export function buildClips(input: TimedLine[], durationSeconds: number | null): Clip[] {
  const all = [...input].sort((a, b) => a.start - b.start);
  const limit = durationSeconds && durationSeconds > 0 ? durationSeconds : Infinity;

  const clips: Clip[] = [];
  all.forEach((line, i) => {
    const text = line.text.trim();
    if (!text) return; // a pause marker: it only ends the line before it
    const next = all[i + 1];
    let end = line.end ?? (next ? next.start : line.start + LAST_LINE_SECONDS);
    end = Math.min(end, line.start + MAX_LINE_SECONDS, limit);
    if (end <= line.start) end = Math.min(line.start + 1, limit);
    clips.push({
      title: `Line ${clips.length + 1}`,
      text,
      start: round(Math.max(0, line.start - LEAD_IN_SECONDS)),
      end: round(end),
    });
  });
  return clips;
}
