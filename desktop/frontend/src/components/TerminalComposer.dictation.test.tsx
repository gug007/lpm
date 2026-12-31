// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const voice = vi.hoisted(() => ({
  heard: (_event: Record<string, unknown>) => {},
  start: vi.fn(async (..._args: unknown[]) => "api"),
  stop: vi.fn(async () => {}),
}));
vi.mock("../platform", async (original) => ({ ...(await original<typeof import("../platform")>()), isMac: true }));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  EventsOnReady: async (name: string, cb: (e: Record<string, unknown>) => void) => {
    if (name === "voice-to-text") voice.heard = cb;
    return () => {};
  },
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  const none = Object.fromEntries(names.map((name) => [name, async () => null]));
  return { ...none, AgentMentionComputers: async () => [], VoiceToTextAvailable: async () => true, VoiceToTextStart: voice.start, VoiceToTextStop: voice.stop };
});

import { useAppStore } from "../store/app";
import { useDictationStore } from "../store/dictation";
import type { ProjectInfo } from "../types";
import { mountComposer } from "./mountComposer";

let box: Awaited<ReturnType<typeof mountComposer>>;
const say = (event: Record<string, unknown>) => act(async () => voice.heard(event));
const preview = () => box.host.querySelector<HTMLElement>("[data-live-words]");

async function record(live: boolean) {
  await box.click(box.button("Dictate"));
  await say({ event: "state", state: "recording", model: { name: "Model", live } });
}

beforeEach(async () => {
  voice.start.mockClear();
  voice.stop.mockClear();
  document.execCommand = (_command, _ui, text) => {
    box.editor().append(text ?? "");
    box.editor().dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
    return true;
  };
  useAppStore.setState({ projects: [{ name: "api" }, { name: "web", label: "Web app" }] as ProjectInfo[] });
  box = await mountComposer({}, { text: "Please" });
});

afterEach(() => {
  useDictationStore.getState().dismiss();
  box.unmount();
});

it("sends the whole prompt once the words of a take stopped with Send are in", async () => {
  await record(false);
  await box.click(box.button("Insert and send"));
  expect(voice.stop).toHaveBeenCalledOnce();
  expect(box.sent).toEqual([]);
  await say({ event: "transcript", text: "run the tests" });
  await vi.waitFor(() => expect(box.sent).toEqual(["Please run the tests"]));
});

it("sends nothing when that take fails", async () => {
  await record(false);
  await box.click(box.button("Insert and send"));
  await say({ event: "error", code: "no_speech", message: "No speech detected." });
  expect(box.sent).toEqual([]);
  expect(box.host.textContent).toContain("No speech detected.");
  expect(box.prompt().text).toBe("Please");
});

it("listens for this project's names first", async () => {
  await record(false);
  const [projects, here] = voice.start.mock.calls[0] as [{ name: string; label: string }[], string];
  expect(projects.map((p) => p.label)).toEqual(["api", "Web app"]);
  expect(here).toBe("web");
});

it("shows a live model's words where they'll land, and keeps them out of the prompt", async () => {
  await record(true);
  expect(preview()).toBeNull();
  await say({ event: "partial", text: "run the tests and" });
  expect(preview()!.textContent).toBe("Please run the tests and");
  expect(preview()!.querySelector("span")!.textContent).toBe(" run the tests and");
  expect(box.prompt().text).toBe("Please");
  expect(box.editor().textContent).toBe("Please");
  await say({ event: "transcript", text: "Run the tests." });
  expect(preview()).toBeNull();
  expect(box.prompt().text).toBe("Please Run the tests.");
});

it("takes the grey words away when the take is cancelled", async () => {
  await record(true);
  await say({ event: "partial", text: "never mind" });
  await box.click(box.button("Cancel dictation"));
  expect(preview()).toBeNull();
  expect(box.prompt().text).toBe("Please");
});
