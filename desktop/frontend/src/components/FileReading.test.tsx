// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create, type StoreApi, type UseBoundStore } from "zustand";

interface Reading {
  status: string;
  source: string | null;
  text: string;
  at: number | null;
  parts: number[];
  held: boolean;
  progress: number;
  duration: number;
}

const calls = vi.hoisted(() => ({ read: vi.fn(), readFrom: vi.fn(), stop: vi.fn(), pause: vi.fn(), seekTo: vi.fn() }));
const stores = vi.hoisted(() => ({ tts: null as unknown as UseBoundStore<StoreApi<Reading>> }));
const files = vi.hoisted(() => ({}) as Record<string, string>);

vi.mock("../store/tts", () => {
  const idle = { status: "idle", source: null, text: "", at: null, parts: [], held: false, progress: 0, duration: 0 };
  stores.tts = create<Reading>((set) => ({
    ...idle,
    read: (spoken: { text: string }, source: string, _origin: null, from = 0) => {
      calls.read(spoken.text, source, from);
      set({ status: "playing", source, text: spoken.text, at: from, duration: 60 });
    },
    readFrom: calls.readFrom,
    stopReading: () => {
      calls.stop();
      set(idle);
    },
    togglePause: calls.pause,
    seekBack: vi.fn(),
    seekTo: calls.seekTo,
    skipPart: vi.fn(),
  }));
  return { useTTSStore: stores.tts };
});
vi.mock("../../bridge/commands", () => ({
  ReadProjectFile: (root: string, rel: string) => {
    const content = files[`${root}/${rel}`];
    return Promise.resolve({ content, binary: false, tooLarge: false, size: content.length, writable: true });
  },
  GitDiff: () => Promise.resolve(""),
  GitChangedFiles: () => Promise.resolve([]),
}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));
vi.mock("../highlight", () => ({
  getLang: () => "",
  ensureLang: () => Promise.resolve(false),
  tokenizeLines: () => Promise.resolve([]),
}));
vi.mock("./MonacoEditor", () => ({ MonacoEditor: () => null, MonacoDiffEditor: () => null }));
vi.mock("./OpenFileWithDropdown", () => ({ OpenFileWithDropdown: () => null }));
vi.mock("./ReadAloudOffer", () => ({ ReadAloudOffer: () => <span>offer</span> }));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] })) };
});

import { useSettingsStore } from "../store/settings";
import { useVoiceOffer } from "../store/voiceOffer";
import { FileViewerModal } from "./FileViewerModal";

const PLAN = "/app/plan.md";
const SOURCE = `file:${PLAN}`;
const TEXT = "Plan\nFirst words.\nRisks\nLast words.";

