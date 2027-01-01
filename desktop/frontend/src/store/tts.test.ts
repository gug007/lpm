import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const player = vi.hoisted(() => ({
  onDecoded: vi.fn(),
  room: async () => {},
  onEnd: vi.fn(),
  onError: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  seekTo: vi.fn(() => true),
  enqueue: vi.fn(),
  finish: vi.fn(),
  position: () => null,
}));
const events = vi.hoisted(() => new Map<string, (data: unknown) => void>());
const start = vi.hoisted(() => vi.fn(async (_text: string, _reading: number) => {}));
const speak = vi.hoisted(() => vi.fn(async (_text: string, _reading: string) => "UklGRg=="));
const hush = vi.hoisted(() => vi.fn(async (_reading: string) => {}));
const settings = vi.hoisted(() => ({ ttsEngine: "kokoro" }));
vi.mock("../tts/audioPlayer", () => ({ createTTSPlayer: () => player }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: (name: string, on: (data: unknown) => void) => events.set(name, on) }));
vi.mock("../../bridge/commands", () => ({
  StartTTS: start,
  SpeechSpeak: speak,
  SpeechStop: hush,
  StopTTS: vi.fn(),
  PauseTTS: vi.fn(async () => {}),
  ResumeTTS: vi.fn(async () => {}),
  AudioOutputLatency: vi.fn(),
}));
vi.mock("./settings", () => ({
  getSettings: () => settings,
  saveSettings: vi.fn(),
  useSettingsStore: { subscribe: () => () => {} },
}));

import { toast } from "../notifications/toast";
import { initTTSEvents, useTTSStore } from "./tts";
import { useVoiceOffer } from "./voiceOffer";

const tts = () => useTTSStore.getState();
const SPOKEN = { text: "First part.\nSecond part.\nThird.", parts: [0, 12, 25] };
const firstClip = () =>
  events.get("tts-audio")!({ reading: start.mock.lastCall![1], audio: "", text: "First part.", words: [] });

beforeEach(async () => {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  initTTSEvents();
  tts().stopReading();
  start.mockClear();
  player.pause.mockClear();
  player.resume.mockClear();
  await tts().read(SPOKEN, null);
});

describe("quiet while dictating", () => {
  it("pauses the voice and goes on after", () => {
    firstClip();
    tts().hold();
    expect(tts()).toMatchObject({ status: "paused", held: true });
    tts().release();
    expect(tts()).toMatchObject({ status: "playing", held: false });
    expect(player.resume).toHaveBeenCalledOnce();
  });

  it("leaves a reading the reader paused as it is", () => {
    firstClip();
    tts().togglePause();
    tts().hold();
    tts().release();
    expect(tts()).toMatchObject({ status: "paused", held: false });
    expect(player.resume).not.toHaveBeenCalled();
  });

  it("doesn't start a voice that was still loading", () => {
    tts().hold();
    firstClip();
    expect(tts()).toMatchObject({ status: "paused", held: true });
    tts().release();
    expect(tts().status).toBe("playing");
  });

  it("stays stopped when the reading was closed meanwhile", () => {
    firstClip();
    tts().hold();
    tts().stopReading();
    tts().release();
    expect(tts().status).toBe("idle");
  });
});

describe("next paragraph", () => {
  it("goes on from the next part's first word, and stops at the last part", () => {
    tts().skipPart();
    expect(tts().at).toBe(12);
    expect(start.mock.lastCall![0]).toBe("Second part.\nThird.");
    tts().skipPart();
    expect(tts().at).toBe(25);
    start.mockClear();
    tts().skipPart();
    expect(start).not.toHaveBeenCalled();
  });
});

describe("from a place in the text", () => {
  it("starts on that word, and knows where it is from the start", async () => {
    await tts().read(SPOKEN, "file:/app/plan.md", null, 12);
    expect(start.mock.lastCall![0]).toBe("Second part.\nThird.");
    expect(tts()).toMatchObject({ source: "file:/app/plan.md", at: 12, text: SPOKEN.text });
  });

  it("is where it starts once a voice is installed", async () => {
    start.mockRejectedValueOnce("Kokoro isn't installed. Install it in Settings → Text to Speech.");
    await tts().read(SPOKEN, "file:/app/plan.md", null, 12);
    expect(useVoiceOffer.getState().pending?.from).toBe(12);
  });
});

