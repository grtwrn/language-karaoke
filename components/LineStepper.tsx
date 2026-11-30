"use client";

// Practising one line at a time: the switch between that and the full list,
// and the Previous / Next row that moves through the lines.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSongPlayer } from "@/components/SongPlayer";

export type LinesView = "one" | "all";

const VIEW_KEY = "karaoke.linesView";

/** Whether lines are shown one at a time (the default) or all in a list; remembered per browser. */
export function useLinesView(): [view: LinesView, toggle: () => void] {
  const [view, setView] = useState<LinesView>("one");
  useEffect(() => {
    try {
      if (window.localStorage.getItem(VIEW_KEY) === "all") setView("all");
    } catch {
      // storage unavailable: keep the default
    }
  }, []);
  const toggle = () => {
    const next = view === "one" ? "all" : "one";
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // not remembered, still applied
    }
  };
  return [view, toggle];
}

/** The button that switches between one line at a time and the full list. */
export function ViewToggle({ view, onToggle }: { view: LinesView; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="px-2 py-1 text-sm rounded border text-gray-600 hover:bg-gray-50">
      {view === "one" ? "Show all" : "One at a time"}
    </button>
  );
}

interface LineStepperProps {
  /** Position of the line on show, from 0. */
  index: number;
  count: number;
  onChange: (index: number) => void;
  /** What one item is called: "Line", "Stanza". */
  noun: string;
}

/** Previous and Next, with the position between them. The left and right arrow keys do the same. */
export function LineStepper({ index, count, onChange, noun }: LineStepperProps) {
  const player = useSongPlayer();
  const go = (to: number) => {
    if (to < 0 || to >= count || to === index) return;
    // The clip of the line being left should not keep playing under the next one.
    if (player?.playing) player.pause();
    onChange(to);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      // Arrow keys belong to whatever is being typed in.
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (event.key === "ArrowRight") go(index + 1);
      if (event.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const button = "inline-flex items-center gap-1 px-4 py-2 rounded-lg font-semibold disabled:opacity-40 disabled:cursor-not-allowed";
  return (
    <div className="flex items-center justify-between gap-2 mb-3">
      <button
        type="button"
        onClick={() => go(index - 1)}
        disabled={index <= 0}
        className={`${button} border bg-white text-gray-800 hover:bg-gray-50`}
      >
        <ChevronLeft size={18} aria-hidden /> Previous
      </button>
      <span className="text-sm font-medium text-gray-600 whitespace-nowrap" aria-live="polite">
        <span className="sr-only sm:not-sr-only">{noun} </span>
        {index + 1} of {count}
      </span>
      <button
        type="button"
        onClick={() => go(index + 1)}
        disabled={index >= count - 1}
        className={`${button} bg-blue-600 text-white hover:bg-blue-700`}
      >
        Next <ChevronRight size={18} aria-hidden />
      </button>
    </div>
  );
}
