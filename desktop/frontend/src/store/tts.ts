import { create } from "zustand";
import { toast } from "../notifications/toast";
import { EventsOn } from "../../bridge/runtime";
import { AudioOutputLatency, StartTTS, StopTTS, PauseTTS, ResumeTTS } from "../../bridge/commands";
import { closeVoiceOffer, useVoiceOffer } from "./voiceOffer";
import { getSettings, saveSettings, useSettingsStore, type Settings } from "./settings";
import { resumeOffset } from "../tts/textProcessor";
import { nextPart, plainParts, type SpokenText } from "../tts/speechParts";
import { createTTSPlayer, type TTSPlayer } from "../tts/audioPlayer";
import { soonerStart } from "../tts/soonerStart";
import { speechPieces } from "../tts/speechPieces";
import type { SpokenToken } from "../tts/timedWords";
import { clipSound } from "../tts/clipSound";
import { createTimeline, type SpeechTimeline } from "../tts/speechTimeline";
import { readInPieces, stopPieces } from "../tts/readInPieces";
import { engineOf } from "../tts/readAloudEngines";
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
  /** Where in `text` each part starts: a paragraph, a heading or a whole list. */
  parts: readonly number[];
  /** Paused only while the reader dictates; it goes on once they're done. */
  held: boolean;
  progress: number;
  duration: number;

  startReading: (text: string) => Promise<void>;
  /** Reads `spoken` exactly as given, from the character at `from`, so `at` lines up with the caller's own copy of it. */
  read: (spoken: SpokenText, source: string | null, origin?: ReadingOrigin | null, from?: number) => Promise<void>;
  stopReading: () => void;
  togglePause: () => void;
  /** Quiet while the reader dictates; a reading already paused stays as it is. */
  hold: () => void;
  /** Goes on after `hold`, unless the reader has pressed play or stopped it since. */
  release: () => void;
  /** Goes on from the next part's first word. */
  skipPart: () => void;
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

const IDLE = { status: "idle", text: "", source: null, origin: null, at: null, parts: [] as readonly number[], held: false, progress: 0, duration: 0 } as const;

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
// What one Kokoro is asked to read: about nine minutes of speech, which also
// fits a command line on every system. It's synthesized whole, and each Kokoro
// takes a few seconds to load, so a long text isn't cut any shorter.
const STRETCH = 8000;
// The stretches of the segment Kokoro is still to be asked for.
let kokoroNext: string[] = [];
let frame = 0;
// The output device can change a few times in a row as it settles.
const REROUTE_MS = 300;
let reroute: ReturnType<typeof setTimeout> | undefined;

function resetReading() {
  generation++;
  stopPieces();
  fullText = "";
  segChar = 0;
  timeline = null;
  restartOnResume = false;
  kokoroNext = [];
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
  const { status, held } = useTTSStore.getState();
  if (status !== "loading") return;
  if (held) quiet();
  else useTTSStore.setState({ status: "playing" });
}

function quiet() {
  // SIGSTOP only means something to the Kokoro child, and only while it's still synthesizing.
  if (kokoro) void PauseTTS().catch(() => {});
  getPlayer().pause();
  cancelAnimationFrame(frame);
  frame = 0;
  useTTSStore.setState({ status: "paused" });
}

// The voice goes on after a pause, and so do the engine and the word being heard.
function unpause() {
  if (kokoro) void ResumeTTS().catch(() => {});
  if (!frame) frame = requestAnimationFrame(tick);
  useTTSStore.setState({ status: "playing", held: false });
}

// The free voice isn't there to speak: the reading waits for it rather than fail.
const NO_VOICE = /^(Kokoro isn't installed|Phonon isn't installed|Missing dependency)/;

function wentWithoutVoice(err: unknown): boolean {
  if (!NO_VOICE.test(String(err))) return false;
  const { parts, source, origin } = useTTSStore.getState();
  const pending = { spoken: { text: fullText, parts: [...parts] }, source, origin, from: segChar };
  goIdle();
  if (pending.spoken.text) useVoiceOffer.setState({ pending });
  return true;
}

