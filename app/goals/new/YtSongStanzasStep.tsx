import React from "react";
import { Stanza } from "./types";

interface YtSongStanzasStepProps {
  stanzas: (Stanza & { start: string; end: string })[];
  onStanzaChange: (idx: number, field: "title" | "text" | "start" | "end", value: string) => void;
  onAddStanza: (idx: number) => void;
  onDeleteStanza: (idx: number) => void;
  onMoveStanza: (fromIdx: number, direction: 'up' | 'down') => void;
}

const YtSongStanzasStep: React.FC<YtSongStanzasStepProps> = ({ stanzas, onStanzaChange, onAddStanza, onDeleteStanza, onMoveStanza }) => (
  <div>
    <h2 className="text-xl font-semibold mb-4">Stanzas & Timestamps</h2>
    {stanzas.map((s, i) => (
      <div key={i} className="space-y-2 border p-2 rounded mb-2">
        <label className="block text-sm font-medium mb-1">Stanza {i + 1} Title</label>
        <input
          type="text"
          value={s.title}
          onChange={e => onStanzaChange(i, "title", e.target.value)}
          className="w-full px-2 py-1 border rounded mb-1"
        />
        <label className="block text-sm font-medium mb-1">Lyrics/Text</label>
        <textarea
          value={s.text}
          onChange={e => onStanzaChange(i, "text", e.target.value)}
          className="w-full px-2 py-1 border rounded mb-1"
          rows={3}
        />
        <div className="flex gap-2 mt-1">
          <input
            type="text"
            value={s.start}
            onChange={e => onStanzaChange(i, "start", e.target.value)}
            className="w-1/2 px-2 py-1 border rounded"
            placeholder="Start (mm:ss or seconds)"
          />
          <input
            type="text"
            value={s.end}
            onChange={e => onStanzaChange(i, "end", e.target.value)}
            className="w-1/2 px-2 py-1 border rounded"
            placeholder="End (mm:ss or seconds)"
          />
        </div>
        <div className="flex gap-2 mt-1">
          <button onClick={() => onAddStanza(i)} className="px-2 py-1 border rounded">Add Below</button>
          <button onClick={() => onDeleteStanza(i)} className="px-2 py-1 border rounded">Delete</button>
          <button onClick={() => onMoveStanza(i, 'up')} className="px-2 py-1 border rounded">Up</button>
          <button onClick={() => onMoveStanza(i, 'down')} className="px-2 py-1 border rounded">Down</button>
        </div>
      </div>
    ))}
  </div>
);

export default YtSongStanzasStep;
