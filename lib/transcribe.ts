// Client for the transcription worker (see worker/server.mjs).
import type { TranscriptSegment } from "./lyrics/transcript";

export interface Transcript {
  language: string;
  durationSeconds: number;
  segments: TranscriptSegment[];
}

interface JobState {
  status: "queued" | "running" | "done" | "error";
  stage: string;
  progress: number;
  result?: Transcript;
  error?: string;
}

const COLD_START_MS = 2 * 60 * 1000; // the worker machine is stopped when idle and takes a moment to boot
const JOB_TIMEOUT_MS = 30 * 60 * 1000;
const POLL_MS = 3000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function transcriptionConfigured(): boolean {
  return Boolean(process.env.WORKER_URL);
}

/**
 * Downloads the video's audio and transcribes it on the worker.
 * `onProgress` is called with a short human-readable stage as the job advances.
 */
export async function transcribeVideo(videoId: string, onProgress?: (stage: string) => void): Promise<Transcript> {
  const base = process.env.WORKER_URL?.replace(/\/$/, "");
  if (!base) throw new Error("Audio transcription is not set up on this server.");

  // Submit, retrying while the worker boots.
  onProgress?.("Starting the transcription worker");
  let jobId: string | null = null;
  let lastError = "no response";
  for (const deadline = Date.now() + COLD_START_MS; Date.now() < deadline && !jobId; ) {
    try {
      const res = await fetch(`${base}/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId }),
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 202) {
        jobId = ((await res.json()) as { id: string }).id;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        throw Object.assign(new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `Worker rejected the job (${res.status})`), { fatal: true });
      } else {
        lastError = `HTTP ${res.status}`;
        await sleep(3000);
      }
    } catch (err) {
      if ((err as { fatal?: boolean }).fatal) throw err;
      lastError = err instanceof Error ? err.message : String(err);
      await sleep(3000);
    }
  }
  if (!jobId) throw new Error(`The transcription worker did not start (${lastError}).`);

  // Poll until done. A few missed polls are fine; a vanished job is not.
  let misses = 0;
  let lastStage = "";
  for (const deadline = Date.now() + JOB_TIMEOUT_MS; Date.now() < deadline; ) {
    await sleep(POLL_MS);
    let state: JobState;
    try {
      const res = await fetch(`${base}/jobs/${jobId}`, { signal: AbortSignal.timeout(15000) });
      if (res.status === 404) throw Object.assign(new Error("The transcription worker restarted and lost the job."), { fatal: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state = (await res.json()) as JobState;
      misses = 0;
    } catch (err) {
      if ((err as { fatal?: boolean }).fatal) throw err;
      if (++misses > 20) throw new Error("Lost contact with the transcription worker.");
      continue;
    }
    if (state.status === "done" && state.result) return state.result;
    if (state.status === "error") throw new Error(state.error || "Transcription failed.");
    const stage = state.stage === "transcribing" ? `Transcribing the audio (${state.progress}%)` : `Audio: ${state.stage}`;
    if (stage !== lastStage) {
      lastStage = stage;
      onProgress?.(stage);
    }
  }
  throw new Error("Transcription took too long and was abandoned.");
}
