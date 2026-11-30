import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { ExampleSong } from "@/components/ExampleSong";
import { Welcome } from "@/components/Welcome";

// The example song on its own page. It always opens the song, signed in or not,
// so it is the address to hand to someone who should try the app.
export default async function ExamplePage() {
  const session = await getServerSession(authOptions);
  return (
    <main className="container mx-auto p-6 max-w-3xl space-y-8">
      {session ? (
        <Link href="/" className="text-blue-600 hover:underline inline-flex items-center gap-1">
          <ArrowLeft size={16} /> Your songs
        </Link>
      ) : (
        <Welcome />
      )}
      <ExampleSong />
    </main>
  );
}
