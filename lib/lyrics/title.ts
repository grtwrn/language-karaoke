// Turns a messy video title into the short phrases most likely to be the song
// name or the artist, in any language. Example:
//   "JJ Lin 林俊杰【 Little Dimples 小酒窝 】ft. Charlene Choi 蔡卓妍"
//   -> ["JJ Lin 林俊杰", "JJ Lin", "林俊杰", "Little Dimples 小酒窝", "Little Dimples", "小酒窝", ...]

// Words that describe the upload, not the song.
const NOISE = [
  /\bofficial\s+(music\s+|lyrics?\s+)?(video|audio|mv|m\/v|visuali[sz]er)\b/gi,
  /\b(music|lyrics?|lyric)\s+video\b/gi,
  /\b(with\s+)?lyrics?\b/gi,
  /\bm\/?v\b/gi,
  /\b(audio|visuali[sz]er|hd|hq|4k|1080p|720p)\b/gi,
  /\b(eng(lish)?|pinyin|romaji|romanized|han|rom)\s*(\/\s*(eng(lish)?|pinyin|rom|han)\s*)*(sub(title)?s?|lyrics?|translation)\b/gi,
  /\b(pinyin|romaji|romanized|translation|subtitles?|karaoke|color\s+coded)\b/gi,
  /\b(letra|paroles|testo|lyrics?)\b/gi,
  /(官方|完整版|高清|中字|字幕|動態歌詞|动态歌词|歌詞|歌词|拼音|가사|歌詞付き|公式)/g,
];

// Brackets, quotes, and separators that divide a title into parts.
const SPLIT = /[\[\](){}（）【】「」『』《》〈〉<>"“”‘’|｜/•·・~〜:：,，、]+|\s[-–—]\s|\bft\.?(?=\s)|\bfeat\.?(?=\s)|\bfeaturing\b|\s[x×&]\s/gi;

// Han, kana, and hangul: scripts written without spaces between words.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]/u;
const CJK_RUN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}ー]+/gu;

/** Lowercased letters and digits only, so titles compare regardless of spacing and punctuation. */
export function normalize(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function tidy(part: string): string {
  return part.replace(/^[\s\-–—.'’!?#*]+|[\s\-–—.'’#*]+$/g, "").replace(/\s+/g, " ");
}

function longEnough(part: string): boolean {
  const n = normalize(part);
  if (!n || /^\d+$/.test(n)) return false;
  return CJK.test(n) ? n.length >= 2 : n.length >= 3;
}

/** Candidate song-name / artist phrases from a video title, most specific first, at most `limit`. */
export function titleCandidates(title: string, limit = 8): string[] {
  let cleaned = title.normalize("NFKC");
  for (const pattern of NOISE) cleaned = cleaned.replace(pattern, " ");

  const candidates: string[] = [];
  for (const raw of cleaned.split(SPLIT)) {
    const part = tidy(raw ?? "");
    if (!part) continue;
    candidates.push(part);
    // "Little Dimples 小酒窝" is the same name twice, once per script.
    const cjkRuns = part.match(CJK_RUN) ?? [];
    const rest = tidy(part.replace(CJK_RUN, " "));
    if (cjkRuns.length && rest) {
      candidates.push(rest, ...cjkRuns);
    }
  }

  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    const key = normalize(c);
    if (!longEnough(c) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.slice(0, limit);
}
