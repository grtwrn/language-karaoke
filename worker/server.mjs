// Transcription worker: YouTube video id -> timed transcript segments.
//
// Runs as its own small HTTP service so the heavy tools (yt-dlp, ffmpeg,
// whisper.cpp) stay out of the web app. Jobs are asynchronous because a
// transcription takes minutes: POST /jobs returns an id, GET /jobs/:id reports
// progress and, when finished, the segments.
//
// No dependencies beyond Node's standard library.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile, readdir, stat } from "node:fs/promises";

const PORT = Number(process.env.PORT || 8080);
const YTDLP = process.env.YTDLP_BIN || "yt-dlp";
const FFMPEG = process.env.FFMPEG_BIN || "ffmpeg";
const WHISPER = process.env.WHISPER_BIN || "whisper-cli";
const MODEL = process.env.WHISPER_MODEL || "/models/ggml-large-v3-turbo-q5_0.bin";
const THREADS = process.env.WHISPER_THREADS || String(Math.max(1, os.cpus().length));
const MAX_SECONDS = Number(process.env.MAX_VIDEO_SECONDS || 900);
// When set, the process exits after this long with nothing to do, so an
// on-demand machine stops (and stops billing) instead of idling.
const IDLE_EXIT_MS = Number(process.env.IDLE_EXIT_MS || 0);
const JOB_TTL_MS = 30 * 60 * 1000;

/** @type {Map<string, any>} */
const jobs = new Map();
const queue = [];
let running = false;
let lastActivity = Date.now();

function run(cmd, args, { timeoutMs = 10 * 60 * 1000, onStderr } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => {
      stderr += d;
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
      onStderr?.(String(d));
    });
    child.on("error", (err) => { clearTimeout(timer); reject(err); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${path.basename(cmd)} exited with ${code}: ${(stderr || stdout).trim().split("\n").slice(-3).join(" | ")}`));
    });
  });
}

async function transcribe(job) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "karaoke-"));
  try {
    // 1. Audio only, never the whole playlist the link may sit in.
    job.stage = "downloading";
    await run(YTDLP, [
      "--no-playlist", "--no-warnings", "--no-progress",
      "--js-runtimes", "node",
      "--match-filter", `duration<=${MAX_SECONDS}`,
      "-f", "bestaudio/best",
      "-o", path.join(dir, "audio.%(ext)s"),
      `https://www.youtube.com/watch?v=${job.videoId}`,
    ], { timeoutMs: 5 * 60 * 1000 });
    const source = (await readdir(dir)).find((f) => f.startsWith("audio."));
    if (!source) throw new Error(`No audio downloaded (video missing or longer than ${MAX_SECONDS / 60} minutes)`);

    // 2. whisper.cpp wants 16 kHz mono PCM.
    job.stage = "converting";
    const wav = path.join(dir, "speech.wav");
    await run(FFMPEG, ["-nostdin", "-loglevel", "error", "-y", "-i", path.join(dir, source), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
    const durationSeconds = (await stat(wav)).size / (16000 * 2);

    // 3. Whisper picks the language from the first 30 seconds, which in a song
    //    is often an instrumental intro. Detect from a window further in.
    let language = job.language;
    if (!language) {
      job.stage = "detecting language";
      const offsetMs = Math.floor(Math.min(durationSeconds * 0.3, Math.max(0, durationSeconds - 30)) * 1000);
      const { stderr } = await run(WHISPER, ["-m", MODEL, "-f", wav, "-l", "auto", "-dl", "-ot", String(offsetMs), "-t", THREADS]);
      language = stderr.match(/auto-detected language:\s*([a-z]{2,3})/)?.[1] || "auto";
    }

    // 4. Full transcription. No context carry-over (-mc 0): on music it mostly
    //    causes repetition loops.
    job.stage = "transcribing";
    const out = path.join(dir, "out");
    await run(WHISPER, ["-m", MODEL, "-f", wav, "-l", language, "-t", THREADS, "-mc", "0", "-sns", "-oj", "-of", out, "-pp"], {
      timeoutMs: 30 * 60 * 1000,
      onStderr: (chunk) => {
        const m = chunk.match(/progress\s*=\s*(\d+)%/);
        if (m) job.progress = Number(m[1]);
      },
    });
    const parsed = JSON.parse(await readFile(`${out}.json`, "utf8"));
    const segments = (parsed.transcription || [])
      .map((s) => ({ start: s.offsets.from / 1000, end: s.offsets.to / 1000, text: String(s.text || "").trim() }))
      .filter((s) => s.text);

    return { language: parsed.result?.language || language, durationSeconds, segments };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function pump() {
  if (running) return;
  const job = queue.shift();
  if (!job) return;
  running = true;
  job.status = "running";
  const started = Date.now();
  try {
    job.result = await transcribe(job);
    job.status = "done";
    job.stage = "done";
    console.log(`job ${job.id} ${job.videoId}: done in ${Math.round((Date.now() - started) / 1000)}s, ${job.result.segments.length} segments, language ${job.result.language}`);
  } catch (err) {
    job.status = "error";
    job.error = err instanceof Error ? err.message : String(err);
    console.error(`job ${job.id} ${job.videoId}: failed after ${Math.round((Date.now() - started) / 1000)}s: ${job.error}`);
  } finally {
    job.finishedAt = Date.now();
    running = false;
    lastActivity = Date.now();
    pump();
  }
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  lastActivity = Date.now();
  const url = new URL(req.url || "/", "http://worker");

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, busy: running, queued: queue.length });
  }

  if (req.method === "POST" && url.pathname === "/jobs") {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 10_000) return send(res, 413, { error: "Body too large" });
    }
    let body;
    try { body = JSON.parse(raw || "{}"); } catch { return send(res, 400, { error: "Invalid JSON" }); }
    if (typeof body.videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(body.videoId)) {
      return send(res, 400, { error: "videoId must be an 11-character YouTube id" });
    }
    if (body.language !== undefined && !/^[a-z]{2,3}$/.test(String(body.language))) {
      return send(res, 400, { error: "language must be a 2-3 letter code" });
    }
    if (queue.length >= 5) return send(res, 429, { error: "Too many jobs queued" });
    const job = { id: crypto.randomUUID(), videoId: body.videoId, language: body.language, status: "queued", stage: "queued", progress: 0, createdAt: Date.now() };
    jobs.set(job.id, job);
    queue.push(job);
    pump();
    return send(res, 202, { id: job.id });
  }

  const match = url.pathname.match(/^\/jobs\/([0-9a-f-]{36})$/);
  if (req.method === "GET" && match) {
    const job = jobs.get(match[1]);
    if (!job) return send(res, 404, { error: "Unknown job" });
    return send(res, 200, { id: job.id, status: job.status, stage: job.stage, progress: job.progress, result: job.result, error: job.error });
  }

  send(res, 404, { error: "Not found" });
});

setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (job.finishedAt && now - job.finishedAt > JOB_TTL_MS) jobs.delete(id);
  }
  if (IDLE_EXIT_MS > 0 && !running && queue.length === 0 && now - lastActivity > IDLE_EXIT_MS) {
    console.log("idle, exiting");
    process.exit(0);
  }
}, 15_000).unref();

server.listen(PORT, "::", () => console.log(`worker listening on ${PORT} (model ${path.basename(MODEL)}, ${THREADS} threads)`));
