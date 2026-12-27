import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";

// How videos in a chat play, on this computer: a speed or captions picked on one
// stay for the next.
export const VIDEO_SPEEDS = [1, 1.25, 1.5, 2] as const;

export interface VideoPlayerStore {
  speed: number;
  captions: boolean;
}

const KEY = "lpm:video-player:v1";
const USUAL: VideoPlayerStore = { speed: 1, captions: false };

function parse(value: unknown): VideoPlayerStore | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { speed, captions } = value as Partial<Record<keyof VideoPlayerStore, unknown>>;
  return { speed: VIDEO_SPEEDS.find((s) => s === speed) ?? USUAL.speed, captions: captions === true };
}

export const useVideoPlayerStore = create<VideoPlayerStore>(() => readLocalJson(KEY, parse, USUAL));

function pick(change: Partial<VideoPlayerStore>): void {
  useVideoPlayerStore.setState(change);
  writeLocalJson(KEY, useVideoPlayerStore.getState());
}

/** On to the next speed, and from the fastest back to the usual one. */
export function nextVideoSpeed(): void {
  const at = VIDEO_SPEEDS.findIndex((s) => s === useVideoPlayerStore.getState().speed);
  pick({ speed: VIDEO_SPEEDS[(at + 1) % VIDEO_SPEEDS.length] });
}

export const toggleVideoCaptions = (): void => pick({ captions: !useVideoPlayerStore.getState().captions });
