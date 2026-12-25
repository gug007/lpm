// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const save = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return {
    ...Object.fromEntries(names.map((name) => [name, async () => null])),
    SaveClipboardImage: save,
  };
});

import { createInputTab, loadComposerDraft, saveComposerDraft } from "../store/composerDrafts";
import { TerminalComposer } from "./TerminalComposer";

const TERMINAL = "t1";
const older = { text: "[Image #1] older", images: { 1: "/pics/older.png" } };
let host: HTMLDivElement;
let root: Root;
let sent: (string | string[])[];

const editor = () => host.querySelector<HTMLElement>("[contenteditable]")!;

// What the prompt on screen holds: its words, and the file behind each picture.
const prompt = () => {
  const draft = loadComposerDraft(TERMINAL, TERMINAL)!;
  const tab = draft.tabs.find((t) => t.id === draft.activeTabId)!;
  return { text: tab.text, images: Object.fromEntries(tab.imagePaths) };
};

const press = (key: string) =>
  act(async () => {
    editor().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

const recallOlder = () => {
  const start = document.createRange();
  start.setStart(editor(), 0);
  start.collapse(true);
  getSelection()!.removeAllRanges();
  getSelection()!.addRange(start);
  return press("ArrowUp");
};

const pasteImage = () =>
  act(async () => {
    const file = new File(["x"], "shot.png", { type: "image/png" });
    const clipboardData = {
      items: [{ kind: "file", type: file.type, getAsFile: () => file }],
      files: [file],
      types: ["Files"],
      getData: () => "",
    };
    editor().dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData }));
  });

const type = (text: string) =>
  act(async () => {
    editor().append(text);
    editor().dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  });

const menu = (event: "lpm-menu-undo" | "lpm-menu-redo") =>
  act(async () => {
    window.dispatchEvent(new Event(event));
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const tab = createInputTab();
  saveComposerDraft(TERMINAL, { tabs: [tab], activeTabId: tab.id, history: [older] }, TERMINAL);
  sent = [];
  save.mockReset().mockResolvedValue("/pics/pasted.png");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <TerminalComposer
          terminalId={TERMINAL}
          historyKey={TERMINAL}
          projectName="web"
          shown
          focused
          targetLabel="Claude"
          terminals={[]}
          cwd="/"
          fontSize={13}
          canFork={false}
          onFork={vi.fn()}
          canForkCopy={false}
          onForkCopy={vi.fn()}
          onSubmit={(input) => sent.push(input) > 0}
          onFocusTerminal={vi.fn()}
          onDetachMemory={vi.fn()}
        />
      </QueryClientProvider>,
    ),
  );
  editor().focus();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("undo in the prompt box", () => {
  it("brings a pasted picture back", async () => {
    await pasteImage();
    await vi.waitFor(() => expect(prompt().images).toEqual({ 1: "/pics/pasted.png" }));
    await type(" look");
    await menu("lpm-menu-undo");
    expect(prompt()).toEqual({ text: "[Image #1]", images: { 1: "/pics/pasted.png" } });
    await menu("lpm-menu-undo");
    expect(prompt()).toEqual({ text: "", images: {} });
    await menu("lpm-menu-redo");
    expect(prompt()).toEqual({ text: "[Image #1]", images: { 1: "/pics/pasted.png" } });
  });

  it("keeps a recalled prompt's own picture where one was pasted under the same number", async () => {
    await pasteImage();
    await vi.waitFor(() => expect(prompt().images).toEqual({ 1: "/pics/pasted.png" }));
    await press("Enter");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await vi.waitFor(() => expect(prompt().text).toBe(""));

    await recallOlder();
    expect(prompt().images).toEqual({ 1: "/pics/pasted.png" });
    await recallOlder();
    expect(prompt()).toEqual(older);

    await type(" again");
    await menu("lpm-menu-undo");
    expect(prompt()).toEqual(older);
    await menu("lpm-menu-undo");
    expect(prompt()).toEqual({ text: "[Image #1]", images: { 1: "/pics/pasted.png" } });
    await menu("lpm-menu-redo");
    expect(prompt()).toEqual(older);
  });
});

describe("a prompt recalled while a pasted picture is still being saved", () => {
  let saved: (path: string) => void;
  let failed: () => void;

  beforeEach(async () => {
    save.mockReturnValue(
      new Promise((resolve, reject) => {
        saved = resolve;
        failed = () => reject(new Error("offline"));
      }),
    );
    await pasteImage();
    expect(prompt()).toEqual({ text: "[Image #1]", images: {} });
    await recallOlder();
    expect(prompt()).toEqual(older);
  });

  it("keeps its own picture once the pasted one is saved, which undo brings back", async () => {
    await act(async () => saved("/pics/pasted.png"));
    expect(prompt()).toEqual(older);
    await menu("lpm-menu-undo");
    expect(prompt()).toEqual({ text: "[Image #1]", images: { 1: "/pics/pasted.png" } });
  });

  it("keeps its own picture when the pasted one fails", async () => {
    await act(async () => failed());
    expect(prompt()).toEqual(older);
  });

  it("is sent without waiting for it", async () => {
    await press("Enter");
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(JSON.stringify(sent[0])).toContain("/pics/older.png");
  });
});
