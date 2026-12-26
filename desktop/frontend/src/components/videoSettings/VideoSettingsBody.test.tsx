// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "../../store/settings";
import { useVideoSetup } from "../../store/videoSetup";
import type { VideoSetupPart } from "../../videoSetup";
import { VideoSettingsBody } from "./VideoSettingsBody";

vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  isMac: true,
}));
const info = { keys: { openai: false, gemini: false, "google-cloud": false }, videosDir: "/Users/me/Movies/explaincast" };
const voice = (id: string, note = "") => ({ id, name: id, note, language: null });
const MODELS = [
  {
    id: "gpt-4o-mini-tts",
    label: "GPT-4o mini TTS",
    provider: "openai",
    family: "Speech",
    blurb: "Steerable",
    centsPerMinute: 1.5,
    retires: "2027-01-06",
    replacedBy: "gpt-realtime-2.1-mini",
    key: "openai",
    keyLabel: "OpenAI",
    voices: [voice("alloy"), voice("cedar", "recommended"), voice("marin", "recommended")],
    defaultVoice: "marin",
    isDefault: true,
  },
  {
    id: "gemini-3.8-flash-tts",
    label: "Gemini 3.8 Flash TTS",
    provider: "google",
    family: "Gemini",
    blurb: "Natural",
    centsPerMinute: 2.7,
    retires: null,
    replacedBy: null,
    key: "gemini",
    keyLabel: "Google Gemini",
    voices: [voice("Kore", "Firm"), voice("Puck", "Upbeat")],
    defaultVoice: "Kore",
    isDefault: true,
  },
];
// What the window's own setup check finds: the parts each test starts with.
let newer: VideoSetupPart[] | null = null;
const found = (): VideoSetupPart[] | null => newer ?? useVideoSetup.getState().parts;
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {} }));
vi.mock("../../../bridge/commands", () => ({
  VideoSettingsInfo: () => Promise.resolve(info),
  VideoSetupCheck: () => Promise.resolve(found()),
  VideoVoiceSample: () => Promise.resolve(""),
  VideoSetKey: () => Promise.resolve(),
  VideoClearKey: () => Promise.resolve(),
  VideoVoices: () => Promise.resolve([]),
  OpenPathInDefaultApp: () => Promise.resolve(),
  SpeechModels: () => Promise.resolve(MODELS),
  SpeechVoices: () => Promise.resolve([]),
  SpeechSample: () => Promise.resolve(""),
}));

const ready = (id: VideoSetupPart["id"]): VideoSetupPart => ({ id, ready: true, needsHomebrew: false });

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  newer = null;
  useVideoSetup.setState({ parts: [ready("skill"), ready("ffmpeg"), ready("voice")], running: false });
  useSettingsStore.setState({ update: (partial) => Promise.resolve(void useSettingsStore.setState(partial)) });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  useSettingsStore.setState({
    videoNarrator: undefined,
    videoCloudVoice: undefined,
    videoLocalVoice: undefined,
    videoGoogleModel: undefined,
    videoGoogleVoice: undefined,
    videoQuality: undefined,
  });
});

async function render() {
  await act(async () => root.render(<VideoSettingsBody onDone={() => {}} />));
}

const NARRATOR: Record<string, string> = { "On this Mac": "local", OpenAI: "openai", Google: "google" };
const card = (name: string) => host.querySelector<HTMLButtonElement>(`[role="radio"][data-narrator="${NARRATOR[name]}"]`)!;
const text = () => host.textContent ?? "";

