import "./globals.css";
import { Inter } from "next/font/google";
import { getServerSession } from "next-auth";
import Link from "next/link";
import { authOptions } from "@/lib/authOptions";
import Providers from "./providers";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "Language Karaoke",
  description: "Learn songs line by line, with recordings",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  return (
    <html lang="en">
      <body className={inter.className}>
        <header className="flex justify-end gap-2 p-4 border-b bg-white">
          {!session ? (
            <>
              <Link href="/login" className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700">Login</Link>
              <Link href="/register" className="px-4 py-2 rounded bg-gray-200 text-gray-800 hover:bg-gray-300">Register</Link>
            </>
          ) : null}
        </header>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
