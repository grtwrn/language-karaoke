"use client";
import { useRef, useState, useEffect } from "react";
import { trpc } from "@/trpc/client";
import { useSession } from "next-auth/react";

export function AudioRecorder({ subtaskId }: { subtaskId: string }) {
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const createRecording = trpc.recording.create.useMutation();
  const { data: session } = useSession();

  const userId = session?.user?.id ?? "";

  // Fetch existing recording
  const { data: existingRecording, refetch } = trpc.recording.getBySubtask.useQuery({ subtaskId });

  useEffect(() => {
    if (existingRecording?.url) setAudioUrl(existingRecording.url);
  }, [existingRecording]);

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorderRef.current = new MediaRecorder(stream);
    audioChunks.current = [];
    mediaRecorderRef.current.ondataavailable = (event) => {
      audioChunks.current.push(event.data);
    };
    mediaRecorderRef.current.onstop = async () => {
      const audioBlob = new Blob(audioChunks.current, { type: "audio/webm" });
      // Upload to server
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");
      formData.append("subtaskId", subtaskId);
      formData.append("userId", userId);
      const res = await fetch("/api/upload-recording", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        alert("Failed to upload recording.");
        return;
      }

      let url;
      try {
        ({ url } = await res.json());
      } catch {
        alert("Failed to parse server response.");
        return;
      }
      setAudioUrl(url);

      // Save to DB
      await createRecording.mutateAsync({ subtaskId, url });
      refetch();
    };
    mediaRecorderRef.current.start();
    setRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  return (
    <div className="flex flex-col items-start gap-2 mt-2">
      <div>
        {!recording ? (
          <button
            onClick={startRecording}
            className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700"
          >
            🎤 {existingRecording ? "Re-record" : "Start Recording"}
          </button>
        ) : (
          <button
            onClick={stopRecording}
            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700"
          >
            ⏹️ Stop Recording
          </button>
        )}
      </div>
      {audioUrl && (
        <div className="flex flex-col gap-1">
          <audio controls src={audioUrl} className="mt-2" />
          {existingRecording && (
            <span className="text-xs text-gray-500">
              Last recorded: {new Date(existingRecording.createdAt).toLocaleString()}
            </span>
          )}
        </div>
      )}
    </div>
  );
} 