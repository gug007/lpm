// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ install: vi.fn(), installPhonon: vi.fn(async () => {}), save: vi.fn(async () => {}), read: vi.fn(), toast: vi.fn() }));
const cloud = vi.hoisted(() => ({ keys: { openai: false } }));
const settings = vi.hoisted(() => ({ ttsEngine: "kokoro" }));
const saved = vi.hoisted(() => ({ tell: (_s: object, _before: object) => {} }));
const events = vi.hoisted(() => new Map<string, (data: unknown) => void>());
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../bridge/runtime", async (original) => ({
  ...(await original<object>()),
  EventsOn: (name: string, on: (data: unknown) => void) => events.set(name, on),
}));
vi.mock("../notifications/toast", () => ({ toast: { info: calls.toast, error: vi.fn() } }));
vi.mock("./settings/machineCommands", () => ({ LOCAL_COMMANDS: { kokoroInstalled: async () => true, phononInstalled: async () => false, installKokoro: calls.install, installPhonon: calls.installPhonon, speech: {}, generate: {} } }));
vi.mock("../store/tts", () => ({ useTTSStore: { getState: () => ({ read: calls.read }) } }));
vi.mock("../store/settings", () => ({
  saveSettings: calls.save,
  getSettings: () => settings,
  useSettingsStore: Object.assign((pick: (s: object) => unknown) => pick(settings), {
    subscribe: (on: (s: object, before: object) => void) => (saved.tell = on),
  }),
}));
vi.mock("../hooks/useSpeechKeys", () => ({ useSpeechKeys: () => ({ keys: cloud.keys }) }));
vi.mock("../hooks/useSpeechModels", () => ({ useSpeechModels: () => [] }));
vi.mock("../speech", () => ({ isCloudEngine: (engine: string) => engine === "openai", modelFor: () => ({ key: "openai", centsPerMinute: 2.5 }) }));

import { closeVoiceOffer, useVoiceOffer } from "../store/voiceOffer";
import { initVoiceOffer, readingCost } from "../tts/voiceOffer";
import { ReadAloudOffer } from "./ReadAloudOffer";
import { LOCAL_VOICES } from "./settings/localVoices";

initVoiceOffer();

const PENDING = {
  spoken: { text: "The queue retries twice.", parts: [0] },
  source: "the answer",
  origin: { projectName: "app", terminalId: "t1", label: "Queue" },
  from: 4,
};
let host: HTMLDivElement;
let root: Root;
const pick = (engine: string) =>
  act(async () => {
    const before = { ...settings };
    settings.ttsEngine = engine;
    saved.tell(settings, before);
  });
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  cloud.keys = { openai: false };
  settings.ttsEngine = "kokoro";
  for (const { useEngine } of Object.values(LOCAL_VOICES)) useEngine.setState({ status: new Map(), progress: null });
  useVoiceOffer.setState({ places: 1, pending: PENDING });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<ReadAloudOffer />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  closeVoiceOffer();
});

it("installs the voice with its progress, then reads that same reply", async () => {
  let done = () => {};
  calls.install.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
  await act(async () => button("Install and read")!.click());
  act(() => events.get("kokoro-install")!({ percent: 38, unpacking: false }));
  expect(host.textContent).toContain("Downloading… 38%");
  act(() => events.get("kokoro-install")!({ percent: 40, unpacking: true }));
  expect(host.textContent).toContain("Setting it up…");
  expect(calls.read).not.toHaveBeenCalled();
  await act(async () => done());
  expect(calls.read).toHaveBeenCalledExactlyOnceWith(PENDING.spoken, PENDING.source, PENDING.origin, PENDING.from);
  expect(useVoiceOffer.getState().pending).toBeNull();
});

it("installs Phonon when that's the voice picked", async () => {
  settings.ttsEngine = "phonon";
  await act(async () => root.render(<ReadAloudOffer compact />));
  expect(host.textContent).toContain("Phonon isn't installed yet");
  expect(host.textContent).toContain("one 72 MB download");
  await act(async () => button("Install and read")!.click());
  expect(calls.installPhonon).toHaveBeenCalledOnce();
  expect(calls.install).not.toHaveBeenCalled();
  expect(calls.read).toHaveBeenCalledOnce();
});

it("reads nothing after it's closed", async () => {
  let done = () => {};
  calls.install.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
  await act(async () => button("Install and read")!.click());
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
  await act(async () => done());
  expect(calls.read).not.toHaveBeenCalled();
  expect(calls.save).not.toHaveBeenCalled();
});

it("goes once the voice picked instead turns out to be there", async () => {
  settings.ttsEngine = "phonon";
  await pick("kokoro");
  expect(useVoiceOffer.getState().pending).toBeNull();
  expect(calls.read).not.toHaveBeenCalled();
});

it("stays for a voice picked instead that isn't there either", async () => {
  await pick("phonon");
  expect(useVoiceOffer.getState().pending).toBe(PENDING);
});

it("goes when a cloud voice is picked while the free one installs", async () => {
  let done = () => {};
  calls.install.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
  await act(async () => button("Install and read")!.click());
  await pick("openai");
  expect(useVoiceOffer.getState().pending).toBeNull();
  await act(async () => done());
  expect(calls.read).not.toHaveBeenCalled();
});

it("offers the install again when it fails", async () => {
  calls.install.mockRejectedValue("no network");
  await act(async () => button("Install and read")!.click());
  expect(button("Install and read")).toBeDefined();
  expect(calls.read).not.toHaveBeenCalled();
});

it("names a cloud voice only when its key is saved, and what this reply costs", async () => {
  expect(button("OpenAI")).toBeUndefined();
  cloud.keys = { openai: true };
  await act(async () => root.render(<ReadAloudOffer compact />));
  calls.save.mockImplementationOnce(() => pick("openai"));
  await act(async () => button("Use OpenAI · under 1¢")!.click());
  expect(calls.save).toHaveBeenCalledWith({ ttsEngine: "openai" });
  expect(calls.read).toHaveBeenCalledOnce();
});

it("comes as a message where nothing on the page has a place for it", () => {
  act(() => useVoiceOffer.setState({ places: 0, pending: { ...PENDING } }));
  expect(calls.toast).toHaveBeenCalledOnce();
});

it("rounds what a reading costs", () => {
  expect(readingCost({ centsPerMinute: 2.5 }, 300)).toBe("under 1¢");
  expect(readingCost({ centsPerMinute: 2.5 }, 1200)).toBe("about 3¢");
  expect(readingCost({ centsPerMinute: 9 }, 12_000)).toBe("about $1.20");
});
