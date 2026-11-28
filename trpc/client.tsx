"use client";

import { httpBatchLink, createTRPCClient } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import type { AppRouter } from "./root";
import superjson from "superjson";
import { QueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import React from "react";

export const Trpc = createTRPCReact<AppRouter>();
export const trpc = Trpc;

export function TrpcProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useMemo(() => new QueryClient(), []);

  const trpcClient = useMemo(
    () =>
      createTRPCClient<AppRouter>({
        links: [
          httpBatchLink({
            url: "/api/trpc",
            transformer: superjson,
          }),
        ],
      }),
    []
  );

  return (
    <Trpc.Provider client={trpcClient} queryClient={queryClient}>
      {children}
    </Trpc.Provider>
  );
} 