describe("a long text", () => {
  const LONG = `${"word ".repeat(1500).trim()}.\n${"more ".repeat(1500).trim()}.`;
  const done = () => events.get("tts-done")!(start.mock.lastCall![1]);

  it("is read a stretch at a time, and ends after the last", async () => {
    start.mockClear();
    player.finish.mockClear();
    await tts().read({ text: LONG, parts: [0] }, null);
    expect(start).toHaveBeenCalledOnce();
    done();
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    expect(start.mock.calls.map(([text]) => text).join("\n")).toBe(LONG);
    expect(player.finish).not.toHaveBeenCalled();
    done();
    await vi.waitFor(() => expect(player.finish).toHaveBeenCalledOnce());
  });

  it("isn't read on once stopped", async () => {
    await tts().read({ text: LONG, parts: [0] }, null);
    done();
    tts().stopReading();
    start.mockClear();
    await new Promise((go) => setTimeout(go, 0));
    expect(start).not.toHaveBeenCalled();
  });
});

describe("without a voice installed", () => {
  it("keeps the reading for one, and shows no error", async () => {
    const origin = { projectName: "app", terminalId: "t1", label: "Queue" };
    start.mockRejectedValueOnce("Kokoro isn't installed. Install it in Settings → Text to Speech.");
    await tts().read(SPOKEN, "the answer", origin);
    expect(useVoiceOffer.getState().pending).toEqual({ spoken: SPOKEN, source: "the answer", origin, from: 0 });
    expect(tts().status).toBe("idle");
    expect(toast.error).not.toHaveBeenCalled();
    await tts().read(SPOKEN, null);
    expect(useVoiceOffer.getState().pending).toBeNull();
  });

  it("still tells of any other failure", async () => {
    start.mockRejectedValueOnce("no such voice");
    await tts().read(SPOKEN, null);
    expect(useVoiceOffer.getState().pending).toBeNull();
    expect(toast.error).toHaveBeenCalledOnce();
  });
});

describe("with Phonon", () => {
  beforeEach(() => {
    tts().stopReading();
    settings.ttsEngine = "phonon";
    for (const fn of [speak, hush, start, player.enqueue, player.finish, vi.mocked(toast.error)]) fn.mockClear();
    useVoiceOffer.setState({ pending: null });
  });
  afterEach(() => {
    settings.ttsEngine = "kokoro";
  });

  it("asks for a sentence at a time, all as one reading", async () => {
    await tts().read(SPOKEN, null);
    expect(speak.mock.calls.map(([text]) => text)).toEqual(["First part.", "Second part.", "Third."]);
    expect(new Set(speak.mock.calls.map(([, reading]) => reading)).size).toBe(1);
    expect(player.enqueue).toHaveBeenCalledTimes(3);
    expect(start).not.toHaveBeenCalled();
    await tts().read(SPOKEN, null);
    expect(new Set(speak.mock.calls.map(([, reading]) => reading)).size).toBe(2);
  });

  it("keeps the reading until it's installed, and shows no error", async () => {
    speak.mockRejectedValueOnce("Phonon isn't installed. Install it in Settings → Text to Speech.");
    await tts().read(SPOKEN, "the answer", null, 12);
    expect(useVoiceOffer.getState().pending).toMatchObject({ source: "the answer", from: 12 });
    expect(tts().status).toBe("idle");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("ends quietly after what's been heard when another window's reading takes over", async () => {
    speak.mockResolvedValueOnce("UklGRg==").mockResolvedValueOnce("");
    await tts().read(SPOKEN, null);
    expect(player.enqueue).toHaveBeenCalledOnce();
    expect(player.finish).toHaveBeenCalledOnce();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("lets go of what's still asked for when it's stopped or started again", async () => {
    speak.mockReturnValue(new Promise(() => {}));
    void tts().read(SPOKEN, null);
    await vi.waitFor(() => expect(speak).toHaveBeenCalled());
    const first = speak.mock.lastCall![1];
    void tts().read(SPOKEN, null);
    expect(hush.mock.calls).toEqual([[first]]);
    await vi.waitFor(() => expect(speak.mock.lastCall![1]).not.toBe(first));
    tts().stopReading();
    expect(hush.mock.calls).toEqual([[first], [speak.mock.lastCall![1]]]);
    speak.mockReset().mockResolvedValue("UklGRg==");
  });

  it("has nothing to let go of once everything was spoken", async () => {
    await tts().read(SPOKEN, null);
    tts().stopReading();
    expect(hush).not.toHaveBeenCalled();
  });
});

it("goes on past a part a cloud voice says nothing for", async () => {
  tts().stopReading();
  settings.ttsEngine = "openai";
  player.enqueue.mockClear();
  speak.mockResolvedValueOnce("");
  await tts().read(SPOKEN, null);
  expect(player.enqueue).toHaveBeenCalledTimes(speak.mock.calls.slice(-2).length);
  settings.ttsEngine = "kokoro";
});
