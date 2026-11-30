import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { SongList } from "@/components/SongList";
import { ExampleSong } from "@/components/ExampleSong";
import { Welcome } from "@/components/Welcome";

// Signed in: your songs. Not signed in: what the app does, and a song to try it on.
export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (session) return <SongList />;

  return (
    <main className="container mx-auto p-6 max-w-3xl space-y-8">
      <Welcome />
      <ExampleSong />
    </main>
  );
}
