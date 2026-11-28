import { useRef, useState } from "react";
import YouTube from "react-youtube";

interface YouTubeSnippetPlayerProps {
  videoId: string;
  start: number;
  end: number;
}

interface YouTubePlayer {
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  getCurrentTime: () => number;
}

export function YouTubeSnippetPlayer({ videoId, start, end }: YouTubeSnippetPlayerProps) {
  const [playing, setPlaying] = useState(false);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const [showPlayer, setShowPlayer] = useState(false);

  const onReady = (event: { target: YouTubePlayer }) => {
    playerRef.current = event.target;
  };

  const onPlaySnippet = () => {
    setShowPlayer(true);
    setPlaying(true);
    setTimeout(() => {
      if (playerRef.current) {
        playerRef.current.seekTo(start, true);
        playerRef.current.playVideo();
      }
    }, 300);
  };

  const onStateChange = (event: { data: number }) => {
    if (event.data === 1 && playerRef.current) {
      // Playing
      const check = () => {
        if (!playerRef.current) return;
        const current = playerRef.current.getCurrentTime();
        if (current >= end) {
          // Instead of hiding, jump back to start and pause
          playerRef.current.seekTo(start, true);
          playerRef.current.pauseVideo();
          setPlaying(false);
        } else if (playing) {
          setTimeout(check, 200);
        }
      };
      check();
    }
  };

  return (
    <div>
      <button
        onClick={onPlaySnippet}
        className="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600"
      >
        ▶️ Play Snippet
      </button>
      {showPlayer && (
        <div className="mt-2">
          <YouTube
            videoId={videoId}
            opts={{
              height: "200",
              width: "320",
              playerVars: {
                autoplay: 1,
                start: Math.floor(start),
                end: Math.ceil(end),
                controls: 1,
                modestbranding: 1,
                rel: 0,
              },
            }}
            onReady={onReady}
            onStateChange={onStateChange}
          />
        </div>
      )}
    </div>
  );
} 