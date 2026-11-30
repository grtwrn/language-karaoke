// Cleans raw speech-recognition segments from a song into lyric lines.
import type { TimedLine } from "./clips";

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

// Things recognizers print for music or invent during instrumental parts.
const ANNOTATION = /^[\s♪♫🎵🎶*]*[\[(（【*][^\])）】*]*[\])）】*][\s♪♫🎵🎶*]*$/u;
const INVENTED = /(thanks?\s+for\s+watching|subscribe|amara\.org|subtitles?\s+by|captions?\s+by|字幕|請不吝|点赞|點贊|订阅|訂閱|ご視聴ありがとう|チャンネル登録|시청해\s*주셔서|구독)/i;
const MAX_SEGMENT_SECONDS = 12;

/**
 * Drops noise, trims segments that swallowed an instrumental lead-in, and
 * collapses runaway repetition, returning lines ready for stanza building.
 */
export function cleanTranscript(segments: TranscriptSegment[]): TimedLine[] {
  const lines: TimedLine[] = [];
  let repeats = 0;
  for (const segment of [...segments].sort((a, b) => a.start - b.start)) {
    const text = segment.text.replace(/[♪♫🎵🎶]/gu, "").replace(/\s+/g, " ").trim();
    if (!text || !/[\p{L}\p{N}]/u.test(text)) continue;
    if (ANNOTATION.test(segment.text) || INVENTED.test(text)) continue;

    // A real chorus repeats a line twice; a stuck recognizer repeats it endlessly.
    const previous = lines[lines.length - 1];
    repeats = previous && previous.text === text ? repeats + 1 : 0;
    if (repeats >= 2) continue;

    // The first line after a break often starts at the beginning of the music.
    let start = segment.start;
    const end = Math.max(segment.end, segment.start + 0.5);
    if (end - start > MAX_SEGMENT_SECONDS) start = end - 8;

    lines.push({ start, end, text });
  }
  return lines;
}
