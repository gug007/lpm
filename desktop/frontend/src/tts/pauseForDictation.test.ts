import { beforeEach, expect, it, vi } from "vitest";

const tts = vi.hoisted(() => ({ hold: vi.fn(), release: vi.fn() }));
const bus = vi.hoisted(() => ({ emit: vi.fn(), heard: (_: unknown) => {} }));
vi.mock("../store/tts", () => ({ useTTSStore: { getState: () => tts } }));
vi.mock("../mirror", () => ({ REALM: { id: "main" } }));
vi.mock("../store/dictation", async () => {
  const { create } = await import("zustand");
  return { useDictationStore: create(() => ({ phase: "idle" })) };
});
vi.mock("../../bridge/runtime", () => ({
  EventsEmit: bus.emit,
  EventsOn: (_: string, on: (told: unknown) => void) => (bus.heard = on),
}));

import { useDictationStore } from "../store/dictation";
import { initPauseForDictation } from "./pauseForDictation";

const phase = (phase: string) => (useDictationStore.setState as (s: object) => void)({ phase });

beforeEach(() => vi.clearAllMocks());

it("holds the voice from the first moment of a take until the microphone is off", () => {
  initPauseForDictation();
  phase("preparing");
  phase("recording");
  expect(tts.hold).toHaveBeenCalledOnce();
  expect(tts.release).not.toHaveBeenCalled();
  phase("transcribing");
  phase("idle");
  expect(tts.release).toHaveBeenCalledOnce();
});

it("follows a take in another window, and not its own echo", () => {
  bus.heard({ window: "main", on: true });
  expect(tts.hold).not.toHaveBeenCalled();
  bus.heard({ window: "detached:app", on: true });
  expect(tts.hold).toHaveBeenCalledOnce();
  bus.heard({ window: "detached:app", on: false });
  expect(tts.release).toHaveBeenCalledOnce();
});
