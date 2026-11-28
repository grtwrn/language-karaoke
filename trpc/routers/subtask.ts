import { z } from "zod";
import { router, protectedProcedure } from "../trpc";

export const subtaskRouter = router({
  create: protectedProcedure
    .input(
      z.object({
        goalId: z.string(),
        title: z.string().min(1),
        description: z.string().optional(),
        order: z.number().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return await ctx.prisma.subtask.create({
        data: {
          goalId: input.goalId,
          title: input.title,
          description: input.description,
          order: input.order || 0,
        },
      });
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(1).optional(),
        description: z.string().optional(),
        order: z.number().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      return await ctx.prisma.subtask.update({
        where: { id },
        data,
      });
    }),

  delete: protectedProcedure
    .input(z.string())
    .mutation(async ({ ctx, input }) => {
      return await ctx.prisma.subtask.delete({
        where: { id: input },
      });
    }),

  toggle: protectedProcedure
    .input(z.string())
    .mutation(async ({ ctx, input }) => {
      const subtask = await ctx.prisma.subtask.findUnique({
        where: { id: input },
      });
      
      if (!subtask) {
        throw new Error("Subtask not found");
      }

      return await ctx.prisma.subtask.update({
        where: { id: input },
        data: { completed: !subtask.completed },
      });
    }),

  reorder: protectedProcedure
    .input(
      z.object({
        goalId: z.string(),
        subtaskIds: z.array(z.string()),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Update order for all subtasks in the new order
      const updatePromises = input.subtaskIds.map((id, index) =>
        ctx.prisma.subtask.update({
          where: { id },
          data: { order: index },
        })
      );

      return await Promise.all(updatePromises);
    }),

  list: protectedProcedure
    .input(z.string())
    .query(async ({ ctx, input }) => {
      return await ctx.prisma.subtask.findMany({
        where: { goalId: input },
        orderBy: { order: "asc" },
      });
    }),
}); 