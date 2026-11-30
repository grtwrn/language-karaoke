"use client";

import { useEffect, useState } from "react";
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
  /** Pronunciation guide for each line of `text`; leave out to show the words alone. */
  lines?: Segment[][] | null;
  done?: boolean;
}

/** Lyrics in large type, with each character's or word's pronunciation directly under it. */
export function LyricText({ text, lines, done }: LyricTextProps) {
  const type = `text-2xl sm:text-3xl ${done ? "line-through text-gray-400" : "text-gray-900"}`;
  if (!lines) return <p className={`${type} leading-snug whitespace-pre-wrap`}>{text}</p>;
  return (
    <div className={`${type} space-y-2`}>
      {lines.map((line, i) => (
        <p key={i} className="leading-tight min-h-[1em]">
          {line.map(([piece, reading], j) =>
            reading ? (
              // A two-row column keeps the reading centred under its own piece, however wide either is.
              <span key={j} className="inline-flex flex-col items-center px-[0.06em]">
                <span>{piece}</span>
                <span className="text-[0.5em] leading-snug font-normal text-gray-500 no-underline">{reading}</span>
              </span>
            ) : (
              <span key={j} className="whitespace-pre-wrap">{piece}</span>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
