// Asks the YouTube player, in the visitor's browser, how long a video is.
//
// The server cannot always find this out itself: YouTube does not include the
// length in the pages it serves to hosting providers. The length matters
// because it is how a lyrics entry is checked against the video.

interface Player {
  getDuration(): number;
  destroy(): void;
}
interface PlayerApi {
  Player: new (
    element: HTMLElement,
    options: { videoId: string; width: number; height: number; events: { onReady: () => void; onError: () => void } },
  ) => Player;
}
type YouTubeWindow = Window & { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void };

const API_SRC = "https://www.youtube.com/iframe_api";
let apiLoading: Promise<PlayerApi> | null = null;

function loadApi(): Promise<PlayerApi> {
  const w = window as YouTubeWindow;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  apiLoading ??= new Promise<PlayerApi>((resolve, reject) => {
    const previous = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (w.YT?.Player) resolve(w.YT);
    };
    // Another player on the page may already have requested the script.
    if (!document.querySelector(`script[src^="${API_SRC}"]`)) {
      const script = document.createElement("script");
      script.src = API_SRC;
      script.onerror = () => {
        apiLoading = null;
        reject(new Error("The YouTube player could not be loaded."));
      };
      document.head.appendChild(script);
    }
  });
  return apiLoading;
}

/** Length of the video in seconds, or null if the player cannot say within the time limit. */
export function measureVideoLength(videoId: string, timeoutMs = 8000): Promise<number | null> {
  return new Promise((resolve) => {
    const holder = document.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText = "position:fixed;left:-9999px;top:0;width:200px;height:113px;opacity:0;pointer-events:none";
    let player: Player | null = null;
    let settled = false;

    const finish = (seconds: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        player?.destroy();
      } catch {
        // already gone
      }
      holder.remove();
      resolve(seconds);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);

    loadApi()
      .then((api) => {
        if (settled) return;
        const mount = document.createElement("div");
        holder.appendChild(mount);
        document.body.appendChild(holder);
        player = new api.Player(mount, {
          videoId,
          width: 200,
          height: 113,
          events: {
            onReady: () => {
              // Usually known at once; occasionally a moment after the player is ready.
              const check = () => {
                if (settled) return;
                const seconds = player?.getDuration() ?? 0;
                if (seconds > 0) finish(seconds);
                else setTimeout(check, 150);
              };
              check();
            },
            onError: () => finish(null),
          },
        });
      })
      .catch(() => finish(null));
  });
}
