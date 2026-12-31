import { useEffect } from "react";
import { pickVideoCaptions, pickVideoSpeed, useVideoPlayerStore } from "../store/videoPlayer";

/** Keeps a video with the browser's own controls at the speed and captions last
 *  picked, and what's picked on it for the next one. */
export function useVideoHabits(video: HTMLVideoElement | null): void {
  useEffect(() => {
    if (!video) return;
    const { speed } = useVideoPlayerStore.getState();
    const tracks = video.textTracks;
    const start = () => {
      video.playbackRate = speed;
    };
    const rated = () => {
      if (video.readyState > 0) pickVideoSpeed(video.playbackRate);
    };
    const shown = () => {
      if (tracks.length > 0) pickVideoCaptions([...tracks].some((t) => t.mode === "showing"));
    };
    if (video.readyState > 0) start();
    video.addEventListener("loadedmetadata", start);
    video.addEventListener("ratechange", rated);
    tracks?.addEventListener("change", shown);
    return () => {
      video.removeEventListener("loadedmetadata", start);
      video.removeEventListener("ratechange", rated);
      tracks?.removeEventListener("change", shown);
    };
  }, [video]);
}
