"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { Segment } from "@/lib/lyrics/readings";

const READINGS_KEY = "karaoke.showReadings";

/** Whether the pronunciation guide is shown. It can be hidden to practise without it; remembered per browser. */
export function useReadingsToggle(): [show: boolean, toggle: () => void] {
  const [show, setShow] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(READINGS_KEY) === "off") setShow(false);
    } catch {
      // storage unavailable: keep the default
    }
  }, []);
  const toggle = () => {
    const next = !show;
    setShow(next);
    try {
      window.localStorage.setItem(READINGS_KEY, next ? "on" : "off");
    } catch {
      // not remembered, still applied
    }
  };
  return [show, toggle];
}

interface LyricTextProps {
  text: string;
  /** Pronunciation guide for each line of `text`; leave out for lyrics that need none. */
  lines?: Segment[][] | null;
  /** The page-wide setting: whether pronunciation is shown. Each lyric can also be switched on its own. */
  show?: boolean;
  done?: boolean;
  /** This lyric's buttons (play, restart). The pronunciation switch joins their row. */
  controls?: ReactNode;
}

/**
 * Lyrics in large type, with each character's or word's pronunciation directly under it.
 *
 * When pronunciation is hidden it keeps its place, so nothing moves when it comes back.
 * It comes back three ways: for one piece while the pointer is over it, for one piece
 * when it is clicked or tapped, and for the whole lyric with the eye button.
 */
export function LyricText({ text, lines, show = true, done, controls }: LyricTextProps) {
  // This lyric's own setting. It lasts until the page-wide setting is changed.
  const [own, setOwn] = useState<boolean | null>(null);
  // Pieces revealed one at a time while the rest stays hidden.
  const [peeked, setPeeked] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    setOwn(null);
    setPeeked(new Set());
  }, [show]);

  const shown = own ?? show;
  const togglePeek = (key: string) =>
    setPeeked((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const toggleOwn = () => {
    setOwn(!shown);
    setPeeked(new Set());
  };

  const type = `text-2xl sm:text-3xl ${done ? "line-through text-gray-400" : "text-gray-900"}`;
  return (
    <div className="space-y-4">
      {lines ? (
        <div className={`${type} space-y-2`}>
          {lines.map((line, i) => (
            <p key={i} className="leading-tight min-h-[1em]">
              {line.map(([piece, reading], j) => {
                if (!reading) return <span key={j} className="whitespace-pre-wrap">{piece}</span>;
                const key = `${i}:${j}`;
                const visible = shown || peeked.has(key);
                return (
                  // A two-row column keeps the reading centred under its own piece, however wide either is.
                  <span
                    key={j}
                    className={`inline-flex flex-col items-center px-[0.06em] ${shown ? "" : "peekable cursor-pointer"}`}
                    onClick={shown ? undefined : () => togglePeek(key)}
                  >
                    <span>{piece}</span>
                    <span
                      className={`text-[0.5em] leading-snug font-normal text-gray-500 no-underline ${visible ? "" : "reading-hidden"}`}
                    >
                      {reading}
                    </span>
                  </span>
                );
              })}
            </p>
          ))}
        </div>
      ) : (
        <p className={`${type} leading-snug whitespace-pre-wrap`}>{text}</p>
      )}
      {(controls || lines) && (
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          {lines && (
            <button
              type="button"
              onClick={toggleOwn}
              title={shown ? "Hide pronunciation here" : "Show pronunciation here"}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border bg-white text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              {/* The words are always there for screen readers; small screens show the icon alone. */}
              <span className="sr-only sm:not-sr-only">{shown ? "Hide pronunciation" : "Show pronunciation"}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
