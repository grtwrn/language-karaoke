import React from "react";
import { Stanza } from "./types";

interface YtSongReviewStepProps {
  title: string;
  description: string;
  link: string;
  lyrics: string;
  stanzas: (Stanza & { start: string; end: string })[];
  isSubmitting: boolean;
  onSubmit: () => void;
}

const YtSongReviewStep: React.FC<YtSongReviewStepProps> = ({
  title,
  description,
  link,
  lyrics,
  stanzas,
  isSubmitting,
  onSubmit,
}) => (
  <div>
    <h2 className="text-xl font-semibold mb-4">Review</h2>
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-1">Goal Name</label>
        <p className="w-full px-2 py-1 border rounded mb-2">{title}</p>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Description</label>
        <p className="w-full px-2 py-1 border rounded mb-2">{description}</p>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">YouTube Link</label>
        <p className="w-full px-2 py-1 border rounded mb-2">{link}</p>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Lyrics</label>
        <p className="w-full px-2 py-1 border rounded mb-2">{lyrics}</p>
      </div>
      <div>
        <label className="block text-sm font-medium mb-1">Stanzas</label>
        <ul className="list-disc pl-4">
          {stanzas.map((s, i) => (
            <li key={i}>{s.text}</li>
          ))}
        </ul>
      </div>
    </div>
    <button
      onClick={onSubmit}
      disabled={isSubmitting}
      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed mt-4"
    >
      {isSubmitting ? "Creating..." : "Create Song Goal"}
    </button>
  </div>
);

export default YtSongReviewStep;
