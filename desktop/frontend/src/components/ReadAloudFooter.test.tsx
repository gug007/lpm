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
const goToReading = vi.hoisted(() => vi.fn());
const stores = vi.hoisted(() => ({ tts: null as unknown as UseBoundStore<StoreApi<Reading>> }));

vi.mock("../store/tts", () => {
  stores.tts = create<Reading>(() => ({
    status: "idle",
    source: null,
    origin: null,
    text: "",
parts: [], held: false,
    at: null,
    progress: 0,
    duration: 0,
  }));
  return { useTTSStore: (select: (s: object) => unknown) => stores.tts((s) => select({ ...s, ...calls })) };
});
vi.mock("../tts/goToReading", () => ({ goToReading }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("./ReadAloudOffer", () => ({ ReadAloudOffer: () => <p>offer</p> }));
vi.mock("./TTSSpeedMenu", () => ({ TTSSpeedMenu: () => <button type="button">1.5×</button> }));

import { useFooterReadAloud } from "../store/readAloudDock";
import { ComposerReadAloudBar } from "./ComposerReadAloudBar";
import { ReadAloudFooter } from "./ReadAloudFooter";

const TEXT = "The four reviews are running. I'll apply fixes once all of them report.";
const ORIGIN = { projectName: "storefront", terminalId: "t1", label: "Review fixes" };

let host: HTMLDivElement;
let root: Root;
const labelled = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const named = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text)) ?? null;
const player = () => host.querySelector('[role="group"][aria-label="Reading aloud"]');
const show = (node: React.ReactNode) => act(() => root.render(node));

function Footer() {
  return useFooterReadAloud() === "player" ? <ReadAloudFooter projectName="storefront" /> : null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(calls).forEach((c) => c.mockClear());
  goToReading.mockClear();
  stores.tts.setState({
    status: "playing",
    source: TEXT,
    origin: ORIGIN,
    text: TEXT,
parts: [0, TEXT.indexOf("I\'ll")], held: false,
    at: TEXT.indexOf("them"),
    progress: 40,
    duration: 31,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("names the chat being read, with the time and the controls", () => {
  show(<ReadAloudFooter projectName="storefront" />);
  expect(player()!.textContent).toContain("Review fixes");
  expect(player()!.textContent).toContain("0:12 / 0:31");
  act(() => labelled("Pause")!.click());
  expect(calls.togglePause).toHaveBeenCalled();
  act(() => labelled("Stop reading")!.click());
  expect(calls.stopReading).toHaveBeenCalled();

  act(() => stores.tts.setState({ status: "loading", duration: 0 }));
  expect(player()!.textContent).toContain("Preparing voice…");
  expect(labelled("Preparing voice")!.disabled).toBe(true);
});

it("opens the full controls, with the word being heard and the way back to the chat", () => {
  show(<ReadAloudFooter projectName="storefront" />);
  act(() => named("Review fixes")!.click());
  const panel = document.querySelector('[role="dialog"][aria-label="Reading aloud"]')!;
  expect(panel.textContent).toContain("I'll apply fixes once all of them report.");
  expect(panel.querySelector("mark")!.textContent).toBe("them");
  act(() => labelled("Back 5 seconds")!.click());
  expect(calls.seekBack).toHaveBeenCalledWith(5);

  act(() => named("Back to chat")!.click());
  expect(goToReading).toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"][aria-label="Reading aloud"]')).toBeNull();
});

it("says which project a reply read from another one is in", () => {
  show(<ReadAloudFooter projectName="api" />);
  act(() => named("Review fixes")!.click());
  expect(document.querySelector('[role="dialog"]')!.textContent).toContain("storefront");
});

it("reads a selection without a chat to go back to", () => {
  stores.tts.setState({ origin: null, source: null });
  show(<ReadAloudFooter projectName="storefront" />);
  expect(player()!.textContent).toContain("Reading aloud");
  act(() => named("Reading aloud")!.click());
  expect(named("Back to chat")).toBeNull();
});

it("stays away while a composer shows the reading, and while nothing is read", () => {
  show(
    <>
      <ComposerReadAloudBar docked terminalId="t1" projectName="app" />
      <Footer />
    </>,
  );
  expect(host.querySelectorAll('button[aria-label="Stop reading"]')).toHaveLength(1);

  show(
    <>
      <ComposerReadAloudBar docked={false} terminalId="t1" projectName="app" />
      <Footer />
    </>,
  );
  expect(player()!.textContent).toContain("Review fixes");

  act(() => stores.tts.setState({ status: "idle" }));
  expect(player()).toBeNull();
});

it("isn't there for a file, which is read in its viewer", () => {
  show(<Footer />);
  expect(player()).not.toBeNull();
  act(() => stores.tts.setState({ source: "file:/app/plan.md" }));
  expect(player()).toBeNull();
});
