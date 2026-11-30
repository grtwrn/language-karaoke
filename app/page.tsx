import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { SongList } from "@/components/SongList";
import { ExampleSong } from "@/components/ExampleSong";

// Signed in: your songs. Not signed in: what the app does, and a song to try it on.
export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (session) return <SongList />;

  return (
    <main className="container mx-auto p-6 max-w-3xl space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
          🎤 Language Karaoke
        </h1>
        <p className="text-lg text-gray-700">
          Learn a song in another language one line at a time. Play a line, read how it is pronounced, sing it back.
        </p>
        <p className="text-gray-600">
          Try it on the song below.{" "}
          <Link href="/register" className="text-blue-600 hover:underline font-medium">
            Create an account
          </Link>{" "}
          to add any song from a YouTube link and record yourself, or{" "}
          <Link href="/login" className="text-blue-600 hover:underline font-medium">
            sign in
          </Link>
          .
        </p>
      </div>
      <ExampleSong />
    </main>
  );
}
