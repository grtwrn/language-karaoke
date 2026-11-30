"use client";

// The example song, for anyone: the video, and every line with its
// pronunciation and its own play buttons. Nothing here can be changed or saved.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { trpc } from "@/trpc/client";
import { SongPlayerProvider, SongVideo, ClipControls } from "@/components/SongPlayer";
import { LyricText, useReadingsToggle } from "@/components/LyricText";
import { LineStepper, ViewToggle, useLinesView } from "@/components/LineStepper";

export function ExampleSong() {
  const [showReadings, toggleReadings] = useReadingsToggle();
  const [view, toggleView] = useLinesView();
  const [current, setCurrent] = useState(0);
  const { data: song, isLoading, error } = trpc.goal.example.useQuery(undefined, {
    // The example is built the first time anyone opens it; wait for it.
    refetchInterval: (query) => (query.state.data?.status === "PROCESSING" ? 2000 : false),
  });

  if (isLoading) return <p className="text-gray-500">Loading the example…</p>;
  if (error || !song || song.status === "FAILED") {
    return <p className="text-gray-500">The example song is not available right now. Please try again in a few minutes.</p>;
  }

  const hasReadings = song.lines.some((line) => line.reading);
  const stepping = view === "one" && song.lines.length > 1;
  const currentIndex = Math.min(current, song.lines.length - 1);

  return (
    <SongPlayerProvider videoId={song.videoId}>
      <section className="space-y-6">
        <h2 className="text-2xl font-bold">{song.name}</h2>
        <SongVideo />

        {song.status === "PROCESSING" ? (
          <p className="flex items-center gap-2 text-blue-700" role="status">
            <Loader2 size={18} className="animate-spin" /> Preparing the example…
          </p>
        ) : (
          <div className="bg-white shadow-md rounded-lg p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-lg font-semibold text-gray-800">Lines</h3>
              <div className="flex flex-wrap items-center gap-2">
                {song.lines.length > 1 && <ViewToggle view={view} onToggle={toggleView} />}
                {hasReadings && (
                  <button
                    type="button"
                    onClick={toggleReadings}
                    aria-pressed={showReadings}
                    className="px-2 py-1 text-sm rounded border text-gray-600 hover:bg-gray-50"
                  >
                    {showReadings ? "Hide pronunciation" : "Show pronunciation"}
                  </button>
                )}
              </div>
            </div>
            {hasReadings && !showReadings && <p className="text-sm text-gray-500 mb-4">Pronunciation is hidden. Tap or point at a character or word to peek at it, or press the eye button on a line to show all of it.</p>}
            {stepping && <LineStepper index={currentIndex} count={song.lines.length} onChange={setCurrent} noun="Line" />}
            {/* One at a time, the other lines stay on the page but out of sight, so each keeps its state. */}
            <ol className={stepping ? "" : "space-y-2"}>
              {song.lines.map((line, i) => (
                <li
                  key={line.id}
                  className={`p-4 border rounded-lg bg-gray-50 border-gray-200 ${stepping && i !== currentIndex ? "hidden" : ""}`}
                >
                  <LyricText
                    text={line.text}
                    lines={line.reading}
                    show={showReadings}
                    controls={line.end > line.start ? <ClipControls id={line.id} start={line.start} end={line.end} /> : undefined}
                  />
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </SongPlayerProvider>
  );
}
