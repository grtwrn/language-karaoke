"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/trpc/client";
import Link from "next/link";
import { Music, Save, ArrowLeft, Plus, Trash2, ChevronUp, ChevronDown } from "lucide-react";

interface Stanza {
  title: string;
  description: string;
}

export default function LearnSongPage() {
  const [step, setStep] = useState<number>(1);
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [lyrics, setLyrics] = useState<string>("");
  const [stanzas, setStanzas] = useState<Stanza[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const utils = trpc.useUtils();

  const createGoal = trpc.goal.create.useMutation();
  const createSubtask = trpc.subtask.create.useMutation();

  // Step 1: Song details
  const handleLyricsSplit = () => {
    // Split by double newlines, trim, ignore empty
    const rawStanzas = lyrics.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    setStanzas(rawStanzas.map((s, i) => ({ title: `Stanza ${i + 1}`, description: s })));
    setStep(2);
  };

  // Step 2: Edit stanzas
  const handleStanzaChange = (idx: number, field: "title" | "description", value: string) => {
    setStanzas(stanzas => stanzas.map((s, i) => i === idx ? { ...s, [field]: value } : s));
  };
  
  // Helper function to renumber stanzas
  const renumberStanzas = (stanzaList: Stanza[]) => {
    return stanzaList.map((s, i) => ({
      ...s,
      title: `Stanza ${i + 1}`
    }));
  };
  
  // Add new stanza handler
  const handleAddStanza = (idx: number) => {
    const newStanza = { title: `New Stanza`, description: "" };
    const newStanzas = [...stanzas];
    newStanzas.splice(idx + 1, 0, newStanza);
    setStanzas(renumberStanzas(newStanzas));
  };
  
  // Delete stanza handler
  const handleDeleteStanza = (idx: number) => {
    if (stanzas.length > 1) {
      const newStanzas = stanzas.filter((_, i) => i !== idx);
      setStanzas(renumberStanzas(newStanzas));
    }
  };
  
  // Move stanza handler
  const handleMoveStanza = (fromIdx: number, direction: 'up' | 'down') => {
    const toIdx = direction === 'up' ? fromIdx - 1 : fromIdx + 1;
    if (toIdx < 0 || toIdx >= stanzas.length) return;
    
    const newStanzas = [...stanzas];
    [newStanzas[fromIdx], newStanzas[toIdx]] = [newStanzas[toIdx], newStanzas[fromIdx]];
    setStanzas(renumberStanzas(newStanzas));
  };

  // Step 3: Submit
  const handleSubmit = async () => {
    try {
      setIsSubmitting(true);
      setError(null);
      // 1. Create the goal
      const goal = await createGoal.mutateAsync({
        name: title,
        description,
        type: "SONG",
        icon: "🎵",
        color: "#EF476F",
      });
      await Promise.all(
        stanzas.map((s, i) =>
          createSubtask.mutateAsync({
            goalId: goal.id,
            title: s.title,
            description: s.description,
            order: i,
          })
        )
      );
      setGoalId(goal.id);
      utils.goal.list.invalidate();
      router.push(`/goals/${goal.id}`);
    } catch (error: unknown) {
      const err = error as Error;
      setError(err.message || "Failed to create song goal.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="container mx-auto max-w-2xl p-6">
      <Link href="/goals/language" className="text-blue-600 hover:underline mb-4 inline-block">
        <ArrowLeft size={16} className="inline mr-1" /> Back to Language Goals
      </Link>
      <h1 className="text-3xl font-bold mb-6 flex items-center gap-2">
        <Music size={32} className="text-yellow-500" /> Learn a Song
      </h1>
      {step === 1 && (
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-1">Song Title</label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg"
              placeholder="e.g., La Vie en Rose"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Description (optional)</label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg"
              placeholder="e.g., Learn all stanzas in French"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Paste Song Lyrics</label>
            <textarea
              value={lyrics}
              onChange={e => setLyrics(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg"
              rows={8}
              placeholder={"Paste the full lyrics here. Use blank lines to separate stanzas."}
            />
          </div>
          <button
            onClick={handleLyricsSplit}
            disabled={!title || !lyrics}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next: Review Stanzas
          </button>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-6">
          <h2 className="text-xl font-semibold mb-2">Review & Edit Stanzas</h2>
          <p className="text-sm text-gray-600 mb-4">
            Rearrange, add, or remove stanzas as needed.
          </p>
          <div className="space-y-4">
            {stanzas.map((s, i) => (
              <div key={i} className="p-4 border rounded-lg bg-yellow-50">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <input
                    type="text"
                    value={s.title}
                    onChange={e => handleStanzaChange(i, "title", e.target.value)}
                    className="px-2 py-1 border rounded font-semibold flex-shrink-0 w-32"
                  />
                  <div className="flex gap-0.5 bg-yellow-100 p-1 rounded-lg">
                    <button
                      onClick={() => handleMoveStanza(i, 'up')}
                      disabled={i === 0}
                      className="p-1 text-gray-600 hover:text-gray-800 hover:bg-yellow-200 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Move up"
                    >
                      <ChevronUp size={16} />
                    </button>
                    <button
                      onClick={() => handleMoveStanza(i, 'down')}
                      disabled={i === stanzas.length - 1}
                      className="p-1 text-gray-600 hover:text-gray-800 hover:bg-yellow-200 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Move down"
                    >
                      <ChevronDown size={16} />
                    </button>
                    <button
                      onClick={() => handleDeleteStanza(i)}
                      disabled={stanzas.length === 1}
                      className="p-1 text-red-600 hover:text-red-800 hover:bg-red-100 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Delete stanza"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <textarea
                  value={s.description}
                  onChange={e => handleStanzaChange(i, "description", e.target.value)}
                  className="w-full px-2 py-1 border rounded"
                  rows={3}
                />
                <button
                  onClick={() => handleAddStanza(i)}
                  className="mt-2 w-full p-2 border border-dashed border-gray-400 rounded-lg text-gray-600 hover:text-gray-800 hover:border-gray-600 flex items-center justify-center gap-1"
                >
                  <Plus size={16} />
                  Add stanza below
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-4">
            <button
              onClick={() => setStep(1)}
              className="px-4 py-2 border rounded-lg hover:bg-gray-50"
            >
              Back
            </button>
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save size={16} />
              {isSubmitting ? "Creating..." : "Create Song Goal"}
            </button>
          </div>
          {error && <p className="text-red-600 mt-2">{error}</p>}
        </div>
      )}
      {step === 3 && goalId && (
        <div className="space-y-6 text-center">
          <h2 className="text-2xl font-bold text-green-700 flex items-center justify-center gap-2">
            <Music size={28} className="text-yellow-500" /> Song Goal Created!
          </h2>
          <p className="text-lg">Your song goal and stanzas have been added to your Language portfolio.</p>
          <Link
            href={`/goals/${goalId}`}
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold text-lg shadow-md"
          >
            View Song Goal
          </Link>
        </div>
      )}
    </main>
  );
}