function fail(err: unknown) {
  if (wentWithoutVoice(err)) return;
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

async function kokoroReads(mine: number) {
  const next = kokoroNext.shift();
  if (next === undefined) return getPlayer().finish();
  try {
    await StartTTS(next, mine);
  } catch (err) {
    if (mine === generation) fail(err);
  }
}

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
  stopPieces();
  const line = createTimeline(segment);
  segChar = offset + rest.length - rest.trimStart().length;
  timeline = line;
  const wasKokoro = kokoro;
  const engine = engineOf(getSettings().ttsEngine);
  kokoro = engine === "kokoro";
  // A switch to another voice mid-reading leaves Kokoro nothing to say.
  if (wasKokoro && !kokoro) StopTTS();
  restartOnResume = false;
  kokoroNext = kokoro ? speechPieces(segment, STRETCH, 0).map(({ start, end }) => segment.slice(start, end)) : [];
  if (kokoro) kokoroNext[0] = soonerStart(kokoroNext[0]);
  getPlayer().start();
  if (!frame) frame = requestAnimationFrame(tick);
  useTTSStore.setState({ status: "loading", text: fullText, progress: (segChar / fullText.length) * 100 });

  // Kokoro streams clips back through "tts-audio" events; Phonon and a cloud
  // voice are asked a few sentences at a time. Both end up in the same player and
  // timeline, so seeking, progress and the word being heard work the same
  // either way. A failed request ends the reading once what came before it is
  // heard.
  if (!kokoro) {
    try {
      await readInPieces(segment, engine === "phonon", () => mine === generation, (audio, from, to) => {
        line.addRange(from, to);
        getPlayer().enqueue(audio);
        heard();
      }, getPlayer().room);
    } catch (err) {
      if (mine === generation && !wentWithoutVoice(err)) toast.error(`TTS failed: ${String(err)}`);
    }
    if (mine === generation) getPlayer().finish();
    return;
  }
  await kokoroReads(mine);
}

export const useTTSStore = create<TTSState>((set, get) => ({
  ...IDLE,

  startReading: async (text) => {
    const spoken = plainParts(text);
    if (spoken.text) await get().read(spoken, null);
    else toast.error("No readable text in selection");
  },

  read: async (spoken, source, origin = null, from = 0) => {
    if (!spoken.text.trim()) {
      toast.error("Nothing here to read aloud");
      return;
    }
    closeVoiceOffer();
    fullText = spoken.text;
    set({ source, origin, at: from || null, parts: spoken.parts, held: false });
    await speakFrom(from);
  },

  stopReading: () => {
    // Harmless with a cloud voice: there is no Rust-side session to tear down.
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
    set({ held: false });
    const fraction = Math.max(0, Math.min(1, seconds / duration));
    const time = decodedTime(Math.floor(fraction * fullText.length));
    if (time === null || !getPlayer().seekTo(time)) {
      void speakFrom(resumeAt(fraction));
      return;
    }
    if (status === "paused") unpause();
  },

  // Unlike a seek, starts on the word itself rather than at its sentence.
  readFrom: (char: number) => {
    if (!fullText || get().status === "idle") return;
    const at = Math.max(0, Math.min(fullText.length - 1, char));
    const time = decodedTime(at);
    if (time === null || !getPlayer().seekTo(time)) void speakFrom(at);
    else if (get().status === "paused") unpause();
    set({ at, held: false, progress: (at / fullText.length) * 100 });
  },

  // Saving is the whole action: the engine is asked again at the new speed by
  // the subscription below, so the voice keeps its natural pitch either way.
  setSpeed: (speed: number) => {
    void saveSettings({ ttsSpeed: speed });
  },

  togglePause: () => {
    const { status, progress } = get();
    if (status === "playing") {
      quiet();
    } else if (status === "paused") {
      set({ held: false });
      if (restartOnResume) {
        void speakFrom(resumeAt(progress / 100));
        return;
      }
      getPlayer().resume();
      unpause();
    }
  },

  hold: () => {
    const { status } = get();
    if (status !== "playing" && status !== "loading") return;
    set({ held: true });
    if (status === "playing") quiet();
  },

  release: () => {
    if (!get().held) return;
    set({ held: false });
    if (get().status === "paused") get().togglePause();
  },

  skipPart: () => {
    const next = nextPart(get().parts, get().at);
    if (next !== null) get().readFrom(next);
  },
}));

// The voice a reading is heard in: its engine, and that engine's model and voice.
function voiceOf(s: Settings): string {
  if (s.ttsEngine === "openai") return `openai ${s.ttsOpenAiModel} ${s.ttsOpenAiVoice}`;
  if (s.ttsEngine === "google") return `google ${s.ttsGoogleModel} ${s.ttsGoogleVoice}`;
  if (s.ttsEngine === "phonon") return `phonon ${s.ttsPhononVoice}`;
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
    if (wentWithoutVoice(msg)) return;
    goIdle();
    toast.error(`TTS: ${msg}`);
  });
  EventsOn("tts-audio", (clip: KokoroClip) => {
    if (clip.reading !== generation || !timeline) return;
    timeline.addSpoken(clip.text, clip.words);
    getPlayer().enqueue(base64ToBytes(clip.audio).buffer as ArrayBuffer);
    heard();
  });
  EventsOn("tts-done", async (reading: number) => {
    if (reading !== generation) return;
    await getPlayer().room();
    if (reading === generation) void kokoroReads(reading);
  });
  EventsOn("audio-output-changed", () => {
    clearTimeout(reroute);
    reroute = setTimeout(() => player?.reroute(), REROUTE_MS);
  });
}
