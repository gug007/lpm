// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { create, type StoreApi, type UseBoundStore } from "zustand";

type Reading = {
  status: string;
  source: string | null;
  origin: { projectName: string; terminalId: string; label: string } | null;
  text: string;
  parts: number[];
  held: boolean;
  at: number | null;
  progress: number;
  duration: number;
};

const calls = vi.hoisted(() => ({
  togglePause: vi.fn(),
  seekBack: vi.fn(),
  seekTo: vi.fn(),
  skipPart: vi.fn(),
  stopReading: vi.fn(),
}));
const stores = vi.hoisted(() => ({ tts: null as unknown as UseBoundStore<StoreApi<Reading>> }));

vi.mock("../store/tts", () => {
  stores.tts = create<Reading>(() => ({ status: "idle", source: null, origin: null, text: "", parts: [], held: false, at: null, progress: 0, duration: 0 }));
  return { useTTSStore: (select: (s: object) => unknown) => stores.tts((s) => select({ ...s, ...calls })) };
});
const goToReading = vi.hoisted(() => vi.fn());
vi.mock("../tts/goToReading", () => ({ goToReading }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("./ReadAloudOffer", () => ({ ReadAloudOffer: () => <p>offer</p> }));
vi.mock("./TTSSpeedMenu", () => ({ TTSSpeedMenu: () => <button type="button">1.5×</button> }));

import { useVoiceOffer } from "../store/voiceOffer";
import { chordLabel } from "../keys";
import { ComposerReadAloudBar } from "./ComposerReadAloudBar";

const TEXT = "The four reviews are running. I'll apply fixes once all of them report.";

let host: HTMLDivElement;
let root: Root;
const labelled = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const bar = () => host.querySelector('[role="group"][aria-label="Reading aloud"]');
const show = (node: React.ReactNode) => act(() => root.render(node));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(calls).forEach((c) => c.mockClear());
  stores.tts.setState({ status: "playing", source: null, origin: null, text: TEXT, parts: [0, TEXT.indexOf("I\'ll")], held: false, at: TEXT.indexOf("them"), progress: 40, duration: 31 });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("shows the sentence being heard, the time and the controls", () => {
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(host.textContent).toContain("Reading");
  expect(host.textContent).toContain("I'll apply fixes once all of them report.");
  expect(host.textContent).toContain("0:12 / 0:31");
  act(() => labelled("Pause")!.click());
  expect(calls.togglePause).toHaveBeenCalled();
  act(() => labelled("Back 5 seconds")!.click());
  expect(calls.seekBack).toHaveBeenCalledWith(5);
  act(() => labelled("Stop reading")!.click());
  expect(calls.stopReading).toHaveBeenCalled();

  act(() => stores.tts.setState({ status: "paused" }));
  expect(host.textContent).toContain("Paused");
  expect(labelled("Resume")).not.toBeNull();
});

const hint = (name: string) => {
  act(() => void labelled(name)!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  const shown = document.querySelector("[role=tooltip]")?.textContent;
  act(() => void labelled(name)!.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })));
  return shown;
};

it("says the key of each button as it's hovered", () => {
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(hint("Pause")).toBe(`Pause  ·  ${chordLabel({ key: "p", meta: true, shift: true })}`);
  expect(hint("Stop reading")).toBe(`Stop reading  ·  ${chordLabel({ key: "s", meta: true, shift: true })}`);
  act(() => stores.tts.setState({ status: "paused" }));
  expect(hint("Resume")).toBe(`Resume  ·  ${chordLabel({ key: "p", meta: true, shift: true })}`);
  act(() => stores.tts.setState({ status: "loading" }));
  expect(hint("Preparing voice")).toBe("Preparing voice");
});

it("waits on the voice without a time to show", () => {
  stores.tts.setState({ status: "loading", at: null, progress: 0, duration: 0 });
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(host.textContent).toContain("Preparing voice…");
  expect(labelled("Preparing voice")!.disabled).toBe(true);
  expect(host.textContent).not.toContain("/");
});

it("shows only in a composer in front, and only while reading", () => {
  show(<ComposerReadAloudBar docked={false} terminalId="t1" projectName="app" />);
  expect(bar()).toBeNull();
  stores.tts.setState({ status: "idle" });
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(bar()).toBeNull();
});

it("says whose reply it is in another tab, and goes to it", () => {
  stores.tts.setState({ origin: { projectName: "docs-site", terminalId: "t9", label: "Claude" }, source: "m1" });
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(host.textContent).toContain("ReadingClaude in docs-site");
  act(() => labelled("Show in chat")!.click());
  expect(goToReading).toHaveBeenCalled();

  show(<ComposerReadAloudBar docked terminalId="t9" projectName="docs-site" />);
  expect(host.textContent).not.toContain("Claude");
});

it("offers a voice in the player's place, only while there's none to read with", () => {
  stores.tts.setState({ status: "idle" });
  const at = <ComposerReadAloudBar docked terminalId="t1" projectName="app" />;
  show(at);
  expect(host.textContent).toBe("");
  const pending = { spoken: { text: TEXT, parts: [0] }, source: null, origin: null, from: 0 };
  act(() => useVoiceOffer.setState({ pending }));
  expect(host.textContent).toBe("offer");
  act(() => stores.tts.setState({ status: "loading" }));
  expect(bar()).not.toBeNull();
  act(() => useVoiceOffer.setState({ pending: null }));
});

it("leaves a file's reading and its offer to the file viewer", () => {
  stores.tts.setState({ source: "file:/app/plan.md" });
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(host.textContent).toBe("");
  const pending = { spoken: { text: TEXT, parts: [0] }, source: "file:/app/plan.md", origin: null, from: 0 };
  act(() => {
    stores.tts.setState({ status: "idle", source: null });
    useVoiceOffer.setState({ pending });
  });
  expect(host.textContent).toBe("");
  act(() => useVoiceOffer.setState({ pending: null }));
});

it("goes on to the next paragraph, dimmed in the last one", () => {
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(labelled("Next paragraph")!.disabled).toBe(true);
  act(() => stores.tts.setState({ at: 0 }));
  act(() => labelled("Next paragraph")!.click());
  expect(calls.skipPart).toHaveBeenCalledOnce();
});

it("says it's quiet only while the reader dictates", () => {
  stores.tts.setState({ status: "paused", held: true });
  show(<ComposerReadAloudBar docked terminalId="t1" projectName="app" />);
  expect(host.textContent).toContain("Paused while you dictate");
  act(() => stores.tts.setState({ held: false }));
  expect(host.textContent).not.toContain("while you dictate");
});
