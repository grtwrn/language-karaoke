import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { RECORDINGS_DIR } from "@/lib/recordings";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  // Only bare filenames are allowed, so nothing outside RECORDINGS_DIR can be read.
  if (file !== path.basename(file) || !file.endsWith(".webm")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    const buffer = await readFile(path.join(RECORDINGS_DIR, file));
    return new NextResponse(buffer, {
      headers: { "Content-Type": "audio/webm", "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