let root: Root;
const onClose = vi.fn();
const labelled = (label: string) => [...document.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`)];
const player = () => document.querySelector('[role="group"][aria-label="Reading aloud"]');
const sections = () => document.querySelector<HTMLButtonElement>('button[title="Go to a section"]')!;
const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const press = (init: KeyboardEventInit) =>
  act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })));

async function open(path = PLAN) {
  await act(async () =>
    root.render(<FileViewerModal open absPath={path} line={0} col={0} projectRoot="/app" onClose={onClose} />),
  );
  for (let i = 0; i < 4; i++) await act(async () => {});
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  Object.assign(files, {
    [PLAN]: "## Plan\n\nFirst words.\n\n```ts\nconst a = 1;\n```\n\n## Risks\n\nLast words.\n",
    "/app/other.md": "Something else.\n",
    "/app/main.ts": "const a = 1;\n",
  });
  useSettingsStore.setState({ ttsEnabled: true, experimentalTTS: true });
  useVoiceOffer.setState({ pending: null });
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  stores.tts.setState({ status: "idle", source: null });
});

describe("a Markdown file", () => {
  it("is read from its rendered page, without its code, until stopped", async () => {
    await open();
    expect(player()).toBeNull();
    await click(labelled("Read aloud")[0]);
    expect(calls.read).toHaveBeenCalledExactlyOnceWith(TEXT, SOURCE, 0);
    expect(player()).not.toBeNull();
    expect(document.body.textContent).toContain("Not read aloud");

    await click(labelled("Stop reading")[0]);
    expect(calls.stop).toHaveBeenCalledOnce();
    expect(player()).toBeNull();
    expect(document.body.textContent).not.toContain("Not read aloud");
  });

  it("is read from a heading, and goes on from another", async () => {
    await open();
    await click(labelled("Read from here")[1]);
    expect(calls.read).toHaveBeenCalledExactlyOnceWith(TEXT, SOURCE, TEXT.indexOf("Risks"));
    await click(labelled("Read from here")[0]);
    expect(calls.read).toHaveBeenCalledOnce();
    expect(calls.readFrom).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("names the section being heard, and goes to the one picked", async () => {
    await open();
    await click(labelled("Read aloud")[0]);
    expect(sections().textContent).toBe("Plan");
    act(() => stores.tts.setState({ at: TEXT.indexOf("Last") }));
    expect(sections().textContent).toBe("Risks");

    await click(sections());
    const rows = [...document.querySelectorAll("[data-context-menu] button")];
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Plan"), expect.stringContaining("Risks")]);
    await click(rows[0]);
    expect(calls.readFrom).toHaveBeenCalledExactlyOnceWith(0);
    expect(document.querySelector("[data-context-menu]")).toBeNull();
  });

  it("stays open when Escape closes the list of sections", async () => {
    await open();
    await click(labelled("Read aloud")[0]);
    await click(sections());
    await press({ key: "Escape" });
    expect(document.querySelector("[data-context-menu]")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await press({ key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("starts with the shortcut, which the chat behind it never gets", async () => {
    const behind = vi.fn();
    window.addEventListener("keydown", behind);
    await open();
    await press({ key: "l", code: "KeyL", metaKey: true, shiftKey: true });
    window.removeEventListener("keydown", behind);
    expect(calls.read).toHaveBeenCalledOnce();
    expect(behind).not.toHaveBeenCalled();
  });

  it("starts with the shortcut from what's selected", async () => {
    await open();
    const range = document.createRange();
    range.selectNodeContents([...document.querySelectorAll("p")].find((p) => p.textContent === "Last words.")!);
    window.getSelection()!.addRange(range);
    await press({ key: "l", code: "KeyL", metaKey: true, shiftKey: true });
    expect(calls.read).toHaveBeenCalledExactlyOnceWith(TEXT, SOURCE, TEXT.indexOf("Last"));
    window.getSelection()!.removeAllRanges();
  });

  it("stops when the viewer closes or shows another file", async () => {
    await open();
    await click(labelled("Read aloud")[0]);
    await open("/app/other.md");
    expect(calls.stop).toHaveBeenCalledOnce();

    await click(labelled("Read aloud")[0]);
    act(() => root.render(null));
    expect(calls.stop).toHaveBeenCalledTimes(2);
  });

  it("leaves a chat's reading alone", async () => {
    stores.tts.setState({ status: "playing", source: "an answer" });
    await open();
    expect(player()).toBeNull();
    act(() => root.render(null));
    expect(calls.stop).not.toHaveBeenCalled();
  });

  it("offers a voice where the player goes when there's none", async () => {
    await open();
    act(() =>
      useVoiceOffer.setState({ pending: { spoken: { text: TEXT, parts: [0] }, source: SOURCE, origin: null, from: 0 } }),
    );
    expect(document.body.textContent).toContain("offer");
    act(() => root.render(null));
    expect(useVoiceOffer.getState().pending).toBeNull();
  });
});

it("isn't offered for code, or with Read aloud off", async () => {
  await open("/app/main.ts");
  expect(labelled("Read aloud")).toEqual([]);
  useSettingsStore.setState({ ttsEnabled: false });
  await open();
  expect(labelled("Read aloud")).toEqual([]);
  expect(labelled("Read from here")).toEqual([]);
});
