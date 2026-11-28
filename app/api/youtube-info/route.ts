import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";

export const runtime = "nodejs";

function extractVideoId(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.hostname.includes("youtu.be")) return url.pathname.slice(1).split("/")[0] || null;
    if (url.hostname.includes("youtube.com")) return url.searchParams.get("v");
  } catch {
    return null;
  }
  return null;
}

// Returns the video title (oEmbed) and length in seconds (from the watch page).
// Either value may be null if YouTube does not return it.
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const link = new URL(req.url).searchParams.get("url") || "";
  const videoId = extractVideoId(link);
  if (!videoId) return NextResponse.json({ error: "Not a YouTube link" }, { status: 400 });

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title: string | null = null;
  let lengthSeconds: number | null = null;

  try {
    const oembed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);
    if (oembed.ok) title = (await oembed.json()).title ?? null;
  } catch { /* leave title null */ }

  try {
    const page = await fetch(watchUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
    const html = await page.text();
    const m = html.match(/"lengthSeconds":"(\d+)"/);
    if (m) lengthSeconds = Number(m[1]);
  } catch { /* leave length null */ }

  return NextResponse.json({ videoId, title, lengthSeconds });
}
