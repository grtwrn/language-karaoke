// Looks a song up in LRCLIB (https://lrclib.net), an open database of
// time-synced lyrics, using only the video's title and length.
import { normalize, titleCandidates } from "./title";
import { isCreditLine, parseLrc, type TimedLine } from "./clips";

const API = "https://lrclib.net/api";
// A studio track and its video almost always differ by under a few seconds.
// Beyond that the lyric timings would not line up with the video.
const MAX_DURATION_DIFF = 3;
const MIN_LINES = 4;

export interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  duration: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export type LyricsMatch = { trackName: string; artistName: string } & (
  | { timed: true; lines: TimedLine[] }
  // Right song, but no timings that fit this video: just the lines, "" marking stanza breaks.
  | { timed: false; texts: string[] }
);

interface MatchContext {
  title: string;
  candidate: string | null; // the title phrase whose name search returned the record, if any
  durationSeconds: number | null;
  // True when the title names several things (normally song and artist). Then the
  // record's artist must be one of them: otherwise a record merely *named* after
  // the artist, by someone else, passes as long as its length happens to fit.
  requireArtist: boolean;
}

async function search(params: Record<string, string>): Promise<LrclibRecord[]> {
  try {
    const res = await fetch(`${API}/search?${new URLSearchParams(params)}`, {
      headers: { "User-Agent": "lyrics-client/1.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as LrclibRecord[]) : [];
  } catch {
    return [];
  }
}

/** "Song (Live)" -> "Song": drop trailing version notes before comparing names. */
function baseName(name: string): string {
  return name.replace(/[\(（\[【].*$/, "").trim() || name;
}

/** How strongly the record's song name (0-3) and artist (0 or 2) appear in the video title. */
function evidence(record: LrclibRecord, ctx: MatchContext): { track: number; artist: number } {
  const title = normalize(ctx.title);
  const name = normalize(baseName(record.trackName));
  const candidate = ctx.candidate ? normalize(ctx.candidate) : null;

  let track = 0;
  if (!name) track = 0;
  else if (candidate && name === candidate) track = 3;
  else if (name.length >= 2 && title.includes(name)) track = 2;
  else if (candidate) track = 1; // only the database's own name search says so (e.g. another script variant)

  const artistParts = record.artistName
    .split(/[&,，、/·;＆()（）]|\bfeat\.?|\bft\.?/i)
    .flatMap((part) => [part, ...(part.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu) ?? [])])
    .map(normalize)
    .filter((part) => part.length >= 2);
  const artist = artistParts.some((part) => title.includes(part)) ? 2 : 0;

  return { track, artist };
}

/**
 * Score for using the record's synced lyrics as-is. Zero means "do not".
 * Exported for tests.
 */
export function scoreSynced(record: LrclibRecord, ctx: MatchContext): number {
  if (!record.syncedLyrics) return 0;
  const diff = ctx.durationSeconds == null ? null : Math.abs(record.duration - ctx.durationSeconds);
  if (diff != null && diff > MAX_DURATION_DIFF) return 0;

  const { track, artist } = evidence(record, ctx);
  if (track === 0) return 0;
  if (ctx.requireArtist && artist === 0) return 0;
  // A name-search hit alone is weak: it needs the artist and a close length to back it up.
  if (track === 1 && (artist === 0 || diff == null || diff > 2)) return 0;
  // Without the video's length, only accept a match on both name and artist.
  if (diff == null && (track < 2 || artist === 0)) return 0;

  return track * 2 + artist + (diff == null ? 0 : (MAX_DURATION_DIFF - diff) / MAX_DURATION_DIFF);
}

/**
 * Score for using only the record's text (timings will be estimated).
 * Stricter on identity, since the length can no longer confirm the match.
 * Exported for tests.
 */
export function scoreUntimed(record: LrclibRecord, ctx: MatchContext): number {
  if (!record.plainLyrics && !record.syncedLyrics) return 0;
  const { track, artist } = evidence(record, ctx);
  if (track < 2 || artist === 0) return 0;
  return track * 2 + artist;
}

function untimedTexts(record: LrclibRecord): string[] {
  if (record.plainLyrics) {
    return record.plainLyrics.split(/\r?\n/).map((line) => line.trim()).filter((line) => !isCreditLine(line));
  }
  return parseLrc(record.syncedLyrics ?? "").map((line) => line.text);
}

/**
 * Finds lyrics for a video, or null when nothing fits confidently.
 * Never throws: a lookup failure just means the caller tries something else.
 */
export async function findLyrics(title: string, durationSeconds: number | null): Promise<LyricsMatch | null> {
  const candidates = titleCandidates(title);
  let timed: { score: number; match: LyricsMatch } | null = null;
  let untimed: { score: number; match: LyricsMatch } | null = null;

  const consider = (records: LrclibRecord[], candidate: string | null): void => {
    const ctx = { title, candidate, durationSeconds, requireArtist: candidates.length >= 2 };
    for (const record of records) {
      const names = { trackName: record.trackName, artistName: record.artistName };

      const syncedScore = scoreSynced(record, ctx);
      if (syncedScore > (timed?.score ?? 0)) {
        const lines = parseLrc(record.syncedLyrics ?? "");
        if (lines.filter((l) => l.text).length >= MIN_LINES) timed = { score: syncedScore, match: { ...names, timed: true, lines } };
      }

      const untimedScore = scoreUntimed(record, ctx);
      if (untimedScore > (untimed?.score ?? 0)) {
        const texts = untimedTexts(record);
        if (texts.filter(Boolean).length >= MIN_LINES) untimed = { score: untimedScore, match: { ...names, timed: false, texts } };
      }
    }
  };

  // Each phrase from the title might be the song name; let the database say which.
  for (const candidate of candidates) {
    consider(await search({ track_name: candidate }), candidate);
  }
  // Titles with no separators ("Artist Song") only work as a free-text search.
  if (!timed) consider(await search({ q: candidates[0] ?? title }), null);

  const found = (timed ?? untimed) as { score: number; match: LyricsMatch } | null;
  return found ? found.match : null;
}
