import React from "react";

interface YtSongDetailsStepProps {
  title: string;
  description: string;
  link: string;
  lyrics: string;
  onTitleChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onLinkChange: (v: string) => void;
  onLyricsChange: (v: string) => void;
  onSplit: () => void;
}

const YtSongDetailsStep: React.FC<YtSongDetailsStepProps> = ({
  title,
  description,
  link,
  lyrics,
  onTitleChange,
  onDescriptionChange,
  onLinkChange,
  onLyricsChange,
  onSplit,
}) => (
  <div>
    <h2 className="text-xl font-semibold mb-4">YouTube Song Details</h2>
    <label className="block text-sm font-medium mb-1">Title</label>
    <input type="text" value={title} onChange={e => onTitleChange(e.target.value)} className="w-full px-2 py-1 border rounded mb-2" />
    <label className="block text-sm font-medium mb-1">Description</label>
    <textarea value={description} onChange={e => onDescriptionChange(e.target.value)} className="w-full px-2 py-1 border rounded mb-2" rows={3} />
    <label className="block text-sm font-medium mb-1">YouTube Link</label>
    <input type="text" value={link} onChange={e => onLinkChange(e.target.value)} className="w-full px-2 py-1 border rounded mb-2" />
    <label className="block text-sm font-medium mb-1">Lyrics</label>
    <textarea value={lyrics} onChange={e => onLyricsChange(e.target.value)} className="w-full px-2 py-1 border rounded mb-2" rows={10} />
    <button onClick={onSplit} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 mt-2">Split Lyrics into Stanzas</button>
  </div>
);

export default YtSongDetailsStep;
