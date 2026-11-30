"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/trpc/client";
import Link from "next/link";
import YtSongDetailsStep from "./YtSongDetailsStep";
import YtSongStanzasStep from "./YtSongStanzasStep";
import YtSongReviewStep from "./YtSongReviewStep";
import { Stanza } from "./types";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { extractVideoId } from "@/lib/youtube";
import { measureVideoLength } from "@/lib/videoLength";

type YtStanza = Stanza & { start: string; end: string };

const renumber = (list: YtStanza[]) =>
  list.map((s, i) => ({ ...s, title: s.title.replace(/^Stanza \d+/, `Stanza ${i + 1}`) || `Stanza ${i + 1}` }));

export default function NewYouTubeSongPage() {
  const router = useRouter();
  const utils = trpc.useUtils();
  const createGoal = trpc.goal.create.useMutation();
  const createSubtask = trpc.subtask.create.useMutation();

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [link, setLink] = useState("");
  const [lyrics, setLyrics] = useState("");
  const [stanzas, setStanzas] = useState<YtStanza[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Arriving from a song that could not be prepared automatically: keep its link.
  useEffect(() => {
    const prefilled = new URLSearchParams(window.location.search).get("link");
    if (prefilled) setLink(prefilled);
  }, []);

  // Step 1 -> 2: split pasted lyrics on blank lines into stanzas
  const handleLyricsSplit = useCallback(async () => {
    const parts = lyrics.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);

    // Ask YouTube for the title and length. If the length cannot be found, fall back to 30s clips.
    let info: { title: string | null; lengthSeconds: number | null } = { title: null, lengthSeconds: null };
    try {
      const res = await fetch(`/api/youtube-info?url=${encodeURIComponent(link)}`);
      if (res.ok) info = await res.json();
    } catch { /* keep defaults */ }
    // The server often cannot read the length; the player in this browser can.
    const videoId = extractVideoId(link);
    if (!info.lengthSeconds && videoId) info.lengthSeconds = await measureVideoLength(videoId);

    if (info.title && !title.trim()) setTitle(info.title);

    const fmt = (sec: number) => {
      const s = Math.max(0, Math.round(sec));
      return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };
    const slice = info.lengthSeconds && parts.length ? info.lengthSeconds / parts.length : 30;

    setStanzas(parts.map((text, i) => ({
      title: `Stanza ${i + 1}`,
      text,
      description: text,
      start: fmt(i * slice),
      end: fmt((i + 1) * slice),
    })));
    setStep(2);
  }, [lyrics, link, title]);

  const changeStanza = (idx: number, field: "title" | "text" | "start" | "end", value: string) =>
    setStanzas(prev => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));

  const addStanza = (idx: number) =>
    setStanzas(prev => {
      const next = [...prev];
      next.splice(idx + 1, 0, { title: "", text: "", description: "", start: "00:00", end: "00:30" });
      return renumber(next);
    });

  const deleteStanza = (idx: number) =>
    setStanzas(prev => (prev.length <= 1 ? prev : renumber(prev.filter((_, i) => i !== idx))));

  const moveStanza = (idx: number, dir: "up" | "down") =>
    setStanzas(prev => {
      const to = dir === "up" ? idx - 1 : idx + 1;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[to]] = [next[to], next[idx]];
      return renumber(next);
    });

  // Step 3: create the goal, then one subtask per stanza with its clip timing
  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const goal = await createGoal.mutateAsync({
        name: title,
        description: `YouTube: ${link}${description ? `\n${description}` : ""}`,
        type: "SONG_YOUTUBE",
        icon: "🎬",
        color: "#FF0000",
      });
      await Promise.all(
        stanzas.map((s, i) =>
          createSubtask.mutateAsync({
            goalId: goal.id,
            title: s.title,
            description: JSON.stringify({ text: s.text, start: s.start, end: s.end }),
            order: i,
          })
        )
      );
      utils.goal.list.invalidate();
      router.push(`/goals/${goal.id}`);
    } catch (e: unknown) {
      setError((e as Error).message || "Failed to create YouTube song.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="container mx-auto p-6 max-w-2xl">
      <Link href="/" className="text-blue-600 hover:underline mb-4 inline-block">
        ← Cancel
      </Link>
      <h1 className="text-3xl font-bold mb-8">New YouTube Song</h1>

      <div className="flex items-center justify-between mb-8">
        {[1, 2, 3].map(s => (
          <div key={s} className={`flex-1 h-2 mx-1 rounded-full ${s <= step ? "bg-blue-600" : "bg-gray-200"}`} />
        ))}
      </div>

      {step === 1 && (
        <YtSongDetailsStep
          title={title}
          description={description}
          link={link}
          lyrics={lyrics}
          onTitleChange={setTitle}
          onDescriptionChange={setDescription}
          onLinkChange={setLink}
          onLyricsChange={setLyrics}
          onSplit={handleLyricsSplit}
        />
      )}
      {step === 2 && (
        <YtSongStanzasStep
          stanzas={stanzas}
          onStanzaChange={changeStanza}
          onAddStanza={addStanza}
          onDeleteStanza={deleteStanza}
          onMoveStanza={moveStanza}
        />
      )}
      {step === 3 && (
        <YtSongReviewStep
          title={title}
          description={description}
          link={link}
          lyrics={lyrics}
          stanzas={stanzas}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit}
        />
      )}
      {error && <p className="text-red-600 mt-4">{error}</p>}

      <div className="flex justify-between mt-8">
        {step > 1 && (
          <button onClick={() => setStep(s => s - 1)} className="flex items-center gap-2 px-4 py-2 border rounded-lg hover:bg-gray-50">
            <ArrowLeft size={16} /> Back
          </button>
        )}
        {step === 2 && (
          <button onClick={() => setStep(3)} className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            Next <ArrowRight size={16} />
          </button>
        )}
      </div>
    </main>
  );
}
