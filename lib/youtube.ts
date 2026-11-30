// Helpers for reading basic facts about a YouTube video without an API key.

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Pulls the 11-character video id out of any common YouTube link (or a bare id). */
export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (VIDEO_ID.test(trimmed)) return trimmed;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, first, second] = url.pathname.split("/");
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "shorts" || first === "embed" || first === "live" || first === "v") id = second ?? null;
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

/** The plain watch URL, without playlist or tracking parameters. */
export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** Finds the video id in a goal description of the form "YouTube: <url>". */
export function videoIdFromDescription(description: string | null | undefined): string | null {
  const match = description?.match(/YouTube:\s*(\S+)/);
  return match ? extractVideoId(match[1]) : null;
}

export interface VideoInfo {
  videoId: string;
  title: string | null;
  channel: string | null;
  durationSeconds: number | null;
}

/** Title and channel from YouTube's oEmbed endpoint. Null fields if it does not answer. */
export async function fetchVideoTitle(videoId: string): Promise<{ title: string | null; channel: string | null }> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl(videoId))}&format=json`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { title: null, channel: null };
    const data = (await res.json()) as { title?: string; author_name?: string };
    return { title: data.title ?? null, channel: data.author_name ?? null };
  } catch {
    return { title: null, channel: null };
  }
}

/** Title, channel, and length. The length is read from the watch page, so it can be null. */
export async function fetchVideoInfo(videoId: string): Promise<VideoInfo> {
  const [{ title, channel }, durationSeconds] = await Promise.all([
    fetchVideoTitle(videoId),
    (async () => {
      try {
        const page = await fetch(watchUrl(videoId), {
          headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en" },
          signal: AbortSignal.timeout(10000),
        });
        const match = (await page.text()).match(/"lengthSeconds":"(\d+)"/);
        return match ? Number(match[1]) : null;
      } catch {
        return null;
      }
    })(),
  ]);
  return { videoId, title, channel, durationSeconds };
}
