"use client";

import { TrpcProvider } from "@/trpc/client";
import { Toaster } from "sonner";
import { SessionProvider } from "next-auth/react";

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SessionProvider>
      <TrpcProvider>
        {children}
        <Toaster position="top-center" richColors />
      </TrpcProvider>
    </SessionProvider>
  );
} 