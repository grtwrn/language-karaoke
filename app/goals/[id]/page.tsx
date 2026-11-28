"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { trpc } from "@/trpc/client";
import { SubtaskManager } from "@/components/SubtaskManager";

// YouTube songs store "YouTube: <url>" as the first line of their description.
function parseYouTubeId(description: string | null | undefined): string | null {
  const match = description?.match(/YouTube:\s*(https?:\/\/[^\s]+)/);
  if (!match) return null;
  try {
    const url = new URL(match[1]);
    if (url.hostname.includes("youtu.be")) return url.pathname.slice(1) || null;
    if (url.hostname.includes("youtube.com")) return url.searchParams.get("v");
  } catch {
    return null;
  }
  return null;
}

export default function SongDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: goal, isLoading, error } = trpc.goal.get.useQuery(id);

  if (isLoading) return <main className="container mx-auto p-6">Loading...</main>;
  if (error) return <main className="container mx-auto p-6 text-red-600">Error: {error.message}</main>;
  if (!goal) return <main className="container mx-auto p-6">Song not found.</main>;

  const videoId = parseYouTubeId(goal.description);
  const isYouTube = goal.type === "SONG_YOUTUBE";
  const extraDescription = goal.description?.replace(/^YouTube:.*\n?/, "").trim();

  return (
    <main className="container mx-auto p-6 max-w-3xl space-y-6">
      <Link href="/" className="text-blue-600 hover:underline inline-flex items-center gap-1">
        <ArrowLeft size={16} /> All songs
      </Link>

      <header className="flex items-center gap-3">
        {goal.icon && <span className="text-4xl">{goal.icon}</span>}
        <div>
          <h1 className="text-3xl font-bold">{goal.name}</h1>
          {extraDescription && <p className="text-gray-500 mt-1">{extraDescription}</p>}
        </div>
      </header>

      {isYouTube && videoId && (
        <div className="aspect-video w-full">
          <iframe
            className="w-full h-full rounded-lg"
            src={`https://www.youtube.com/embed/${videoId}`}
            title="YouTube video player"
            allowFullScreen
          />
        </div>
      )}

      <SubtaskManager
        goalId={goal.id}
        subtasks={goal.subtasks.map(s => ({ ...s, description: s.description ?? undefined }))}
        youtubeDescription={isYouTube ? goal.description ?? undefined : undefined}
      />
    </main>
  );
}
