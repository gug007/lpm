// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { useAppStore } from "../store/app";
import { useSettingsStore } from "../store/settings";
import { useVideoSettings } from "../store/videoSettings";
import { HERE, patchVideoSetup } from "../store/videoSetup";
import type { VideoQuality } from "../videoQuality";
import { ComposerAnswerButton } from "./ComposerAnswerButton";

const lesson = vi.hoisted(() => ({ url: "https://www.youtube.com/watch?v=lesson", open: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: lesson.open }));
vi.mock("../videoLesson", () => ({ VIDEO_LESSON_URL: lesson.url, VIDEO_LESSON_LENGTH: "2:06" }));
const gen = vi.hoisted(() => ({ keys: { gemini: true, openai: false, "google-cloud": false } }));
vi.mock("./videoSettings/videoSpeech", () => ({
  VIDEO_SPEECH: {
    models: async () => [
      {
        id: "gpt-4o-mini-tts",
        label: "GPT-4o mini TTS",
        provider: "openai",
        family: "Speech",
        blurb: "",
        centsPerMinute: 1.5,
        retires: null,
        replacedBy: null,
        key: "openai",
        keyLabel: "OpenAI",
        voices: [],
        defaultVoice: "marin",
        isDefault: true,
      },
    ],
    voices: async () => [],
    sample: async () => "",
  },
}));
vi.mock("./settings/generateCommands", () => ({
  LOCAL_GENERATE: {
    options: async () => ({
      imageModels: [
        { id: "nano-banana", label: "Nano Banana 2.1", provider: "Google", cost: "about 3¢" },
        { id: "gpt-image", label: "GPT Image 2", provider: "OpenAI", cost: "about 5¢" },
      ],
      defaultImageModel: "nano-banana",
      defaultLimit: 2,
    }),
    keys: async () => gen.keys,
  },
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  useSettingsStore.setState({ update: (partial) => Promise.resolve(void useSettingsStore.setState(partial)) });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  vi.useRealTimers();
  useVideoSettings.setState({ open: false });
  patchVideoSetup(HERE, { parts: null });
  useSettingsStore.setState({
    videoNarrator: undefined,
    videoCloudVoice: undefined,
    videoQuality: undefined,
    generateImageModel: undefined,
  });
});

function render(props: Partial<Parameters<typeof ComposerAnswerButton>[0]> = {}) {
  act(() =>
    root.render(<ComposerAnswerButton kind="video" on={false} onToggle={() => {}} offReason={null} agent="claude" {...props} />),
  );
}

function hover(): string {
  const trigger = host.querySelector("button")!.parentElement!;
  act(() => {
    trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
  });
  act(() => {
    vi.advanceTimersByTime(COMPOSER_TOOLTIP_DELAY_MS);
  });
  return card()?.textContent ?? "";
}

// The card is portaled to the body; the preview takes the pointer, so it has no
// tooltip role.
const card = () => document.querySelector(".tooltip-in");

describe("ComposerAnswerButton video card", () => {
  it("says how to turn it on, and once it's on how to go back", () => {
    render();
    expect(hover()).toContain("Click the camera or pick a quality to turn it on");
    render({ on: true });
    expect(card()!.textContent).toContain("Answer as a video");
    expect(card()!.textContent).toContain("Click the camera again for text");
  });

  it("ends on the voice on this Mac, free, by default", () => {
    render();
    expect(hover()).toContain("Heart · this Mac · free");
  });

  it("names the cloud voice and its price once it is picked", async () => {
    useSettingsStore.setState({ videoNarrator: "openai", videoCloudVoice: "cedar" });
    render();
    hover();
    await act(async () => {});
    expect(card()?.textContent).toContain("Cedar · voice about 2¢ a minute");
  });

  it("opens Video settings from the card", () => {
    render();
    hover();
    act(() => card()!.querySelector<HTMLElement>('[aria-label="Video settings"]')!.click());
    expect(useVideoSettings.getState().open).toBe(true);
  });

  it("opens the lesson on YouTube from the card", () => {
    render();
    hover();
    const link = [...card()!.querySelectorAll("button")].find((b) => b.textContent === "Watch the lesson · 2:06")!;
    act(() => link.click());
    expect(lesson.open).toHaveBeenCalledWith(lesson.url);
  });

  it("says why where it can't be used", () => {
    render({ offReason: "Videos record on a Mac" });
    expect(hover()).toBe("Videos record on a Mac");
  });
});

describe("the quality on the video card", () => {
  const option = (name: string) => [...card()!.querySelectorAll("button")].find((b) => b.textContent === name)!;
  const pick = (value: VideoQuality, on = true, onPick: (quality: VideoQuality) => void = () => {}) =>
    render({ on, quality: { value, onPick } });

  it("picks one for the next video and stays open", () => {
    const onPick = vi.fn();
    pick("normal", true, onPick);
    expect(hover()).toContain("Same explanation at every level");
    expect(card()!.textContent).toContain("On-screen text is checked");
    expect(card()!.textContent).toContain("Your default");
    expect(option("NormalMost videos").getAttribute("aria-pressed")).toBe("true");
    act(() => option("LowFastest").click());
    expect(onPick).toHaveBeenCalledWith("low");
    expect(card()).not.toBeNull();
    expect(useSettingsStore.getState().videoQuality).toBeUndefined();
  });

  it("has none picked while the answer is still text", () => {
    pick("normal", false);
    hover();
    expect(card()!.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    expect(card()!.textContent).toContain("Your default");
  });

  it("makes the one picked the default", () => {
    useSettingsStore.setState({ videoQuality: "high" });
    pick("low");
    expect(hover()).toContain("On-screen text isn't checked");
    act(() => option("Make default").click());
    expect(useSettingsStore.getState().videoQuality).toBe("low");
    expect(option("Make default")).toBeUndefined();
    expect(card()!.textContent).toContain("Your default");
  });

  it("saves nothing for the one it starts with", () => {
    useSettingsStore.setState({ videoQuality: "low" });
    pick("normal");
    hover();
    act(() => option("Make default").click());
    expect(useSettingsStore.getState().videoQuality).toBeUndefined();
    pick("low");
    expect(option("Make default")).toBeDefined();
  });

  it("leaves only Normal to a skill from before there was a choice", () => {
    patchVideoSetup(HERE, { parts: [{ id: "skill", ready: true, needsHomebrew: false, noQuality: true }] });
    pick("normal");
    expect(hover()).toContain("Update the explaincast skill to pick a quality");
    expect(option("LowFastest").disabled).toBe(true);
    expect(option("HighSharpest").disabled).toBe(true);
    expect(option("NormalMost videos").disabled).toBe(false);
  });
});

describe("ComposerAnswerButton off a Mac", () => {
  it("does nothing on a click", () => {
    const onToggle = vi.fn();
    render({ offReason: "Videos record on a Mac", onToggle });
    act(() => host.querySelector("button")!.click());
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe("ComposerAnswerButton image card", () => {
  async function hoverCard(): Promise<string> {
    hover();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    return card()?.textContent ?? "";
  }

  it("shows a prompt and the image it gets, then the model and its price", async () => {
    render({ kind: "image" });
    const text = await hoverCard();
    expect(text).toContain("A hero image for the pricing page");
    expect(text).toContain("generated/pricing-hero.png");
    expect(text).toContain("Generate image");
    expect(text).toContain("Nano Banana 2.1 · Google · about 3¢");
  });

  it("names the model picked in Settings, and says when its key isn't saved yet", async () => {
    useSettingsStore.setState({ generateImageModel: "gpt-image" });
    render({ kind: "image", on: true });
    const text = await hoverCard();
    expect(text).toContain("Generating an image");
    expect(text).toContain("Click the button again for a text answer.");
    expect(text).toContain("GPT Image 2 · add a key");
  });

  it("opens Settings › Images & speech from the card", async () => {
    render({ kind: "image" });
    await hoverCard();
    const settings = [...card()!.querySelectorAll("button")].find((b) => b.textContent === "Settings")!;
    act(() => settings.click());
    expect(useAppStore.getState()).toMatchObject({ view: "settings", settingsTab: "generate" });
  });
});
