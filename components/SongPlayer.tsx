"use client";

// One YouTube player per song page. Each stanza's buttons drive this player
// instead of opening a small player of their own.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import YouTube from "react-youtube";
import { Pause, Play, RotateCcw } from "lucide-react";

interface Clip {
  id: string;
  start: number;
  end: number;
}

interface PlayerHandle {
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  loadVideoById(options: { videoId: string; startSeconds: number }): void;
}

interface SongPlayer {
  videoId: string | null;
  ready: boolean;
  activeId: string | null;
  playing: boolean;
  /** True when the last attempt to play never got going, usually because the browser blocked it. */
  stalled: boolean;
  /** Plays the clip: carries on where it was paused, otherwise from the clip's start. */
  play(clip: Clip): void;
  /** Plays the clip from its start. */
  restart(clip: Clip): void;
  pause(): void;
  onReady(player: PlayerHandle): void;
  onStateChange(state: number): void;
}

const UNSTARTED = -1;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const CUED = 5;
// After a seek the player reports its old position for a moment. Ignore it.
const SETTLE_MS = 700;
// How long a video may take to get going before the attempt counts as failed.
const START_TIMEOUT_MS = 6000;

const notStarted = (state: number) => state === UNSTARTED || state === CUED;

const SongPlayerContext = createContext<SongPlayer | null>(null);

/** The song's player, or null outside a song page. */
export const useSongPlayer = () => useContext(SongPlayerContext);

export function SongPlayerProvider({ videoId, children }: { videoId: string | null; children: ReactNode }) {
  const playerRef = useRef<PlayerHandle | null>(null);
  const clipRef = useRef<Clip | null>(null);
  const startedAt = useRef(0);
  const [ready, setReady] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [stalled, setStalled] = useState(false);

  // Stop at the end of the clip, and notice a video that never started.
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const player = playerRef.current;
      const clip = clipRef.current;
      const waited = Date.now() - startedAt.current;
      if (!player || !clip || waited < SETTLE_MS) return;
      if (notStarted(player.getPlayerState())) {
        if (waited > START_TIMEOUT_MS) {
          setPlaying(false);
          setStalled(true);
        }
        return;
      }
      if (player.getCurrentTime() >= clip.end) {
        player.pauseVideo();
        setPlaying(false);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [playing]);

  const start = useCallback(
    (clip: Clip, fromStart: boolean) => {
      const player = playerRef.current;
      if (!player || !videoId) return;
      const now = player.getCurrentTime();
      const pausedInside = clipRef.current?.id === clip.id && now >= clip.start - 0.5 && now < clip.end - 0.2;
      clipRef.current = clip;
      startedAt.current = Date.now();
      if (notStarted(player.getPlayerState())) {
        // A video that has not played yet must be started with one command.
        // Seeking and then playing can leave it stuck on a black frame.
        player.loadVideoById({ videoId, startSeconds: clip.start });
      } else {
        if (fromStart || !pausedInside) player.seekTo(clip.start, true);
        player.playVideo();
      }
      setActiveId(clip.id);
      setPlaying(true);
      setStalled(false);
    },
    [videoId],
  );

  const value = useMemo<SongPlayer>(
    () => ({
      videoId,
      ready,
      activeId,
      playing,
      stalled,
      play: (clip) => start(clip, false),
      restart: (clip) => start(clip, true),
      pause: () => {
        playerRef.current?.pauseVideo();
        setPlaying(false);
      },
      onReady: (player) => {
        playerRef.current = player;
        setReady(true);
      },
      onStateChange: (state) => {
        if (state === PAUSED || state === ENDED) {
          setPlaying(false);
          return;
        }
        const clip = clipRef.current;
        const player = playerRef.current;
        if (state === PLAYING) setStalled(false);
        if (state !== PLAYING || !clip || !player || Date.now() - startedAt.current < SETTLE_MS) return;
        // Play was pressed on the video itself. Inside the clip that resumes the
        // clip; anywhere else the viewer wants the video, so let it run on.
        const now = player.getCurrentTime();
        if (now >= clip.start - 0.5 && now < clip.end - 0.2) {
          setPlaying(true);
        } else {
          clipRef.current = null;
          setActiveId(null);
          setPlaying(false);
        }
      },
    }),
    [videoId, ready, activeId, playing, stalled, start],
  );

  return <SongPlayerContext.Provider value={value}>{children}</SongPlayerContext.Provider>;
}

/** The song's video. Clips play here. */
export function SongVideo() {
  const player = useContext(SongPlayerContext);
  if (!player?.videoId) return null;
  return (
    <YouTube
      videoId={player.videoId}
      title="YouTube video player"
      className="aspect-video w-full"
      iframeClassName="w-full h-full rounded-lg"
      opts={{ width: "100%", height: "100%", playerVars: { rel: 0, playsinline: 1 } }}
      onReady={(event: { target: PlayerHandle }) => player.onReady(event.target)}
      onStateChange={(event: { data: number }) => player.onStateChange(event.data)}
    />
  );
}

/** Play, pause and restart for one clip of the song's video. */
export function ClipControls({ id, start, end }: Clip) {
  const player = useContext(SongPlayerContext);
  if (!player?.videoId) return null;
  const playing = player.activeId === id && player.playing;
  const button =
    "inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={!player.ready}
        onClick={() => (playing ? player.pause() : player.play({ id, start, end }))}
        className={`${button} bg-red-600 text-white hover:bg-red-700`}
      >
        {playing ? <Pause size={18} /> : <Play size={18} />}
        {playing ? "Pause" : "Play"}
      </button>
      <button
        type="button"
        disabled={!player.ready}
        onClick={() => player.restart({ id, start, end })}
        className={`${button} border bg-white text-gray-800 hover:bg-gray-50`}
      >
        <RotateCcw size={18} />
        Restart
      </button>
      {player.stalled && player.activeId === id && (
        <p className="basis-full text-sm text-amber-700" role="status">
          The video did not start. Press play on the video at the top of the page once, then try again.
        </p>
      )}
    </div>
  );
}
