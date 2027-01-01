// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { StoreApi, UseBoundStore } from "zustand";
import type { SpeechModel } from "../../speech";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));

const calls = vi.hoisted(() => ({
  save: vi.fn(),
  setSpeed: vi.fn(),
  stopReading: vi.fn(),
  setView: vi.fn(),
  setSettingsTab: vi.fn(),
  reveal: vi.fn(),
  status: "idle",
  phonon: "installed",
  keys: { openai: true, gemini: false, "google-cloud": false },
}));
const settings = vi.hoisted(() => ({ store: null as unknown as UseBoundStore<StoreApi<Record<string, unknown>>> }));

const MODELS: SpeechModel[] = [
  {
    id: "gpt-realtime-2.1-mini",
    label: "GPT Realtime 2.1 mini",
    provider: "openai",
    family: "Realtime",
    blurb: "",
    centsPerMinute: 2.5,
    retires: null,
    replacedBy: null,
    key: "openai",
    keyLabel: "OpenAI",
    voices: [{ id: "marin", name: "marin", note: "", language: null }],
    defaultVoice: "marin",
    isDefault: true,
  },
  {
    id: "gemini-3.8-flash-tts",
    label: "Gemini 3.8 Flash TTS",
    provider: "google",
    family: "Gemini",
    blurb: "",
    centsPerMinute: 2.7,
    retires: null,
    replacedBy: null,
    key: "gemini",
    keyLabel: "Google Gemini",
    voices: [{ id: "Kore", name: "Kore", note: "Firm", language: null }],
    defaultVoice: "Kore",
    isDefault: true,
  },
];

vi.mock("../../store/settings", async () => {
  const { create } = await import("zustand");
  settings.store = create<Record<string, unknown>>(() => ({ ttsEngine: "kokoro", ttsSpeed: 1 }));
  return {
    useSettingsStore: settings.store,
    saveSettings: async (patch: Record<string, unknown>) => {
      calls.save(patch);
      settings.store.setState(patch);
    },
  };
});
vi.mock("../../store/tts", () => ({
  useTTSStore: {
    getState: () => ({ status: calls.status, setSpeed: calls.setSpeed, stopReading: calls.stopReading }),
  },
}));
vi.mock("../../store/app", () => ({
  useAppStore: { getState: () => ({ setView: calls.setView, setSettingsTab: calls.setSettingsTab }) },
}));
vi.mock("../settings/revealSettingsRow", () => ({ revealSettingsRow: calls.reveal }));
vi.mock("../settings/machineCommands", () => ({ LOCAL_COMMANDS: { speech: {}, generate: {} } }));
vi.mock("../settings/localVoices", () => ({
  kokoroEngine: { useEngine: () => "installed", check: vi.fn() },
  phononEngine: { useEngine: () => calls.phonon, check: vi.fn() },
}));
vi.mock("../../hooks/useSpeechModels", () => ({ useSpeechModels: () => MODELS }));
vi.mock("../../hooks/useSpeechKeys", () => ({ useSpeechKeys: () => ({ keys: calls.keys, reload: () => {} }) }));

import { ReadAloudCard } from "./ReadAloudCard";

let host: HTMLDivElement;
let root: Root;
const onRead = vi.fn();

function show(reading = false) {
  act(() => root.render(<ReadAloudCard reading={reading} onRead={onRead} />));
}

const engine = (name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent?.startsWith(name))!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  for (const fn of [calls.save, calls.setSpeed, calls.stopReading, calls.setView, calls.setSettingsTab, calls.reveal, onRead]) {
    fn.mockClear();
  }
  calls.status = "idle";
  calls.phonon = "installed";
  settings.store.setState({ ttsEngine: "kokoro", ttsSpeed: 1 }, true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("lists each engine's voice and price, the one in use checked", () => {
  show();
  expect(host.textContent).toContain("Read this reply with");
  expect(engine("Kokoro").getAttribute("aria-checked")).toBe("true");
  expect(engine("Kokoro").textContent).toBe("KokoroHeartFree");
  expect(engine("Phonon").textContent).toBe("PhononEverlyFree");
  expect(engine("OpenAI").getAttribute("aria-checked")).toBe("false");
  expect(engine("OpenAI").textContent).toBe("OpenAIMarin$0.025/min");
  expect(engine("Google").textContent).toBe("GoogleKoreAdd key");
});

it("reads with Phonon before it's installed, which offers to install it", async () => {
  calls.phonon = "not-installed";
  show();
  expect(engine("Phonon").textContent).toBe("PhononEverlyInstall");
  await act(async () => engine("Phonon").click());
  expect(calls.save).toHaveBeenCalledWith({ ttsEngine: "phonon" });
  expect(onRead).toHaveBeenCalledOnce();
  expect(calls.reveal).not.toHaveBeenCalled();
});

it("switches the engine and reads this reply with it", async () => {
  show();
  await act(async () => engine("OpenAI").click());
  expect(calls.save).toHaveBeenCalledWith({ ttsEngine: "openai" });
  expect(onRead).toHaveBeenCalledOnce();
  expect(engine("OpenAI").getAttribute("aria-checked")).toBe("true");
});

it("only switches the engine while this reply is read, so the reading goes on in it", async () => {
  calls.status = "playing";
  show(true);
  expect(host.textContent).toContain("Reading · pick one to switch");
  await act(async () => engine("OpenAI").click());
  expect(calls.save).toHaveBeenCalledWith({ ttsEngine: "openai" });
  expect(onRead).not.toHaveBeenCalled();
  expect(calls.stopReading).not.toHaveBeenCalled();
});

it("stops another reply being read before reading this one in the new engine", async () => {
  calls.status = "playing";
  show(false);
  await act(async () => engine("OpenAI").click());
  expect(calls.stopReading).toHaveBeenCalledOnce();
  expect(onRead).toHaveBeenCalledOnce();
});

it("reads with the engine in use without saving anything", async () => {
  show();
  await act(async () => engine("Kokoro").click());
  expect(calls.save).not.toHaveBeenCalled();
  expect(onRead).toHaveBeenCalledOnce();
});

it("takes an engine without its key to the key's row in Settings", async () => {
  show();
  await act(async () => engine("Google").click());
  expect(calls.save).toHaveBeenCalledWith({ ttsEngine: "google" });
  expect(calls.setView).toHaveBeenCalledWith("settings");
  expect(calls.setSettingsTab).toHaveBeenCalledWith("tts");
  expect(calls.reveal).toHaveBeenCalledWith("tts.key");
  expect(onRead).not.toHaveBeenCalled();
});

it("opens Read aloud's settings from its gear", () => {
  show();
  act(() => host.querySelector<HTMLButtonElement>('[aria-label="Read aloud settings"]')!.click());
  expect(calls.setSettingsTab).toHaveBeenCalledWith("tts");
  expect(calls.reveal).toHaveBeenCalledWith("tts.engine");
});

it("steps the speed through Settings' speeds, stopping at either end", () => {
  const step = (name: string) => host.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`)!;
  show();
  expect(host.querySelector('[aria-label="Speed"]')!.textContent).toBe("1×");
  act(() => step("Faster").click());
  expect(calls.setSpeed).toHaveBeenCalledWith(1.25);
  act(() => step("Slower").click());
  expect(calls.setSpeed).toHaveBeenLastCalledWith(0.75);

  settings.store.setState({ ttsSpeed: 3 });
  show();
  expect(step("Faster").disabled).toBe(true);
  expect(step("Slower").disabled).toBe(false);
});
