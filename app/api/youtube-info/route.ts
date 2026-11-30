import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { extractVideoId, fetchVideoInfo } from "@/lib/youtube";

export const runtime = "nodejs";

// Title and length of a video, for the manual setup form.
// Either value may be null if YouTube does not return it.
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const videoId = extractVideoId(new URL(req.url).searchParams.get("url") || "");
  if (!videoId) return NextResponse.json({ error: "Not a YouTube link" }, { status: 400 });

  const info = await fetchVideoInfo(videoId);
  return NextResponse.json({ videoId, title: info.title, lengthSeconds: info.durationSeconds });
}
