// The example song: one song anyone can practise without an account.
//
// It lives in the database like any other song, owned by an account nobody can
// sign in to, and is built by the same job as a pasted link. It is created the
// first time someone asks for it.
import prisma from "@/lib/prisma";
import { isProcessing, startProcessing } from "@/lib/pipeline";
import { watchUrl } from "@/lib/youtube";

/** The video, and its length in seconds (the server cannot ask YouTube for it). */
export const EXAMPLE_VIDEO = { videoId: "xvp1Msnm7ek", durationSeconds: 218 };

const OWNER_ID = "example-owner";
const GOAL_ID = "example-song";
// After a failed or interrupted build, wait this long before trying again.
const RETRY_MS = 5 * 60 * 1000;

const find = () =>
  prisma.goal.findUnique({ where: { id: GOAL_ID }, include: { subtasks: { orderBy: { order: "asc" } } } });

export async function getExampleSong() {
  const goal = await find();

  if (!goal) {
    try {
      await prisma.user.upsert({
        where: { id: OWNER_ID },
        update: {},
        // No password, so signing in as this account is impossible.
        create: { id: OWNER_ID, email: "example@language-karaoke.invalid", name: "Example" },
      });
      await prisma.goal.create({
        data: {
          id: GOAL_ID,
          userId: OWNER_ID,
          type: "SONG_YOUTUBE",
          name: "Example song",
          description: `YouTube: ${watchUrl(EXAMPLE_VIDEO.videoId)}`,
          icon: "🎬",
          color: "#FF0000",
          status: "PROCESSING",
          statusMessage: "Starting",
          durationSeconds: EXAMPLE_VIDEO.durationSeconds,
        },
      });
      startProcessing(GOAL_ID);
    } catch {
      // Two visitors arrived at once and the other request created it.
    }
    return find();
  }

  const stuck = goal.status === "FAILED" || (goal.status === "PROCESSING" && !isProcessing(GOAL_ID));
  if (stuck && Date.now() - goal.updatedAt.getTime() > RETRY_MS) {
    await prisma.goal.update({ where: { id: GOAL_ID }, data: { status: "PROCESSING", statusMessage: "Starting" } });
    startProcessing(GOAL_ID);
    return find();
  }
  return goal;
}
