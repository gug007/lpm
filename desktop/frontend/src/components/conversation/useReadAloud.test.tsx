// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { create, type StoreApi, type UseBoundStore } from "zustand";

type Reading = { status: string; source: string | null; at: number | null };

const calls = vi.hoisted(() => ({
  read: vi.fn(),
  stop: vi.fn(),
  mark: vi.fn(),
  clear: vi.fn(),
}));

const stores = vi.hoisted(() => ({
  tts: null as unknown as UseBoundStore<StoreApi<Reading>>,
  settings: null as unknown as UseBoundStore<StoreApi<{ ttsEnabled: boolean }>>,
}));

vi.mock("../../store/tts", () => {
  stores.tts = create<Reading>(() => ({ status: "idle", source: null, at: null }));
  const useTTSStore = (select: (s: object) => unknown) =>
    stores.tts((s) => select({ ...s, read: calls.read, stopReading: calls.stop }));
  return { useTTSStore: Object.assign(useTTSStore, { getState: stores.tts.getState, subscribe: stores.tts.subscribe }) };
});
vi.mock("../../store/settings", () => {
  stores.settings = create<{ ttsEnabled: boolean }>(() => ({ ttsEnabled: true }));
  return { useSettingsStore: (select: (s: { ttsEnabled: boolean }) => unknown) => stores.settings(select) };
});
vi.mock("../../tts/speechMarks", () => ({
  markSpeech: (_who: symbol, sentence: Range | null, word: Range) =>
    calls.mark(sentence?.toString() ?? null, word.toString()),
  clearSpeech: calls.clear,
}));

import { ConversationEntryActions } from "./ConversationEntryActions";
import { useReadAloud } from "./useReadAloud";

function Answer() {
  const shown = useRef<HTMLDivElement>(null);
  const read = useReadAloud(shown, "the answer", useRef(null));
  return (
    <>
      <div ref={shown}>
        <p>Hello there, world. Goodbye now.</p>
      </div>
      <ConversationEntryActions inline className="" actions={read ? [read] : []} />
    </>
  );
}

let host: HTMLDivElement;
let root: Root;
const button = () => host.querySelector<HTMLButtonElement>("button");

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.values(calls).forEach((c) => c.mockClear());
  stores.tts.setState({ status: "idle", source: null, at: null });
  stores.settings.setState({ ttsEnabled: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Answer />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("reads the answer as it shows, then offers to stop", () => {
  expect(button()!.getAttribute("aria-label")).toBe("Read aloud");
  act(() => button()!.click());
  expect(calls.read).toHaveBeenCalledWith("Hello there, world. Goodbye now.", "the answer");

  act(() => stores.tts.setState({ status: "playing", source: "the answer", at: 0 }));
  expect(button()!.getAttribute("aria-label")).toBe("Stop reading");
  act(() => button()!.click());
  expect(calls.stop).toHaveBeenCalledOnce();
});

it("marks the word being heard and its sentence, and clears them when it ends", () => {
  act(() => button()!.click());
  act(() => stores.tts.setState({ status: "playing", source: "the answer", at: 6 }));
  expect(calls.mark).toHaveBeenLastCalledWith("Hello there, world.", "there");
  act(() => stores.tts.setState({ at: 13 }));
  expect(calls.mark).toHaveBeenLastCalledWith(null, "world");
  act(() => stores.tts.setState({ at: 20 }));
  expect(calls.mark).toHaveBeenLastCalledWith("Goodbye now.", "Goodbye");

  act(() => stores.tts.setState({ status: "idle", source: null, at: null }));
  expect(calls.clear).toHaveBeenCalled();
});

it("leaves another answer's reading alone", () => {
  act(() => stores.tts.setState({ status: "playing", source: "another answer", at: 6 }));
  expect(button()!.getAttribute("aria-label")).toBe("Read aloud");
  expect(calls.mark).not.toHaveBeenCalled();
});

it("has no button until reading aloud is turned on", () => {
  act(() => stores.settings.setState({ ttsEnabled: false }));
  expect(button()).toBeNull();
});
