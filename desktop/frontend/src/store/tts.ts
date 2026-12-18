import { create } from "zustand";
import { toast } from "../notifications/toast";
import { EventsOn } from "../../bridge/runtime";
import { AudioOutputLatency, StartTTS, StopTTS, PauseTTS, ResumeTTS } from "../../bridge/commands";
import { getSettings, saveSettings, useSettingsStore, type Settings } from "./settings";
import { preprocessForTTS, resumeOffset } from "../tts/textProcessor";
import { createTTSPlayer, type TTSPlayer } from "../tts/audioPlayer";
import type { SpokenToken } from "../tts/timedWords";
import { clipSound } from "../tts/clipSound";
import { createTimeline, type SpeechTimeline } from "../tts/speechTimeline";
import { readWithCloudVoice } from "../tts/cloudReading";
import { isCloudEngine } from "../speech";
import { base64ToBytes } from "../download";

export type TTSStatus = "idle" | "loading" | "playing" | "paused";

/** The chat tab a reading came from, which the footer's player names and goes back to. */
export interface ReadingOrigin {
  projectName: string;
  terminalId: string;
  label: string;
}

interface TTSState {
  status: TTSStatus;
  text: string;
  /** Who started the reading, so a message can tell it's the one being read. */
  source: string | null;
  origin: ReadingOrigin | null;
  /** Where in `text` the word being heard starts, once one is. */
  at: number | null;
  progress: number;
  duration: number;

  startReading: (text: string) => Promise<void>;
  /** Reads `spoken` exactly as given, so `at` lines up with the caller's own copy of it. */
  read: (spoken: string, source: string | null, origin?: ReadingOrigin | null) => Promise<void>;
  stopReading: () => void;
  togglePause: () => void;
  seekBack: (seconds: number) => void;
  seekTo: (seconds: number) => void;
  /** Goes on from the word at `char` in `text`, at once when its audio is already here. */
  readFrom: (char: number) => void;
  setSpeed: (speed: number) => void;
}

/** A clip as tts.rs emits it: the words Kokoro spoke in it, and when. */
interface KokoroClip {
  reading: number;
  audio: string;
  text: string;
  words: SpokenToken[];
}

const IDLE = { status: "idle", text: "", source: null, origin: null, at: null, progress: 0, duration: 0 } as const;

let player: TTSPlayer | null = null;

// Both engines bake the speed into the audio they hand back, so a speed change
// mid-reading can only be honored by asking for the rest of the text again.
// A reading is therefore one or more segments of the same text, and position is
// kept against the whole of it: `segChar` is where the current segment begins
// in `fullText`, and the timeline places each word of the segment in its clips.
let fullText = "";
let segChar = 0;
let timeline: SpeechTimeline | null = null;
let kokoro = false;
// Drops the engine's answer to a segment that has since been replaced, and
// names the Kokoro reading its clips must belong to.
let generation = 0;
// Speed changed while paused: honor it when the voice starts again, since
// re-synthesizing under a paused reading would start it talking.
let restartOnResume = false;
let frame = 0;
// The output device can change a few times in a row as it settles.
const REROUTE_MS = 300;
let reroute: ReturnType<typeof setTimeout> | undefined;

function resetReading() {
  generation++;
  fullText = "";
  segChar = 0;
  timeline = null;
  restartOnResume = false;
  cancelAnimationFrame(frame);
  frame = 0;
}

function getPlayer(): TTSPlayer {
  if (!player) {
    player = createTTSPlayer(AudioOutputLatency);
    // The whole text's length, at the pace of what's been decoded so far.
    player.onDecoded((clip, audio) => {
      if (!timeline) return;
      timeline.decoded(clip, audio.duration, () => clipSound(audio.getChannelData(0), audio.sampleRate));
      const { chars, seconds } = timeline.pace();
      if (chars > 0) useTTSStore.setState({ duration: (seconds / chars) * fullText.length });
    });
    player.onEnd(goIdle);
    player.onError((message) => {
      StopTTS();
      fail(message);
    });
  }
  return player;
}

