// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../hooks/useSpeechModels", () => ({ useSpeechModels: () => null }));

const { MACHINE } = await import("../../machineWords");
const { useSettingsStore } = await import("../../store/settings");
const { closeVideoSettings, useVideoSettings } = await import("../../store/videoSettings");
const { VideoAnswersRow } = await import("./VideoAnswersRow");

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() => root.render(<VideoAnswersRow />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  closeVideoSettings();
  useSettingsStore.setState({ videoNarrator: undefined, videoCloudVoice: undefined, videoQuality: undefined });
});

describe("the Video answers row", () => {
  it("says who narrates and at what quality", () => {
    expect(container.textContent).toContain(`from ${MACHINE.thisMachine} · Normal quality`);
    act(() => useSettingsStore.setState({ videoNarrator: "openai", videoCloudVoice: "marin", videoQuality: "high" }));
    expect(container.textContent).toContain("Marin narrates, from OpenAI · High quality");
  });

  it("opens the window the hover card opens", () => {
    act(() => container.querySelector("button")!.click());
    expect(useVideoSettings.getState().open).toBe(true);
  });
});
