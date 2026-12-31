import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "../localJson";

// How videos in a chat and in the Gallery play, on this computer: a speed or
// captions picked on one stay for the next.
export const VIDEO_SPEEDS = [1, 1.25, 1.5, 1.75, 2] as const;

export interface VideoPlayerStore {
  speed: number;
  /** Absent until it's picked: the Gallery then shows them and a chat doesn't. */
  captions?: boolean;
}

const KEY = "lpm:video-player:v1";
const USUAL: VideoPlayerStore = { speed: 1 };

const known = (speed: unknown) => VIDEO_SPEEDS.find((s) => s === speed);

function parse(value: unknown): VideoPlayerStore | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { speed, captions } = value as Partial<Record<keyof VideoPlayerStore, unknown>>;
  return { speed: known(speed) ?? USUAL.speed, ...(typeof captions === "boolean" ? { captions } : {}) };
}

export const useVideoPlayerStore = create<VideoPlayerStore>(() => readLocalJson(KEY, parse, USUAL));

function pick(change: Partial<VideoPlayerStore>): void {
  useVideoPlayerStore.setState(change);
  writeLocalJson(KEY, useVideoPlayerStore.getState());
}

/** Keeps `speed` for the next video too, when it's one lpm offers. */
export function pickVideoSpeed(speed: number): void {
  const offered = known(speed);
  if (offered && offered !== useVideoPlayerStore.getState().speed) pick({ speed: offered });
}

export function pickVideoCaptions(captions: boolean): void {
  if (captions !== useVideoPlayerStore.getState().captions) pick({ captions });
}
