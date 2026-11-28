import { inferAsyncReturnType } from "@trpc/server";
import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import type { Session } from "next-auth";

export const createContext = async () => {
  const session: Session | null = await getServerSession(authOptions);
  return {
    prisma,
    session,
  };
};

export type Context = inferAsyncReturnType<typeof createContext>; 