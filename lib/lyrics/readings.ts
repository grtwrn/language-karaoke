// Pronunciation guides shown under the lyrics: pinyin for Chinese,
// romanization for Korean, and romaji for Japanese kana.
//
// Japanese kanji get no guide: reading them needs a word dictionary that takes
// several hundred megabytes of memory, more than the server has.
import { pinyin } from "pinyin-pro";
import { romanize } from "es-hangul";
import { toRomaji } from "wanakana";
import { toSimplifiedChinese } from "./script";

/** A piece of a lyric line and how to say it. The reading is null where no guide is needed. */
export type Segment = [text: string, reading: string | null];

const HAN = /\p{Script=Han}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
// Stretches that get one reading each: a Korean word, or a run of Japanese kana.
const RUNS = /(\p{Script=Hangul}+)|([\p{Script=Hiragana}\p{Script=Katakana}ー]+)/gu;

function splitRuns(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(RUNS)) {
    if (match.index > last) segments.push([text.slice(last, match.index), null]);
    const reading = match[1] ? romanize(match[1]) : toRomaji(match[2]);
    segments.push([match[0], reading && reading !== match[0] ? reading : null]);
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push([text.slice(last), null]);
  return segments;
}

/** One segment per Chinese character, so each sits above its own pinyin. */
function chineseLine(line: string): Segment[] {
  const chars = [...line];
  // Many characters have several readings, and the surrounding word decides
  // which. The dictionary knows words in Simplified form, so look them up that
  // way and keep the original characters for display.
  const simplified = [...toSimplifiedChinese(line)];
  const entries = pinyin(simplified.length === chars.length ? simplified.join("") : line, { type: "all" });
  if (entries.length !== chars.length) return splitRuns(line);

  const segments: Segment[] = [];
  let plain = "";
  const flush = () => {
    if (plain) segments.push(...splitRuns(plain));
    plain = "";
  };
  entries.forEach((entry, i) => {
    if (entry.isZh && entry.pinyin) {
      flush();
      segments.push([chars[i], entry.pinyin]);
    } else {
      plain += chars[i];
    }
  });
  flush();
  return segments;
}

/**
 * Readings for each text (one per clip), line by line.
 * Null when nothing in the song needs a guide, as with lyrics in Latin letters.
 */
export function readingsFor(texts: string[]): Segment[][][] | null {
  const whole = texts.join("\n");
  // Japanese is decided for the song as a whole: a line of kanji alone looks
  // exactly like Chinese, and pinyin under it would be wrong.
  const chinese = HAN.test(whole) && !KANA.test(whole);
  let found = false;
  const result = texts.map((text) =>
    text.split("\n").map((line) => {
      const segments = chinese ? chineseLine(line) : splitRuns(line);
      if (segments.some(([, reading]) => reading)) found = true;
      return segments;
    }),
  );
  return found ? result : null;
}