function goIdle() {
  getPlayer().stop();
  resetReading();
  useTTSStore.setState(IDLE);
}

// Each frame, the word being heard: what a message marks, and the reading's
// progress, counted in characters so it holds steady as clips arrive.
function tick() {
  frame = requestAnimationFrame(tick);
  const pos = player?.position();
  const word = pos && timeline?.wordAt(pos.clip, pos.time);
  if (!word || !fullText) return;
  const at = segChar + word.start;
  if (useTTSStore.getState().at !== at) useTTSStore.setState({ at, progress: (at / fullText.length) * 100 });
}

function heard() {
  if (useTTSStore.getState().status === "loading") useTTSStore.setState({ status: "playing" });
}

// The voice goes on after a pause, and so do the engine and the word being heard.
function unpause() {
  if (kokoro) void ResumeTTS().catch(() => {});
  if (!frame) frame = requestAnimationFrame(tick);
  useTTSStore.setState({ status: "playing" });
}

function fail(err: unknown) {
  goIdle();
  toast.error(`TTS failed: ${String(err)}`);
}

// Seconds into the audio the player holds where the word at `char` is heard, or
// null when that word's audio isn't there to jump to.
function decodedTime(char: number): number | null {
  return char >= segChar && !restartOnResume ? (timeline?.timeOf(char - segChar) ?? null) : null;
}

// Where in the text to start again so the voice picks up at `fraction` of it.
const resumeAt = (fraction: number) => resumeOffset(fullText, fraction);

/**
 * Synthesize `fullText` from `offset` onward and play it. Every reading goes
 * through here — a fresh one from 0, a speed change, a seek outside what's been
 * synthesized, or a word picked to read from.
 */
async function speakFrom(offset: number) {
  const rest = fullText.slice(offset);
  const segment = rest.trim();
  if (!segment) {
    useTTSStore.getState().stopReading();
    return;
  }
  const mine = ++generation;
  const line = createTimeline(segment);
  segChar = offset + rest.length - rest.trimStart().length;
  timeline = line;
  const wasKokoro = kokoro;
  kokoro = !isCloudEngine(getSettings().ttsEngine);
  // A switch to a cloud voice mid-reading leaves Kokoro nothing to say.
  if (wasKokoro && !kokoro) StopTTS();
  restartOnResume = false;
  getPlayer().start();
  if (!frame) frame = requestAnimationFrame(tick);
  useTTSStore.setState({ status: "loading", text: fullText, progress: (segChar / fullText.length) * 100 });

  // Kokoro streams clips back through "tts-audio" events; a cloud voice is
  // asked a few sentences at a time. Both end up in the same player and
  // timeline, so seeking, progress and the word being heard work the same
  // either way. A failed request ends the reading once what came before it is
  // heard.
  if (!kokoro) {
    try {
      await readWithCloudVoice(segment, () => mine === generation, (audio, from, to) => {
        line.addRange(from, to);
        getPlayer().enqueue(audio);
        heard();
      });
    } catch (err) {
      if (mine === generation) toast.error(`TTS failed: ${String(err)}`);
    }
    if (mine === generation) getPlayer().finish();
    return;
  }
  try {
    await StartTTS(segment, mine);
  } catch (err) {
    if (mine === generation) fail(err);
  }
}

