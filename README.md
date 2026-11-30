# Language Karaoke 🎤

Learn songs in a new language one line at a time. Paste a YouTube link and the app finds the lyrics and gives every line its own clip of the video, with the pronunciation written under the words. Practice a line, then record yourself singing it.

Visitors who are not signed in get an example song to try on the home page.

## How a link becomes a song

Pasting a link creates the song right away and fills it in with a background job (`lib/pipeline.ts`). The page shows progress until it is done. The job tries these in order:

1. **Synced lyrics from [LRCLIB](https://lrclib.net)**, an open lyrics database. The video title is broken into candidate song names (`lib/lyrics/title.ts`), and an entry is accepted only if its name and artist appear in the title and its length is within 3 seconds of the video (`lib/lyrics/lrclib.ts`). Its line timings are then used as-is. This needs no audio and works for any language the database has.
2. **Transcribing the audio** with the worker in `worker/` (yt-dlp, ffmpeg, whisper.cpp). Used only when `WORKER_URL` is set. See `worker/README.md` for why it is not deployed on Fly.io.
3. **Untimed lyrics from LRCLIB**, with clip times spread evenly over the video. The song page says the times are estimates.

If none of these works, the song is marked as failed with the reason and a link to set it up by hand.

Every line becomes one clip, from just before the line to the start of the next (`lib/lyrics/clips.ts`). A song can instead be cut into stanzas of up to four lines, breaking at instrumental gaps. Traditional Chinese lyrics are converted to Simplified when the video title is Simplified (`lib/lyrics/script.ts`).

The video's length is what ties a lyrics entry to the video, and YouTube does not give it to servers at hosting providers. So the browser asks the embedded YouTube player for it (`lib/videoLength.ts`) and sends it along with the link.

The song page names the matched database entry so a wrong match is easy to spot, and "Look the lyrics up again" runs the job again.

## Practicing

- **One at a time.** The song page shows one line with Previous and Next buttons (the left and right arrow keys work too), so practice needs no scrolling. "Show all" brings back the full list.
- **Line or stanza.** Songs start out cut into single lines. A switch on the song page recuts the song into stanzas, or back. Switching rebuilds the clips, which deletes their recordings.
- **The example song** (`lib/example.ts`) is an ordinary song owned by an account nobody can sign in to. It is built the first time someone opens the home page, and anyone can read it through the one public API call, `goal.example`.
- **Pronunciation under the lyrics** (`lib/lyrics/readings.ts`): pinyin with tone marks under each Chinese character, romanization under each Korean word, and romaji under Japanese kana. Japanese kanji get none, because reading them needs a dictionary too large for the server's memory. It can be hidden for the whole song or shown again for a single line. While it is hidden, pointing at or tapping a character or word shows its pronunciation.
- **One video.** Each clip's Play, Pause and Restart buttons drive the song's video at the top of the page and stop at the end of the clip (`components/SongPlayer.tsx`). The video stays visible because YouTube's terms do not allow playing its audio with the player hidden.

## Stack

- Next.js 15 (App Router), React 19, Tailwind CSS
- tRPC + TanStack Query for the API layer
- NextAuth (credentials) with Prisma
- PostgreSQL via Prisma
- Recordings stored on disk (`RECORDINGS_DIR`), served from `/recordings/:file`

## Local development

```bash
pnpm install
cp .env.example .env.local   # DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL
docker compose up -d db      # optional local Postgres
pnpm exec prisma migrate dev
pnpm dev
```

Required environment variables:

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_SECRET` | Session signing secret |
| `NEXTAUTH_URL` | Public URL of the app |
| `RECORDINGS_DIR` | Where audio uploads are written (default `./recordings`) |
| `WORKER_URL` | Optional. Base URL of the transcription worker (`worker/`). Unset: songs not in the lyrics database fail with a message. |

Run the tests with `pnpm test`.

## Deploying to Fly.io

```bash
fly apps create language-karaoke
fly volumes create recordings --region iad --size 1
fly secrets set DATABASE_URL=... NEXTAUTH_SECRET=... NEXTAUTH_URL=https://language-karaoke.fly.dev
fly deploy
```

The container runs `prisma migrate deploy` before starting the server.

## Project layout

- `app/` routes: `/` song list and the paste-a-link form (the example song when signed out), `/example` the example song, `/goals/[id]` song practice page, `/goals/new` YouTube song set up by hand, `/goals/language/learn-song` lyrics-only song
- `lib/pipeline.ts` the link-to-song job; `lib/lyrics/` title parsing, LRCLIB lookup, clips, pronunciation; `lib/youtube.ts` link parsing and video info; `lib/transcribe.ts` worker client
- `worker/` optional transcription service
- `components/SubtaskManager.tsx` line list, editing, and recording controls; `components/ExampleSong.tsx` the read-only example; `components/SongPlayer.tsx` the video and clip buttons; `components/LyricText.tsx` lyrics with pronunciation
- `trpc/routers/` `goal`, `subtask`, `recording`
- `prisma/schema.prisma` Goal (one per song), Subtask (one per line), Recording (one per user per line)
