// Run with: pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { titleCandidates, normalize } from "./title";
import { parseLrc, buildClips, spreadLines } from "./clips";
import { scoreSynced, scoreUntimed, type LrclibRecord } from "./lrclib";
import { cleanTranscript } from "./transcript";
import { chineseScript, matchTitleScript } from "./script";
import { readingsFor } from "./readings";
import { extractVideoId, videoIdFromDescription } from "../youtube";

const MV_TITLE = "JJ Lin 林俊杰【 Little Dimples 小酒窝 】ft. Charlene Choi 蔡卓妍";

test("extractVideoId reads every common link shape and ignores playlists", () => {
  const id = "xvp1Msnm7ek";
  for (const link of [
    `https://www.youtube.com/watch?v=${id}&list=RD${id}&start_radio=1`,
    `https://youtu.be/${id}?t=10`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://m.youtube.com/watch?v=${id}`,
    `youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    id,
  ]) {
    assert.equal(extractVideoId(link), id, link);
  }
  assert.equal(extractVideoId("https://example.com/watch?v=xvp1Msnm7ek"), null);
  assert.equal(extractVideoId("not a link"), null);
  assert.equal(videoIdFromDescription(`YouTube: https://www.youtube.com/watch?v=${id}\nnotes`), id);
});

test("titleCandidates splits a mixed-language title into names", () => {
  const candidates = titleCandidates(MV_TITLE);
  for (const expected of ["小酒窝", "Little Dimples", "林俊杰", "JJ Lin"]) {
    assert.ok(candidates.includes(expected), `${expected} missing from ${JSON.stringify(candidates)}`);
  }
});

test("titleCandidates drops upload noise in several languages", () => {
  assert.deepEqual(titleCandidates("Stromae - Papaoutai (Official Video)"), ["Stromae", "Papaoutai"]);
  assert.deepEqual(titleCandidates("BTS (방탄소년단) 'Dynamite' Official MV"), ["BTS", "방탄소년단", "Dynamite"]);
  assert.deepEqual(titleCandidates("YOASOBI「アイドル」 Official Music Video"), ["YOASOBI", "アイドル"]);
  assert.deepEqual(titleCandidates("Édith Piaf - La Vie En Rose (Lyrics / Paroles)"), ["Édith Piaf", "La Vie En Rose"]);
});

test("parseLrc handles repeats, word timestamps, tags, credits and pauses", () => {
  const lines = parseLrc(
    [
      "[ar:Somebody]",
      "[00:01.00] 作词：某人",
      "[00:10.50] first line",
      "[00:15.00][01:15.00] chorus line",
      "[00:20.00] <00:20.00> word <00:21.00> timed",
      "[00:30.00]",
      "no timestamp here",
    ].join("\n"),
  );
  assert.deepEqual(
    lines.map((l) => [l.start, l.text]),
    [
      [10.5, "first line"],
      [15, "chorus line"],
      [20, "word timed"],
      [30, ""],
      [75, "chorus line"],
    ],
  );
});

/** A lyrics database entry that matches the example video, with any fields overridden. */
function record(overrides: Partial<LrclibRecord>): LrclibRecord {
  return {
    id: 1,
    trackName: "小酒窝",
    artistName: "林俊杰",
    duration: 217.3,
    syncedLyrics: "[00:10.00] placeholder line",
    plainLyrics: "placeholder line",
    ...overrides,
  };
}

test("scoreSynced accepts the right song and prefers the closest length", () => {
  const ctx = { title: MV_TITLE, candidate: "小酒窝", durationSeconds: 217, requireArtist: true };
  const exact = scoreSynced(record({}), ctx);
  assert.ok(exact > 0);
  assert.ok(exact > scoreSynced(record({ duration: 219.5 }), ctx));
  assert.equal(scoreSynced(record({ artistName: "Someone Else" }), ctx), 0);
});

test("scoreSynced rejects wrong lengths, missing timings and artist-only hits", () => {
  const ctx = { title: MV_TITLE, candidate: "小酒窝", durationSeconds: 217, requireArtist: true };
  assert.equal(scoreSynced(record({ duration: 300 }), ctx), 0); // live version
  assert.equal(scoreSynced(record({ syncedLyrics: null }), ctx), 0);
  // A different song by the same artist that happens to be the same length.
  assert.equal(scoreSynced(record({ trackName: "江南" }), { ...ctx, candidate: null }), 0);
  // Returned by a name search for the artist phrase, with nothing in the title naming the track.
  assert.equal(scoreSynced(record({ trackName: "江南", artistName: "Unknown" }), { ...ctx, candidate: "林俊杰" }), 0);
});

test("scoreSynced rejects a record that is only named after the artist", () => {
  // Real case: the "Dynamite" video is longer than the album track, and an unrelated
  // upload titled after the band happened to have the video's exact length.
  const ctx = { title: "BTS (방탄소년단) 'Dynamite' Official MV", candidate: "BTS", durationSeconds: 223, requireArtist: true };
  const impostor = record({ trackName: "BTS (방탄소년단) - TRIVIA 起: JUST DANCE | MV", artistName: "MZ", duration: 223 });
  assert.equal(scoreSynced(impostor, ctx), 0);
  // The real song with the album length is not usable as synced lyrics either, only as text.
  const album = record({ trackName: "Dynamite", artistName: "BTS", duration: 199 });
  assert.equal(scoreSynced(album, { ...ctx, candidate: "Dynamite" }), 0);
  assert.ok(scoreUntimed(album, { ...ctx, candidate: "Dynamite" }) > 0);
  // A title that names only the song has no artist to check against.
  assert.ok(scoreSynced(record({ artistName: "Anyone" }), { title: "小酒窝", candidate: "小酒窝", durationSeconds: 218, requireArtist: false }) > 0);
});

test("scoreUntimed needs both the song and the artist named in the title", () => {
  const ctx = { title: MV_TITLE, candidate: "小酒窝", durationSeconds: 217, requireArtist: true };
  assert.ok(scoreUntimed(record({ duration: 300, syncedLyrics: null }), ctx) > 0);
  assert.equal(scoreUntimed(record({ artistName: "Someone Else" }), ctx), 0);
  assert.equal(scoreUntimed(record({ syncedLyrics: null, plainLyrics: null }), ctx), 0);
});

test("cleanTranscript removes recognizer noise and trims long lead-ins", () => {
  const lines = cleanTranscript([
    { start: 0, end: 20, text: " first line after the intro " },
    { start: 20, end: 24, text: "[Music]" },
    { start: 24, end: 28, text: "♪ second line ♪" },
    { start: 28, end: 30, text: "la" },
    { start: 30, end: 32, text: "la" },
    { start: 32, end: 34, text: "la" },
    { start: 34, end: 36, text: "la" },
    { start: 36, end: 40, text: "Thanks for watching!" },
    { start: 40, end: 41, text: "..." },
  ]);
  assert.deepEqual(
    lines.map((l) => [l.start, l.end, l.text]),
    [
      [12, 20, "first line after the intro"],
      [24, 28, "second line"],
      [28, 30, "la"],
      [30, 32, "la"],
    ],
  );
});

test("normalize ignores case, spacing and punctuation", () => {
  assert.equal(normalize(" Little-Dimples! "), "littledimples");
  assert.equal(normalize("小酒窝 (Live)"), "小酒窝live");
});

test("matchTitleScript converts Traditional lyrics for a Simplified title, and nothing else", () => {
  assert.equal(chineseScript(MV_TITLE), "simplified");
  assert.equal(chineseScript("周杰倫【晴天】"), "traditional");
  assert.equal(chineseScript("Despacito"), null);
  assert.equal(chineseScript("YOASOBI「夜に駆ける」"), null); // Japanese is not Chinese

  assert.deepEqual(matchTitleScript(["我還在學習中文", "hello"], MV_TITLE), ["我还在学习中文", "hello"]);
  // Traditional or undecided titles leave the text alone.
  assert.deepEqual(matchTitleScript(["我還在學習中文"], "周杰倫【晴天】"), ["我還在學習中文"]);
  assert.deepEqual(matchTitleScript(["我還在學習中文"], "Some Song"), ["我還在學習中文"]);
  // Japanese lyrics must never be run through a Chinese conversion.
  assert.deepEqual(matchTitleScript(["愛を見つける"], MV_TITLE), ["愛を見つける"]);
});

test("readingsFor gives pinyin per character, in either character set", () => {
  const [[line]] = readingsFor(["我在学习中文，OK?"])!;
  assert.deepEqual(line, [
    ["我", "wǒ"], ["在", "zài"], ["学", "xué"], ["习", "xí"], ["中", "zhōng"], ["文", "wén"], ["，OK?", null],
  ]);
  // The word decides the reading: 乐 is "yuè" in 音乐, 还 is "hái" in 还没. Traditional text reads the same.
  const read = (text: string) => readingsFor([text])![0][0].map(([, reading]) => reading).join(" ");
  assert.equal(read("音乐还没结束"), "yīn yuè hái méi jié shù");
  assert.equal(read("音樂還沒結束"), "yīn yuè hái méi jié shù");
  assert.deepEqual(readingsFor(["音樂"])![0][0].map(([text]) => text), ["音", "樂"]); // shown as written
});

test("readingsFor romanizes Korean words and Japanese kana, and skips Latin lyrics", () => {
  assert.deepEqual(readingsFor(["국물 좋아해 yeah"])![0][0], [["국물", "gungmul"], [" ", null], ["좋아해", "joahae"], [" yeah", null]]);
  // Kana is read; kanji is left alone rather than given Chinese pinyin.
  assert.deepEqual(readingsFor(["今日はラーメン"])![0][0], [["今日", null], ["はラーメン", "haraamen"]]);
  assert.equal(readingsFor(["Despacito", "quiero respirar"]), null);
  // One entry per text, one per line, so the page can match them up.
  const two = readingsFor(["你好\n再见", "hello"])!;
  assert.deepEqual([two.length, two[0].length, two[1].length], [2, 2, 1]);
  assert.deepEqual(two[1][0], [["hello", null]]);
});

test("buildClips gives every line its own clip", () => {
  const clips = buildClips(
    [
      { start: 10, text: "one" },
      { start: 15, text: "two" },
      { start: 20, text: "" }, // pause marker
      { start: 40, text: "three" },
      { start: 44, text: "four" },
    ],
    50,
  );
  assert.deepEqual(clips.map((c) => [c.title, c.text, c.start, c.end]), [
    ["Line 1", "one", 9.6, 15], // starts slightly early, ends where the next line begins
    ["Line 2", "two", 14.6, 20], // the pause marker ends it
    ["Line 3", "three", 39.6, 44],
    ["Line 4", "four", 43.6, 50], // never past the end of the video
  ]);
});

test("buildClips does not run a line on through an instrumental break", () => {
  const [first, second] = buildClips([{ start: 5, text: "before the solo" }, { start: 60, text: "after it" }], null);
  assert.equal(first.end, 15); // capped at 10 seconds
  assert.equal(second.end, 68); // the last line gets 8 seconds
});

test("spreadLines spaces untimed lines evenly and skips blank ones", () => {
  const clips = buildClips(spreadLines(["one", "two", "", "three", "four"], 100), 100);
  assert.deepEqual(clips.map((c) => c.text), ["one", "two", "three", "four"]);
  assert.deepEqual(clips.map((c) => c.start), [4.6, 27.6, 50.6, 73.6]);
  assert.ok(clips.every((c) => c.end > c.start && c.end <= 100));
});

test("buildClips groups lines into stanzas on request, breaking at long gaps and pause markers", () => {
  // Seven lines 5s apart, a 14s instrumental gap, then two more, a marker, and a last line.
  const lines = [
    ...Array.from({ length: 7 }, (_, i) => ({ start: 10 + i * 5, text: `a${i + 1}` })),
    { start: 54, text: "b1" },
    { start: 59, text: "b2" },
    { start: 64, text: "" },
    { start: 70, text: "c1" },
  ];
  const stanzas = buildClips(lines, 80, "stanza");
  assert.deepEqual(
    stanzas.map((s) => s.text.split("\n")),
    [["a1", "a2", "a3", "a4"], ["a5", "a6", "a7"], ["b1", "b2"], ["c1"]],
  );
  assert.deepEqual(stanzas.map((s) => s.title), ["Stanza 1", "Stanza 2", "Stanza 3", "Stanza 4"]);
  assert.equal(stanzas[0].start, 9.6);
  assert.equal(stanzas[0].end, 30);
  assert.equal(stanzas[1].end, 50); // capped at 10s after the last line, not the 14s gap
  assert.equal(stanzas[2].end, 64); // the pause marker ends the line
  assert.equal(stanzas[3].end, 78);
  // Lines are the default.
  assert.equal(buildClips(lines, 80).length, 10);
});

test("stanzas: a slow song stays together, and a long line is not mistaken for a break", () => {
  const slow = Array.from({ length: 8 }, (_, i) => ({ start: i * 10, text: `line ${i}` }));
  assert.equal(buildClips(slow, 90, "stanza").length, 2);

  // The first line starts 12s before the second in both cases; only its length differs.
  const rest = Array.from({ length: 7 }, (_, i) => ({ start: 20 + i * 5, text: "eight ch" }));
  const sizes = (first: string) => buildClips([{ start: 8, text: first }, ...rest], 80, "stanza").map((s) => s.text.split("\n").length);
  assert.deepEqual(sizes("a line of twice the usual length"), [4, 4]);
  assert.deepEqual(sizes("eight ch"), [1, 4, 3]);
});

test("stanzas: untimed lyrics break where the lyrics have a blank line", () => {
  const stanzas = buildClips(spreadLines(["one", "two", "", "three", "four", "five"], 100), 100, "stanza");
  assert.deepEqual(stanzas.map((s) => s.text.split("\n")), [["one", "two"], ["three", "four", "five"]]);
});

