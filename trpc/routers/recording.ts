import { z } from "zod";
import { router, protectedProcedure } from "../trpc";
import { unlink } from "fs/promises";
import path from "path";
import { RECORDINGS_DIR } from "@/lib/recordings";

export const recordingRouter = router({
  create: protectedProcedure
    .input(z.object({
      subtaskId: z.string(),
      url: z.string(),
    }))
    .mutation(async ({ input, ctx }) => {
      const userId = ctx.session!.user.id;

      // Check if a recording already exists to get the old URL
      const existingRecording = await ctx.prisma.recording.findFirst({
        where: {
          subtaskId: input.subtaskId,
          userId,
        },
      });

      // If exists, delete the old file
      if (existingRecording && existingRecording.url !== input.url) {
        try {
          const oldFilePath = path.join(RECORDINGS_DIR, path.basename(existingRecording.url));
          await unlink(oldFilePath);
        } catch (error) {
          console.error("Failed to delete old recording file:", error);
        }
      }

      // Upsert using the unique constraint
      return ctx.prisma.recording.upsert({
        where: {
          subtaskId_userId: {
            subtaskId: input.subtaskId,
            userId,
          },
        },
        update: {
          url: input.url,
          createdAt: new Date(), // Update timestamp
        },
        create: {
          subtaskId: input.subtaskId,
          userId,
          url: input.url,
        },
      });
    }),
  getBySubtask: protectedProcedure
    .input(z.object({ subtaskId: z.string() }))
    .query(async ({ input, ctx }) => {
      return ctx.prisma.recording.findFirst({
        where: {
          subtaskId: input.subtaskId,
          userId: ctx.session!.user.id,
        },
      });
    }),
}); 