describe("Video settings", () => {
  it("shows the Mac voice by name, with no key field and ready to record", async () => {
    await render();
    expect(card("On this Mac").getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("Installed · about 1 GB");
    expect(host.querySelector("select")?.selectedOptions[0].textContent).toBe("Heart · American female");
    expect(host.querySelector('input[type="password"]')).toBeNull();
    expect(text()).toContain("Ready to record");
    expect(text()).toContain("Videos folder");
  });

  it("asks for the key once the cloud voice is picked, priced with its model", async () => {
    await render();
    expect(card("OpenAI").textContent).toContain("≈\u00a0$0.021 a minute");
    expect(card("OpenAI").textContent).toContain("GPT-4o mini TTS");
    await act(async () => card("OpenAI").click());
    expect(useSettingsStore.getState().videoNarrator).toBe("openai");
    expect(host.querySelector('input[type="password"]')).not.toBeNull();
    expect(text()).toContain("Needed");
    expect(text()).toContain("Stops working Jan 6, 2027");
    expect(text()).toContain("Add your OpenAI key to use this voice");
    expect(host.querySelector('[aria-label="Save your key to hear it"]')).not.toBeNull();
  });

  it("offers Google's voices with their key, and says who times the words", async () => {
    await render();
    expect(card("Google").textContent).toContain("Gemini 3.8 Flash TTS");
    expect(card("Google").textContent).toContain("Words timed on this Mac");
    await act(async () => card("Google").click());
    expect(useSettingsStore.getState().videoNarrator).toBe("google");
    expect(text()).toContain("Google Gemini API key");
    expect(text()).toContain("Word timing");
    expect(text()).toContain("Timed on this Mac, English only");
    expect(text()).toContain("Add your Google Gemini key to use this voice");
  });

  it("moves between the three narrators with the arrow keys", async () => {
    await render();
    const group = host.querySelector('[role="radiogroup"]')!;
    await act(async () => group.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
    expect(useSettingsStore.getState().videoNarrator).toBe("google");
    await act(async () => group.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(useSettingsStore.getState().videoNarrator).toBe("local");
  });

  it("sets the quality new videos start with, saying what it changes", async () => {
    const level = (name: string) =>
      [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Video quality"] button')].find((b) => b.textContent === name)!;
    await render();
    expect(level("Normal").getAttribute("aria-pressed")).toBe("true");
    expect(text()).toContain("Checked when done");
    await act(async () => level("Low").click());
    expect(useSettingsStore.getState().videoQuality).toBe("low");
    expect(text()).toContain("Fastest to make, for a first look");
    expect(text()).toContain("Skips the pauses");
    expect(text()).toContain("Not checked");
    await act(async () => level("Normal").click());
    expect(useSettingsStore.getState().videoQuality).toBeUndefined();
  });

  it("leaves only Normal with an explaincast from before qualities", async () => {
    useSettingsStore.setState({ videoQuality: "high" });
    useVideoSetup.setState({ parts: [{ ...ready("skill"), noQuality: true }, ready("ffmpeg"), ready("voice")] });
    await render();
    const levels = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Video quality"] button')];
    expect(levels.map((b) => b.disabled)).toEqual([true, false, true]);
    expect(levels[1].getAttribute("aria-pressed")).toBe("true");
    expect(text()).toContain("Update the explaincast skill to pick a quality");
  });

  it("has every quality once lpm has updated an old explaincast", async () => {
    useVideoSetup.setState({ parts: [{ ...ready("skill"), noQuality: true }, ready("ffmpeg"), ready("voice")] });
    newer = [ready("skill"), ready("ffmpeg"), ready("voice")];
    await render();
    const levels = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Video quality"] button')];
    expect(levels.map((b) => b.disabled)).toEqual([false, false, false]);
  });

  it("sends the window to setup when parts are missing", async () => {
    useVideoSetup.setState({ parts: [ready("skill"), { ...ready("ffmpeg"), ready: false }, { ...ready("voice"), ready: false }] });
    await render();
    expect(text()).toContain("2 parts to install");
    expect(text()).toContain("Set up…");
    expect(text()).toContain("About 1 GB to download, once");
    expect(host.querySelector('[aria-label="Install the local voice to hear it"]')).not.toBeNull();
  });
});
