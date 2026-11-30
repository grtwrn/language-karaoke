import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ExampleSong } from "@/components/ExampleSong";

// The example song on its own page, for visitors and signed-in users alike.
export default function ExamplePage() {
  return (
    <main className="container mx-auto p-6 max-w-3xl space-y-6">
      <Link href="/" className="text-blue-600 hover:underline inline-flex items-center gap-1">
        <ArrowLeft size={16} /> Home
      </Link>
      <ExampleSong />
    </main>
  );
}
