// Turns a YouTube link into a practice-ready song: finds the lyrics with
// timings, cuts them into clips (one per line, or per stanza), and saves them on the goal.
//
// Lyrics come from the first source that works:
//   1. LRCLIB synced lyrics whose length matches the video (exact text and timings, instant).
//   2. Transcribing the video's audio with Whisper, where a worker is configured
//      (any song, ~100 languages, slower, occasional wrong words).
//   3. LRCLIB lyrics without usable timings (exact text, estimated clip times).
import { unlink } from "fs/promises";
import path from "path";
import prisma from "@/lib/prisma";
import { RECORDINGS_DIR } from "@/lib/recordings";
import { fetchVideoInfo, videoIdFromDescription } from "@/lib/youtube";
import { findLyrics, type LyricsMatch } from "@/lib/lyrics/lrclib";
import { buildClips, spreadLines, type TimedLine } from "@/lib/lyrics/clips";
import { cleanTranscript } from "@/lib/lyrics/transcript";
import { matchTitleScript } from "@/lib/lyrics/script";
import { transcribeVideo, transcriptionConfigured } from "@/lib/transcribe";

/** "auto": lyrics database first, then transcription. "transcribe": always use the audio. */
export type ProcessMode = "auto" | "transcribe";

/** Stored on the goal so the page can say how far to trust the stanzas. */
export type LyricsSource = "lrclib" | "lrclib-untimed" | "whisper";

// Goals with a job running in this server process, so a double click cannot start two.
const globalForJobs = globalThis as unknown as { songJobs?: Set<string> };
const active = (globalForJobs.songJobs ??= new Set<string>());

/** Turns a tool's error output into one sentence a person can act on. Exported for tests. */
export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/sign in to confirm|not a bot/i.test(raw)) return "YouTube blocked the audio download from the server, so this video could not be transcribed.";
  if (/private video|video (is )?(unavailable|not available)|has been removed/i.test(raw)) return "This video is private or unavailable.";
  // "yt-dlp exited with 1: ERROR: [youtube] abc: Something" -> "Something"
  const message = raw.replace(/^[\s\S]*?ERROR:\s*(\[[\w:]+\]\s*\S+:\s*)?/, "");
  return message.length > 300 ? `${message.slice(0, 300)}…` : message;
}

async function processSong(goalId: string, mode: ProcessMode): Promise<void> {
  const setStage = (statusMessage: string) =>
    prisma.goal.update({ where: { id: goalId }, data: { status: "PROCESSING", statusMessage } }).catch(() => undefined);

  const goal = await prisma.goal.findUnique({ where: { id: goalId } });
  if (!goal) return;
  const videoId = videoIdFromDescription(goal.description);
  if (!videoId) throw new Error("This song has no YouTube link.");

  await setStage("Reading the video details");
  const info = await fetchVideoInfo(videoId);

  let lines: TimedLine[] = [];
  let source: LyricsSource | null = null;
  // The server's own reading when YouTube gives one, else what the user's browser measured.
  let durationSeconds = info.durationSeconds ?? goal.durationSeconds;

  let match: LyricsMatch | null = null;
  if (mode === "auto" && info.title) {
    await setStage("Looking for synced lyrics");
    match = await findLyrics(info.title, durationSeconds);
  }

  if (match?.timed) {
    lines = match.lines;
    source = "lrclib";
  } else if (transcriptionConfigured()) {
    try {
      let lastWrite = 0;
      const transcript = await transcribeVideo(videoId, (stage) => {
        // Progress arrives every few seconds; no need to save more often than that.
        if (Date.now() - lastWrite > 2500) {
          lastWrite = Date.now();
          void setStage(stage);
        }
      });
      const heard = cleanTranscript(transcript.segments);
      if (heard.length < 3) throw new Error("No singing could be made out in this video's audio.");
      lines = heard;
      durationSeconds = durationSeconds ?? transcript.durationSeconds;
      source = "whisper";
    } catch (err) {
      if (!match) throw err; // nothing else to fall back on
      console.warn(`song ${goalId}: transcription failed, using untimed lyrics instead:`, err);
    }
  }

  if (!source && match && !match.timed) {
    lines = spreadLines(match.texts, durationSeconds);
    source = "lrclib-untimed";
  }
  if (!source) {
    throw new Error(
      mode === "transcribe"
        ? "Audio transcription is not available on this server."
        : "No lyrics were found for this video. You can still add it by pasting the lyrics yourself.",
    );
  }
  // Keep the video's own title as the song name: database entries are sometimes
  // mislabeled, so the matched entry is stored separately for the user to check.
  const lyricsMatch = match && source !== "whisper" ? `${match.trackName} – ${match.artistName}` : null;

  // A Simplified Chinese video should not get Traditional lyrics.
  if (info.title) {
    const texts = matchTitleScript(lines.map((l) => l.text), info.title);
    lines = lines.map((line, i) => ({ ...line, text: texts[i] }));
  }

  const clips = buildClips(lines, durationSeconds, goal.splitBy === "stanza" ? "stanza" : "line");
  if (clips.length === 0) throw new Error("No lyrics could be found in this video.");

  // Replacing the clips removes their recordings, so remove the audio files too.
  const oldRecordings = await prisma.recording.findMany({ where: { subtask: { goalId } }, select: { url: true } });

  await prisma.$transaction([
    prisma.subtask.deleteMany({ where: { goalId } }),
    prisma.subtask.createMany({
      data: clips.map((clip, order) => ({
        goalId,
        title: clip.title,
        // Same shape the editor on the song page reads and writes.
        description: JSON.stringify({ text: clip.text, start: String(clip.start), end: String(clip.end) }),
        order,
      })),
    }),
    prisma.goal.update({
      where: { id: goalId },
      data: { name: info.title ?? goal.name, status: "READY", statusMessage: null, lyricsSource: source, lyricsMatch, durationSeconds },
    }),
  ]);

  await Promise.all(oldRecordings.map((r) => unlink(path.join(RECORDINGS_DIR, path.basename(r.url))).catch(() => undefined)));
}

/**
 * Starts processing in the background and returns immediately.
 * The goal's status and statusMessage report progress and the outcome.
 */
export function startProcessing(goalId: string, mode: ProcessMode = "auto"): void {
  if (active.has(goalId)) return;
  active.add(goalId);
  processSong(goalId, mode)
    .catch(async (err) => {
      console.error(`song ${goalId}: processing failed:`, err);
      await prisma.goal
        .update({ where: { id: goalId }, data: { status: "FAILED", statusMessage: friendlyError(err) } })
        .catch(() => undefined);
    })
    .finally(() => active.delete(goalId));
}

/** True while this server process is working on the goal. */
export function isProcessing(goalId: string): boolean {
  return active.has(goalId);
}
