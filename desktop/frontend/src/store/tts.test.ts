import { beforeEach, describe, expect, it, vi } from "vitest";

const player = vi.hoisted(() => ({
  onDecoded: vi.fn(),
  onEnd: vi.fn(),
  onError: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  seekTo: vi.fn(),
  enqueue: vi.fn(),
  finish: vi.fn(),
  position: () => null,
}));
const events = vi.hoisted(() => new Map<string, (data: unknown) => void>());
const start = vi.hoisted(() => vi.fn(async (_text: string, _reading: number) => {}));
vi.mock("../tts/audioPlayer", () => ({ createTTSPlayer: () => player }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: (name: string, on: (data: unknown) => void) => events.set(name, on) }));
vi.mock("../../bridge/commands", () => ({
  StartTTS: start,
  StopTTS: vi.fn(),
  PauseTTS: vi.fn(async () => {}),
  ResumeTTS: vi.fn(async () => {}),
  AudioOutputLatency: vi.fn(),
}));
vi.mock("./settings", () => ({
  getSettings: () => ({ ttsEngine: "kokoro" }),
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

describe("without a voice installed", () => {
  it("keeps the reading for one, and shows no error", async () => {
    const origin = { projectName: "app", terminalId: "t1", label: "Queue" };
    start.mockRejectedValueOnce("Kokoro isn't installed. Install it in Settings → Text to Speech.");
    await tts().read(SPOKEN, "the answer", origin);
    expect(useVoiceOffer.getState().pending).toEqual({ spoken: SPOKEN, source: "the answer", origin });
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
