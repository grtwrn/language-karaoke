import { z } from "zod";
import { router, protectedProcedure } from "../trpc";

export const goalRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.goal.findMany({
      where: { userId: ctx.session!.user.id },
      include: { subtasks: { orderBy: { order: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
  }),

  get: protectedProcedure.input(z.string()).query(async ({ input, ctx }) => {
    return ctx.prisma.goal.findFirst({
      where: { id: input, userId: ctx.session!.user.id },
      include: { subtasks: { orderBy: { order: "asc" } } },
    });
  }),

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
