// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  folders: vi.fn(),
  rename: vi.fn(async () => {}),
  star: vi.fn(async () => {}),
  remove: vi.fn(async () => null),
  clip: vi.fn(async (_text: string) => {}),
  toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock("../../bridge/commands", () => ({
  MessageHistoryQuery: mocks.query,
  MessageHistoryFolders: mocks.folders,
  MessageHistoryRenameFolder: mocks.rename,
  MessageHistoryToggleFavorite: mocks.star,
  MessageHistoryDelete: mocks.remove,
  SetClipboardText: mocks.clip,
  NotesReadFileAsInput: () => new Promise(() => {}),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
// Every row, where a list measuring itself without a layout would draw none.
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, start: index * 48 })),
    getTotalSize: () => count * 48,
    measureElement: () => {},
    scrollToIndex: () => {},
  }),
}));
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));

import { queryClient } from "../queryClient";
import { useAppStore } from "../store/app";
import type { HistoryMessage } from "../store/messageHistory";
import { useTerminalTargets } from "../store/terminalTargets";
import type { ProjectInfo } from "../types";
import { readClipboardPayload } from "./composerClipboard";
import { TerminalHistoryPopover } from "./TerminalHistoryPopover";

const row = (id: string, over: Partial<HistoryMessage> = {}): HistoryMessage => ({
  seq: 1,
  id,
  text: `Prompt ${id}`,
  projectName: "app",
  terminalId: "hk-claude",
  terminalLabel: "Claude",
  at: Date.now(),
  favorite: false,
  folderId: null,
  isDraft: false,
  images: {},
  ...over,
});

let container: HTMLDivElement;
let root: Root;
const onPick = vi.fn();
const onClose = vi.fn();
const show = vi.fn();

async function mount(rows: HistoryMessage[]) {
  mocks.query.mockResolvedValue(rows);
  mocks.folders.mockResolvedValue([{ id: "f1", name: "Reviews", count: 2 }]);
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <TerminalHistoryPopover
          containerRef={createRef()}
          style={undefined}
          terminalId="hk-claude"
          projectName="app"
          terminalLabel="Claude"
          onPick={onPick}
          onClose={onClose}
        />
      </QueryClientProvider>,
    );
  });
  await settle();
}

const settle = () => act(async () => new Promise((done) => setTimeout(done, 10)));
const rowOf = (text: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-history-row]")].find((r) => r.textContent?.includes(text))!;
const button = (label: string, within: ParentNode = document) =>
  [...within.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
const click = async (el: Element) => {
  await act(async () => (el as HTMLElement).click());
  await settle();
};
async function press(key: string, init: KeyboardEventInit = {}, el: Element = document.querySelector("input")!) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
  await settle();
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  for (const mock of [mocks.rename, mocks.star, mocks.remove, mocks.clip, onPick, onClose, show]) mock.mockClear();
  queryClient.clear();
  useAppStore.setState({
    projects: ["app", "api"].map((name) => ({ name, label: name })) as unknown as ProjectInfo[],
    focusProjectTerminal: show,
  });
  useTerminalTargets.setState({
    byProject: { api: [{ id: "t9", label: "Codex", emoji: "", historyKey: "hk-codex" }] },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("a prompt sent more than once", () => {
  it("says how often beside its tab, and one sent once doesn't", async () => {
    await mount([row("a", { sends: 12 }), row("b")]);
    expect(rowOf("Prompt a").textContent).toContain("sent 12 times");
    expect(rowOf("Prompt b").textContent).not.toContain("sent");
  });

  it("is starred and deleted in the scope it's listed in", async () => {
    await mount([row("a", { sends: 2 })]);
    await click(button("Mark as favorite"));
    expect(mocks.star.mock.calls).toEqual([["a", "project"]]);
    await click(button("All projects"));
    await click(button("Delete message"));
    expect(mocks.remove.mock.calls).toEqual([["a", "all"]]);
  });
});

describe("the tab a prompt was sent in", () => {
  it("is shown from its name while it's open, and the rest of the row picks the prompt", async () => {
    await mount([row("a", { projectName: "api", terminalId: "hk-codex", terminalLabel: "Codex" })]);
    await click(document.querySelector('[title="Show this tab"]')!);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(show.mock.calls).toEqual([["api", "t9"]]);
    expect(onPick).not.toHaveBeenCalled();
    await click(rowOf("Prompt a").querySelector("button")!);
    expect(onPick.mock.calls[0][0]).toBe("Prompt a");
  });

  it("is a plain name once it's closed", async () => {
    await mount([row("a", { projectName: "api", terminalId: "gone", terminalLabel: "Codex" })]);
    expect(rowOf("Prompt a").textContent).toContain("Codex");
    expect(document.querySelector('[title="Show this tab"]')).toBeNull();
    expect(container.textContent).not.toContain("show its tab");
  });
});

describe("copying a prompt", () => {
  it("copies its words, ticks the button and leaves the panel open", async () => {
    await mount([row("a")]);
    await click(button("Copy prompt"));
    expect(mocks.clip.mock.calls).toEqual([["Prompt a"]]);
    expect(button("Copied")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("brings its images into another prompt box", async () => {
    const written: Record<string, Blob>[] = [];
    vi.stubGlobal("ClipboardItem", class { constructor(items: Record<string, Blob>) { written.push(items); } });
    vi.spyOn(navigator.clipboard, "write").mockResolvedValue();
    const images = { "1": "/tmp/shot.png" };
    await mount([row("a", { text: "Fix [Image #1]", images })]);
    await click(button("Copy prompt"));
    const html = await written[0]["text/html"].text();
    const paste = { getData: (type: string) => (type === "text/html" ? html : "") } as unknown as DataTransfer;
    expect(readClipboardPayload(paste)).toEqual({ text: "Fix [Image #1]", images });
    expect(await written[0]["text/plain"].text()).toBe("Fix [Image #1]");
    vi.unstubAllGlobals();
  });
});

describe("a prompt folder", () => {
  const folder = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Reviews2")!;
  const menu = async () => {
    await act(async () => {
      folder().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 9, clientY: 9 }));
    });
  };

  it("opens from its icon too", async () => {
    await mount([row("a")]);
    await act(async () => folder().querySelector("svg")!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await settle();
    expect(mocks.query.mock.calls.at(-1)![0].collection).toBe("f1");
  });

  it("is renamed in place from its menu", async () => {
    await mount([row("a")]);
    await menu();
    await click(button("Rename"));
    const field = container.querySelector<HTMLInputElement>("[data-folder-input]")!;
    expect(field.value).toBe("Reviews");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Checks");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Enter", {}, field);
    expect(mocks.rename.mock.calls).toEqual([["f1", "Checks"]]);
    expect(folder()).toBeTruthy();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps its name when the new one is empty", async () => {
    await mount([row("a")]);
    await menu();
    await click(button("Rename"));
    const field = container.querySelector<HTMLInputElement>("[data-folder-input]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, " ");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Enter", {}, field);
    expect(mocks.rename).not.toHaveBeenCalled();
    expect(folder()).toBeTruthy();
  });

  it("asks before it's deleted, and leaves ↵ to its menu while that is open", async () => {
    await mount([row("a")]);
    await menu();
    await press("Enter");
    expect(onPick).not.toHaveBeenCalled();
    await click(button("Delete folder…"));
    expect(document.body.textContent).toContain("Delete “Reviews”?");
  });
});
