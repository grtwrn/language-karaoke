import { NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { RECORDINGS_DIR } from "@/lib/recordings";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await req.formData();
    const file = data.get("audio") as File | null;
    const subtaskId = data.get("subtaskId") as string | null;

    if (!file || !subtaskId) {
      return NextResponse.json({ error: "Missing data" }, { status: 400 });
    }

    // The user id comes from the session, never from the client.
    const userId = session.user.id;
    const buffer = Buffer.from(await file.arrayBuffer());
    const filename = `${subtaskId}_${userId}_${Date.now()}.webm`;

    await mkdir(RECORDINGS_DIR, { recursive: true });
    await writeFile(path.join(RECORDINGS_DIR, filename), buffer);
    return NextResponse.json({ url: `/recordings/${filename}` });
  } catch {
    return NextResponse.json({ error: "Failed to upload file" }, { status: 500 });
  }
}
