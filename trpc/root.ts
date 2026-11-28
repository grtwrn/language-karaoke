import { router } from "./trpc";
import { goalRouter } from "./routers/goal";
import { subtaskRouter } from "./routers/subtask";
import { recordingRouter } from "./routers/recording";

export const appRouter = router({
  goal: goalRouter,
  subtask: subtaskRouter,
  recording: recordingRouter,
});

export type AppRouter = typeof appRouter;
