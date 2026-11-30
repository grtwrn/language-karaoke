import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../trpc";
import { isProcessing, startProcessing } from "@/lib/pipeline";
import { transcriptionConfigured } from "@/lib/transcribe";
import { extractVideoId, fetchVideoTitle, videoIdFromDescription, watchUrl } from "@/lib/youtube";
import { readingsFor, type Segment } from "@/lib/lyrics/readings";
import { getExampleSong } from "@/lib/example";

/** A line as stored: YouTube songs keep the text in JSON beside the clip times, other songs as plain text. */
function parseLine(description: string | null): { text: string; start: number; end: number } {
  if (!description) return { text: "", start: 0, end: 0 };
  try {
    const parsed = JSON.parse(description) as { text?: unknown; start?: unknown; end?: unknown } | null;
    if (parsed && typeof parsed.text === "string") {
      return { text: parsed.text, start: Number(parsed.start) || 0, end: Number(parsed.end) || 0 };
    }
  } catch {
    // plain text
  }
  return { text: description, start: 0, end: 0 };
}

/** Pronunciation guides for a song's stanzas, keyed by stanza id; null if the lyrics need none. */
function stanzaReadings(subtasks: { id: string; description: string | null }[]): Record<string, Segment[][]> | null {
  const readings = readingsFor(subtasks.map((s) => parseLine(s.description).text));
  return readings && Object.fromEntries(subtasks.map((s, i) => [s.id, readings[i]]));
}

// A job lives in this server's memory. If the goal still says PROCESSING but no
// job is running (the server restarted mid-way), report that instead of spinning forever.
const ORPHAN_GRACE_MS = 60 * 1000;

// Video length measured by the YouTube player in the user's browser. It is only
// used to pick lyrics for that user's own song, so a rough sanity check is enough.
const videoLength = z.number().positive().max(6 * 60 * 60).nullish();

export const goalRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.goal.findMany({
      where: { userId: ctx.session!.user.id },
      include: { subtasks: { orderBy: { order: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
  }),

  get: protectedProcedure.input(z.string()).query(async ({ input, ctx }) => {
    const goal = await ctx.prisma.goal.findFirst({
      where: { id: input, userId: ctx.session!.user.id },
      include: { subtasks: { orderBy: { order: "asc" } } },
    });
    if (goal && goal.status === "PROCESSING" && !isProcessing(goal.id) && Date.now() - goal.updatedAt.getTime() > ORPHAN_GRACE_MS) {
      const failed = await ctx.prisma.goal.update({
        where: { id: goal.id },
        data: { status: "FAILED", statusMessage: "Processing was interrupted. Please try again." },
      });
      return { ...goal, ...failed, readings: null };
    }
    return goal && { ...goal, readings: stanzaReadings(goal.subtasks) };
  }),

  /**
   * The example song, open to everyone, signed in or not.
   * Only what the practice page needs is returned.
   */
  example: publicProcedure.query(async () => {
    const goal = await getExampleSong();
    if (!goal) return null;
    const readings = stanzaReadings(goal.subtasks);
    return {
      name: goal.name,
      status: goal.status,
      videoId: videoIdFromDescription(goal.description),
      lines: goal.subtasks.map((s) => ({ id: s.id, ...parseLine(s.description), reading: readings?.[s.id] ?? null })),
    };
  }),

  /** What the server can do for a YouTube link, so the page only offers what works. */
  capabilities: protectedProcedure.query(() => ({ transcription: transcriptionConfigured() })),

  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1),
        type: z.enum(["SONG", "SONG_YOUTUBE"]),
        description: z.string().optional(),
        icon: z.string().optional(),
        color: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      return ctx.prisma.goal.create({
        data: {
          ...input,
          user: { connect: { id: ctx.session!.user.id } },
        },
      });
    }),

  /**
   * The one-step flow: give a YouTube link, get a song. The goal is created
   * right away with status PROCESSING and filled in by a background job.
   */
  createFromYoutube: protectedProcedure
    .input(z.object({ url: z.string().trim().min(1).max(500), durationSeconds: videoLength }))
    .mutation(async ({ input, ctx }) => {
      const userId = ctx.session!.user.id;
      const videoId = extractVideoId(input.url);
      if (!videoId) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "That doesn't look like a YouTube link." });
      }
      const description = `YouTube: ${watchUrl(videoId)}`;

      // Adding the same video twice opens the existing song instead of duplicating it.
      const existing = await ctx.prisma.goal.findFirst({
        where: { userId, type: "SONG_YOUTUBE", description: { startsWith: description } },
      });
      if (existing) {
        if (existing.status === "FAILED") {
          await ctx.prisma.goal.update({
            where: { id: existing.id },
            data: { status: "PROCESSING", statusMessage: "Starting", durationSeconds: input.durationSeconds ?? existing.durationSeconds },
          });
          startProcessing(existing.id, "auto");
        }
        return existing;
      }

      const inProgress = await ctx.prisma.goal.count({ where: { userId, status: "PROCESSING" } });
      if (inProgress >= 2) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Two songs are still being prepared. Wait for one to finish first." });
      }

      // No title means no public, embeddable video: say so now instead of creating a song that cannot work.
      const { title } = await fetchVideoTitle(videoId);
      if (!title) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "YouTube has no public video at that link. Check the link and try again." });
      }
      const goal = await ctx.prisma.goal.create({
        data: {
          name: title,
          type: "SONG_YOUTUBE",
          description,
          icon: "🎬",
          color: "#FF0000",
          status: "PROCESSING",
          statusMessage: "Starting",
          durationSeconds: input.durationSeconds ?? null,
          user: { connect: { id: userId } },
        },
      });
      startProcessing(goal.id, "auto");
      return goal;
    }),

  /** Rebuilds a YouTube song's clips. Existing clips and their recordings are replaced. */
  reprocess: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        mode: z.enum(["auto", "transcribe"]).default("auto"),
        durationSeconds: videoLength,
        // Cut the song into single lines or stanzas. Left out: keep the song's current choice.
        splitBy: z.enum(["line", "stanza"]).optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const goal = await ctx.prisma.goal.findFirst({
        where: { id: input.id, userId: ctx.session!.user.id, type: "SONG_YOUTUBE" },
      });
      if (!goal) throw new TRPCError({ code: "NOT_FOUND", message: "Song not found." });
      if (input.mode === "transcribe" && !transcriptionConfigured()) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Audio transcription is not available on this server." });
      }
      const updated = await ctx.prisma.goal.update({
        where: { id: goal.id },
        data: {
          status: "PROCESSING",
          statusMessage: "Starting",
          durationSeconds: input.durationSeconds ?? goal.durationSeconds,
          splitBy: input.splitBy ?? goal.splitBy,
        },
      });
      startProcessing(goal.id, input.mode);
      return updated;
    }),

  delete: protectedProcedure
    .input(z.string())
    .mutation(async ({ input, ctx }) => {
      const goal = await ctx.prisma.goal.findFirst({
        where: { id: input, userId: ctx.session!.user.id },
        select: { id: true },
      });
      if (!goal) throw new Error("Goal not found");
      // Subtasks and recordings cascade via the schema's onDelete rules.
      return ctx.prisma.goal.delete({ where: { id: input } });
    }),
});
