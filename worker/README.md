# Transcription worker

Turns a YouTube video id into timed transcript segments: `yt-dlp` downloads the
audio, `ffmpeg` converts it, and [whisper.cpp](https://github.com/ggml-org/whisper.cpp)
transcribes it. Whisper detects the language itself (about 100 are supported).

The web app uses it as a fallback when a song is not in the lyrics database. It
is optional: the app only calls it when `WORKER_URL` is set.

## Where it can run

**Not on a cloud host, for YouTube links.** YouTube answers audio requests from
data-center addresses (tested on Fly.io) with "Sign in to confirm you're not a
bot". Working around that check is out of scope, so run the worker somewhere
YouTube serves normally, such as your own computer:

```bash
# needs yt-dlp, ffmpeg and a whisper.cpp build with a model
YTDLP_BIN=yt-dlp \
WHISPER_BIN=~/whisper.cpp/build/bin/whisper-cli \
WHISPER_MODEL=~/whisper.cpp/models/ggml-small.bin \
node worker/server.mjs            # listens on :8080

WORKER_URL=http://localhost:8080 pnpm dev   # the app, in another terminal
```

The `Dockerfile` builds a self-contained image (whisper.cpp + `large-v3-turbo`
model) for hosts where the download does work.

## API

- `POST /jobs` with `{ "videoId": "<11 chars>", "language": "zh" (optional) }` returns `202 { id }`
- `GET /jobs/:id` returns `{ status, stage, progress, result?, error? }`;
  `result` is `{ language, durationSeconds, segments: [{ start, end, text }] }`
- `GET /health`

Jobs run one at a time and are kept in memory only.
