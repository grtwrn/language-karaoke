"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { motion } from "framer-motion";
import { trpc } from "@/trpc/client";
import LogoutButton from "@/components/LogoutButton";
import { extractVideoId } from "@/lib/youtube";
import { measureVideoLength } from "@/lib/videoLength";

/** The signed-in home page: add a song from a link, and the songs added so far. */
export function SongList() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [url, setUrl] = useState("");
  const [measuring, setMeasuring] = useState(false);

  const { data: goals, isLoading, error } = trpc.goal.list.useQuery(undefined, {
    // Keep the list fresh while a song is still being prepared.
    refetchInterval: (query) => (query.state.data?.some((g) => g.status === "PROCESSING") ? 3000 : false),
  });

  const addSong = trpc.goal.createFromYoutube.useMutation({
    onSuccess: (goal) => {
      utils.goal.list.invalidate();
      router.push(`/goals/${goal.id}`);
    },
  });

  const adding = measuring || addSong.isPending;

  const submit = async () => {
    if (!url.trim() || adding) return;
    // The video's length is how the lyrics are checked against it. YouTube only
    // tells the player in the browser, so measure it here and send it along.
    const videoId = extractVideoId(url);
    let durationSeconds: number | null = null;
    if (videoId) {
      setMeasuring(true);
      durationSeconds = await measureVideoLength(videoId);
      setMeasuring(false);
    }
    addSong.mutate({ url, durationSeconds });
  };

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="container mx-auto p-6 max-w-3xl"
    >
      <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-6">
        🎤 Language Karaoke
      </h1>

      <form
        className="rounded-lg border bg-card p-4 mb-8"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="youtube-link" className="block font-semibold mb-1">
          Add a song from YouTube
        </label>
        <p className="text-sm text-gray-500 mb-3">
          Paste a link. The lyrics are found and every line gets its own clip to sing along to.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="youtube-link"
            type="text"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            className="flex-1 px-3 py-2 border rounded-lg"
          />
          <button
            type="submit"
            disabled={!url.trim() || adding}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {adding ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
            Add song
          </button>
        </div>
        {addSong.error && <p className="text-red-600 text-sm mt-2">{addSong.error.message}</p>}
        <p className="text-sm text-gray-500 mt-3">
          Or do it by hand:{" "}
          <Link href="/goals/language/learn-song" className="text-blue-600 hover:underline">
            paste lyrics only
          </Link>{" "}
          ·{" "}
          <Link href="/goals/new" className="text-blue-600 hover:underline">
            YouTube link with your own lyrics and timings
          </Link>{" "}
          ·{" "}
          <Link href="/example" className="text-blue-600 hover:underline">
            see the example song
          </Link>
        </p>
      </form>

      {isLoading && <p>Loading...</p>}
      {error && <p className="text-red-600">Error: {error.message}</p>}
      {goals && goals.length === 0 && (
        <p className="text-gray-500 text-center py-8">No songs yet. Paste a YouTube link above to add your first.</p>
      )}

      <ul className="space-y-4">
        {goals?.map((goal) => {
          const done = goal.subtasks.filter((s) => s.completed).length;
          const total = goal.subtasks.length;
          return (
            <li key={goal.id}>
              <Link href={`/goals/${goal.id}`} className="block rounded-lg border p-4 hover:bg-accent transition-all bg-card">
                <div className="flex items-center gap-3">
                  {goal.icon && <span className="text-3xl">{goal.icon}</span>}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-lg truncate">{goal.name}</h3>
                  </div>
                  {goal.status === "PROCESSING" ? (
                    <span className="flex items-center gap-1 text-sm text-blue-600 whitespace-nowrap">
                      <Loader2 size={14} className="animate-spin" /> Preparing…
                    </span>
                  ) : goal.status === "FAILED" ? (
                    <span className="text-sm text-red-600 whitespace-nowrap">Needs attention</span>
                  ) : (
                    <span className="text-sm text-gray-500 whitespace-nowrap">{done}/{total} done</span>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-10 max-w-xs">
        <LogoutButton />
      </div>
    </motion.main>
  );
}
