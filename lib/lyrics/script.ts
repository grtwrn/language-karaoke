// Chinese is written in two character sets. A lyrics entry or a transcript may
// come back in the other one from the video, which is confusing to learn from.
import * as OpenCC from "opencc-js";

type Convert = (text: string) => string;
let toSimplified: Convert | null = null;
let toTraditional: Convert | null = null;

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;

/** The text with Traditional Chinese characters replaced by their Simplified forms. */
export function toSimplifiedChinese(text: string): string {
  toSimplified ??= OpenCC.Converter({ from: "tw", to: "cn" });
  return toSimplified(text);
}

/** Which character set a piece of Chinese text is clearly written in, or null if it does not say. */
export function chineseScript(text: string): "simplified" | "traditional" | null {
  // Japanese shares many characters with both sets; never treat it as Chinese.
  if (!HAN.test(text) || KANA.test(text)) return null;
  toSimplified ??= OpenCC.Converter({ from: "tw", to: "cn" });
  toTraditional ??= OpenCC.Converter({ from: "cn", to: "tw" });
  const hasTraditionalOnly = toSimplified(text) !== text;
  const hasSimplifiedOnly = toTraditional(text) !== text;
  if (hasSimplifiedOnly && !hasTraditionalOnly) return "simplified";
  if (hasTraditionalOnly && !hasSimplifiedOnly) return "traditional";
  return null;
}

/**
 * Returns the lyric texts in the character set of the video title when the
 * title is Simplified Chinese and the lyrics are Traditional. That direction
 * is a safe character-for-character mapping; the reverse is ambiguous, so
 * Simplified lyrics are left alone.
 */
export function matchTitleScript(texts: string[], title: string): string[] {
  if (chineseScript(title) !== "simplified") return texts;
  if (texts.some((t) => KANA.test(t))) return texts;
  toSimplified ??= OpenCC.Converter({ from: "tw", to: "cn" });
  const convert = toSimplified;
  return texts.map((t) => convert(t));
}
