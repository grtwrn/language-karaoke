import path from "path";

// Recordings live on a persistent volume in production (RECORDINGS_DIR=/data/recordings).
// Falls back to ./recordings for local development.
export const RECORDINGS_DIR = process.env.RECORDINGS_DIR || path.join(process.cwd(), "recordings");
