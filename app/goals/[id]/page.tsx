"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { trpc } from "@/trpc/client";
import { SubtaskManager } from "@/components/SubtaskManager";
import { SongPlayerProvider, SongVideo } from "@/components/SongPlayer";
import { videoIdFromDescription, watchUrl } from "@/lib/youtube";
import { measureVideoLength } from "@/lib/videoLength";

// How far to trust automatically built clips, by where the lyrics came from.
const SOURCE_NOTES: Record<string, string> = {
  lrclib: "Lyrics and timings come from the LRCLIB lyrics database.",
  "lrclib-untimed":
    "Lyrics come from the LRCLIB lyrics database, but it had no timings that fit this video. The clip times are estimates: edit a line to correct its start and end.",
  whisper: "Lyrics were transcribed from the audio by speech recognition. Expect some wrong words: edit a line to fix them.",
};

type SplitBy = "line" | "stanza";
/** A rebuild of the song's clips that is waiting for a second click. */
interface Rebuild {
  /** Where the lyrics come from: the lyrics database first, or the audio only. */
  mode: "auto" | "transcribe";
  /** Cut the song differently; left out, the song keeps its current choice. */
  splitBy?: SplitBy;
}

export default function SongDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const utils = trpc.useUtils();
  // Which destructive action is waiting for a second click, if any.
  const [pending, setPending] = useState<Rebuild | "delete" | null>(null);
  const [measuring, setMeasuring] = useState(false);

  const { data: goal, isLoading, error } = trpc.goal.get.useQuery(id, {
    // Poll while the background job fills the song in.
    refetchInterval: (query) => (query.state.data?.status === "PROCESSING" ? 2000 : false),
  });
  const { data: capabilities } = trpc.goal.capabilities.useQuery();

  const reprocess = trpc.goal.reprocess.useMutation({
    onSuccess: () => {
      setPending(null);
      utils.goal.get.invalidate(id);
      utils.goal.list.invalidate();
    },
  });
  const remove = trpc.goal.delete.useMutation({
    onSuccess: () => {
      utils.goal.list.invalidate();
      router.push("/");
    },
  });

  if (isLoading) return <main className="container mx-auto p-6">Loading...</main>;
  if (error) return <main className="container mx-auto p-6 text-red-600">Error: {error.message}</main>;
  if (!goal) return <main className="container mx-auto p-6">Song not found.</main>;

  const isYouTube = goal.type === "SONG_YOUTUBE";
  const videoId = isYouTube ? videoIdFromDescription(goal.description) : null;
  const extraDescription = goal.description?.replace(/^YouTube:.*\n?/, "").trim();
  const busy = measuring || reprocess.isPending || remove.isPending;
  // Songs built from a link can be rebuilt; ones set up by hand have nothing to rebuild from.
  const rebuildable = isYouTube && Boolean(goal.lyricsSource);
  const splitBy: SplitBy = goal.splitBy === "stanza" ? "stanza" : "line";
  // Cutting the song differently keeps to the audio transcript if that is where the lyrics came from.
  const sameSource: Rebuild["mode"] = goal.lyricsSource === "whisper" && capabilities?.transcription ? "transcribe" : "auto";

  // Songs added before the length was recorded get it measured on the first rebuild.
  const rebuild = async ({ mode, splitBy }: Rebuild) => {
    let durationSeconds: number | null = null;
    if (videoId && goal.durationSeconds == null) {
      setMeasuring(true);
      durationSeconds = await measureVideoLength(videoId);
      setMeasuring(false);
    }
    reprocess.mutate({ id: goal.id, mode, durationSeconds, splitBy });
  };

  const smallButton = "inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg border hover:bg-gray-50 disabled:opacity-50";
  const dangerButton = "inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50";

  return (
    <SongPlayerProvider videoId={videoId}>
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

        <SongVideo />

        {goal.status === "PROCESSING" && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 flex items-center gap-3" role="status">
            <Loader2 className="animate-spin text-blue-600 shrink-0" />
            <div>
              <p className="font-semibold text-blue-900">Preparing this song…</p>
              <p className="text-sm text-blue-800">{goal.statusMessage || "Starting"}</p>
            </div>
          </div>
        )}

        {goal.status === "FAILED" && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-3" role="alert">
            <div>
              <p className="font-semibold text-red-900">This song could not be prepared automatically.</p>
              <p className="text-sm text-red-800">{goal.statusMessage}</p>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <button className={smallButton} disabled={busy} onClick={() => void rebuild({ mode: "auto" })}>
                <RefreshCw size={14} /> Try again
              </button>
              {capabilities?.transcription && (
                <button className={smallButton} disabled={busy} onClick={() => void rebuild({ mode: "transcribe" })}>
                  Transcribe the audio
                </button>
              )}
              {videoId && (
                <Link href={`/goals/new?link=${encodeURIComponent(watchUrl(videoId))}`} className="text-sm text-blue-600 hover:underline">
                  Set it up by hand instead
                </Link>
              )}
            </div>
          </div>
        )}

        {goal.status === "READY" && (
          <>
            {rebuildable && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold">Practice one</span>
                  <div className="inline-flex rounded-lg border overflow-hidden" role="group" aria-label="Clip size">
                    {(["line", "stanza"] as const).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={splitBy === choice}
                        disabled={busy}
                        className={`px-4 py-2 text-sm font-semibold ${
                          splitBy === choice ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"
                        }`}
                        onClick={() => setPending(splitBy === choice ? null : { mode: sameSource, splitBy: choice })}
                      >
                        {choice === "line" ? "Line" : "Stanza"}
                      </button>
                    ))}
                  </div>
                  <span className="font-semibold">at a time</span>
                </div>
                {pending && pending !== "delete" && pending.splitBy && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center gap-2 text-sm" role="alert">
                    <span>
                      Splitting by {pending.splitBy} replaces every {splitBy} below and deletes its recording.
                    </span>
                    <button className={dangerButton} disabled={busy} onClick={() => void rebuild(pending)}>
                      Split by {pending.splitBy}
                    </button>
                    <button className={smallButton} onClick={() => setPending(null)}>Cancel</button>
                  </div>
                )}
              </div>
            )}

            <SubtaskManager
              goalId={goal.id}
              subtasks={goal.subtasks.map((s) => ({ ...s, description: s.description ?? undefined }))}
              youtubeDescription={isYouTube ? goal.description ?? undefined : undefined}
              readings={goal.readings}
              heading={rebuildable && splitBy === "line" ? "Lines" : "Stanzas"}
            />

            {rebuildable && (
              <div className="text-sm text-gray-600 space-y-2">
                <p>
                  {SOURCE_NOTES[goal.lyricsSource ?? ""] ?? ""}
                  {goal.lyricsMatch && <> Matched entry: <span className="font-medium">{goal.lyricsMatch}</span>.</>}
                </p>
                {pending && pending !== "delete" && !pending.splitBy ? (
                  <div className="flex flex-wrap items-center gap-2" role="alert">
                    <span>This replaces every {splitBy} above and deletes its recording.</span>
                    <button className={dangerButton} disabled={busy} onClick={() => void rebuild(pending)}>
                      Replace {splitBy}s
                    </button>
                    <button className={smallButton} onClick={() => setPending(null)}>Cancel</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button className={smallButton} disabled={busy} onClick={() => setPending({ mode: "auto" })}>
                      <RefreshCw size={14} /> Look the lyrics up again
                    </button>
                    {capabilities?.transcription && goal.lyricsSource !== "whisper" && (
                      <button className={smallButton} disabled={busy} onClick={() => setPending({ mode: "transcribe" })}>
                        Wrong lyrics? Transcribe the audio instead
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {reprocess.error && <p className="text-red-600 text-sm">{reprocess.error.message}</p>}

        <div className="pt-4 border-t text-sm">
          {pending === "delete" ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>Delete this song, its lines and its recordings?</span>
              <button className={dangerButton} disabled={busy} onClick={() => remove.mutate(goal.id)}>
                Delete song
              </button>
              <button className={smallButton} onClick={() => setPending(null)}>Cancel</button>
            </div>
          ) : (
            <button className="inline-flex items-center gap-1 text-gray-500 hover:text-red-600" onClick={() => setPending("delete")}>
              <Trash2 size={14} /> Delete song
            </button>
          )}
          {remove.error && <p className="text-red-600 mt-2">{remove.error.message}</p>}
        </div>
      </main>
    </SongPlayerProvider>
  );
}
