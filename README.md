# Language Karaoke 🎤

Learn songs in a new language one stanza at a time. Paste lyrics (or attach a YouTube video and clip timings per stanza), practice each stanza, and record yourself singing it.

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

## Deploying to Fly.io

```bash
fly apps create language-karaoke
fly volumes create recordings --region iad --size 1
fly secrets set DATABASE_URL=... NEXTAUTH_SECRET=... NEXTAUTH_URL=https://language-karaoke.fly.dev
fly deploy
```

The container runs `prisma migrate deploy` before starting the server.

## Project layout

- `app/` routes: `/` song list, `/goals/new` YouTube song wizard, `/goals/language/learn-song` lyrics-only song, `/goals/[id]` song practice page
- `components/SubtaskManager.tsx` stanza list, editing, and recording controls
- `trpc/routers/` `goal`, `subtask`, `recording`
- `prisma/schema.prisma` Goal (one per song), Subtask (one per stanza), Recording (one per user per stanza)
