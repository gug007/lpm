import { create } from "zustand";
import { setTabSound, type SoundTab } from "./tabSound";
import { useTTSStore } from "./tts";

// The sound playing in a chat. There is one player for them all, so starting one
// stops the last, and it goes on when its reply is scrolled out of view. Nothing
// is read off the disk before the first play.
interface ChatAudioState {
  /** The sound last played, by its file and version. */
  current: string | null;
  playing: boolean;
  /** Where each sound played so far is, and its length once known, in seconds. */
  tracks: Record<string, { time: number; length: number }>;
  /** The sounds whose files couldn't be read. */
  failed: ReadonlySet<string>;
}

const START: ChatAudioState = { current: null, playing: false, tracks: {}, failed: new Set() };

export const useChatAudioStore = create<ChatAudioState>(() => START);

const { getState, setState } = useChatAudioStore;

let element: HTMLAudioElement | null = null;
let owner: object | null = null;
let tab: SoundTab | null = null;

const lengthOf = (el: HTMLAudioElement) => (Number.isFinite(el.duration) ? el.duration : 0);

function place(key: string, time: number, length = 0): void {
  setState((s) => ({ tracks: { ...s.tracks, [key]: { time, length: length || (s.tracks[key]?.length ?? 0) } } }));
}

function load(key: string, src: string): HTMLAudioElement {
  const el = new Audio(src);
  const from = getState().tracks[key]?.time ?? 0;
  const mine = (act: () => void) => () => {
    if (element === el) act();
  };
  el.onloadedmetadata = mine(() => {
    if (from > 0) el.currentTime = from;
    place(key, from, lengthOf(el));
  });
  el.ontimeupdate = mine(() => place(key, el.currentTime, lengthOf(el)));
  el.onplay = mine(() => setState({ playing: true }));
  el.onpause = mine(() => setState({ playing: false }));
  el.onended = mine(() => {
    el.currentTime = 0;
    setState({ playing: false });
    place(key, 0);
  });
  el.onerror = mine(() => {
    drop();
    setState((s) => ({ failed: new Set(s.failed).add(key) }));
  });
  return el;
}

function drop(): void {
  const el = element;
  element = null;
  owner = null;
  el?.pause();
  el?.removeAttribute("src");
  el?.load();
  setState({ current: null, playing: false });
}

export function pauseChatAudio(): void {
  element?.pause();
}

/** Plays the sound `key` from `src`, or pauses it, for the chat `of`, in the tab `from`. */
export function toggleChatAudio(key: string, src: string, of: object, from: SoundTab | null): void {
  if (getState().current === key && element) {
    owner = of;
    tab = from;
    if (!element.paused) return element.pause();
  } else {
    drop();
    element = load(key, src);
    owner = of;
    tab = from;
    setState((s) => ({ current: key, failed: new Set([...s.failed].filter((k) => k !== key)) }));
  }
  const reading = useTTSStore.getState();
  if (reading.status !== "idle") reading.stopReading();
  for (const video of document.querySelectorAll("video")) {
    if (!video.paused && !video.muted) video.pause();
  }
  void element.play().catch(() => {});
}

export function seekChatAudio(key: string, seconds: number): void {
  const length = getState().tracks[key]?.length ?? 0;
  const at = Math.min(Math.max(0, seconds), length || seconds);
  if (getState().current === key && element) element.currentTime = at;
  place(key, at);
}

/** Lets go of the sound of a chat that's closing. */
export function closeChatAudio(of: object): void {
  if (owner === of) drop();
}

useChatAudioStore.subscribe((s, prev) => {
  if (s.playing !== prev.playing) setTabSound(useChatAudioStore, s.playing ? tab : null);
});

useTTSStore.subscribe((s, prev) => {
  if (s.status !== "idle" && prev.status === "idle") pauseChatAudio();
});