export const useTTSStore = create<TTSState>((set, get) => ({
  ...IDLE,

  startReading: async (text) => {
    const cleaned = preprocessForTTS(text);
    if (cleaned) await get().read(cleaned, null);
    else toast.error("No readable text in selection");
  },

  read: async (spoken, source, origin = null) => {
    if (!spoken.trim()) {
      toast.error("Nothing here to read aloud");
      return;
    }
    fullText = spoken;
    set({ source, origin, at: null });
    await speakFrom(0);
  },

  stopReading: () => {
    // Harmless on the OpenAI path — there is no Rust-side session to tear down.
    StopTTS();
    goIdle();
  },

  seekBack: (seconds: number) => {
    const { progress, duration } = get();
    get().seekTo((progress / 100) * duration - seconds);
  },

  // `seconds` is on the whole text's timeline. A word already decoded is an
  // instant seek; anything else — before this segment, or not synthesized yet —
  // has the engine start again from the sentence it's in.
  seekTo: (seconds: number) => {
    const { duration, status } = get();
    if (duration <= 0 || !fullText) return;
    const fraction = Math.max(0, Math.min(1, seconds / duration));
    const time = decodedTime(Math.floor(fraction * fullText.length));
    if (time === null) {
      void speakFrom(resumeAt(fraction));
      return;
    }
    getPlayer().seekTo(time);
    if (status === "paused") unpause();
  },

  // Unlike a seek, starts on the word itself rather than at its sentence.
  readFrom: (char: number) => {
    if (!fullText || get().status === "idle") return;
    const at = Math.max(0, Math.min(fullText.length - 1, char));
    const time = decodedTime(at);
    if (time === null) void speakFrom(at);
    else {
      getPlayer().seekTo(time);
      if (get().status === "paused") unpause();
    }
    set({ at, progress: (at / fullText.length) * 100 });
  },

  // Saving is the whole action: the engine is asked again at the new speed by
  // the subscription below, so the voice keeps its natural pitch either way.
  setSpeed: (speed: number) => {
    void saveSettings({ ttsSpeed: speed });
  },

  togglePause: () => {
    const { status, progress } = get();
    if (status === "playing") {
      // SIGSTOP only means something to the Kokoro child, and only while it's still synthesizing.
      if (kokoro) void PauseTTS().catch(() => {});
      getPlayer().pause();
      cancelAnimationFrame(frame);
      frame = 0;
      set({ status: "paused" });
    } else if (status === "paused") {
      if (restartOnResume) {
        void speakFrom(resumeAt(progress / 100));
        return;
      }
      getPlayer().resume();
      unpause();
    }
  },
}));

// The voice a reading is heard in: its engine, and that engine's model and voice.
function voiceOf(s: Settings): string {
  if (s.ttsEngine === "openai") return `openai ${s.ttsOpenAiModel} ${s.ttsOpenAiVoice}`;
  if (s.ttsEngine === "google") return `google ${s.ttsGoogleModel} ${s.ttsGoogleVoice}`;
  return `kokoro ${s.ttsVoice}`;
}

export function initTTSEvents() {
  // A new speed or voice goes on from the sentence being heard.
  useSettingsStore.subscribe((s, prev) => {
    if (s.ttsSpeed === prev.ttsSpeed && voiceOf(s) === voiceOf(prev)) return;
    const { status, progress } = useTTSStore.getState();
    if (status === "playing" || status === "loading") void speakFrom(resumeAt(progress / 100));
    else if (status === "paused") restartOnResume = true;
  });
  // Kokoro's own "tts-state" isn't followed: it says "playing" seconds before
  // there's any audio. The clips move the reading along, and a failure ends it.
  EventsOn("tts-error", (msg: string) => {
    goIdle();
    toast.error(`TTS: ${msg}`);
  });
  EventsOn("tts-audio", (clip: KokoroClip) => {
    if (clip.reading !== generation || !timeline) return;
    timeline.addSpoken(clip.text, clip.words);
    getPlayer().enqueue(base64ToBytes(clip.audio).buffer as ArrayBuffer);
    heard();
  });
  EventsOn("tts-done", (reading: number) => {
    if (reading === generation) getPlayer().finish();
  });
  EventsOn("audio-output-changed", () => {
    clearTimeout(reroute);
    reroute = setTimeout(() => player?.reroute(), REROUTE_MS);
  });
}
