// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pick = vi.hoisted(() => vi.fn<() => Promise<string[]>>());
vi.mock("../../bridge/runtime", () => ({ EventsEmit: () => {}, EventsOn: () => () => {} }));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return { ...Object.fromEntries(names.map((name) => [name, async () => null])), PickFiles: pick };
});

import { caretOffsetInSerialized, placeCaretAtSerializedOffset } from "../components/composerEditor";
import { useComposerAttach } from "./useComposerAttach";

let host: HTMLDivElement;
let root: Root;
let prompt: string;
let locked: boolean;
let added: { paths: string[]; caret: number | null }[];
let attach: () => Promise<void>;

const field = () => host.querySelector<HTMLElement>("[contenteditable]")!;

function Box() {
  const editorRef = useRef<HTMLDivElement>(null);
  attach = useComposerAttach({
    editorRef,
    promptId: () => prompt,
    locked: () => locked,
    add: (paths) => added.push({ paths, caret: caretOffsetInSerialized(field()) }),
  });
  return <div ref={editorRef} contentEditable suppressContentEditableWarning />;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  prompt = "p1";
  locked = false;
  added = [];
  pick.mockReset().mockResolvedValue(["/a/two.png", "/a/one.txt"]);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<Box />));
  field().append("look at this");
  field().focus();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("useComposerAttach", () => {
  it("adds what was picked, in order, where the cursor was", async () => {
    placeCaretAtSerializedOffset(field(), 5);
    const done = attach();
    getSelection()!.removeAllRanges();
    await done;
    expect(added).toEqual([{ paths: ["/a/two.png", "/a/one.txt"], caret: 5 }]);
  });

  it("adds to the prompt on screen when it changed meanwhile", async () => {
    placeCaretAtSerializedOffset(field(), 5);
    const done = attach();
    prompt = "p2";
    placeCaretAtSerializedOffset(field(), 12);
    await done;
    expect(added[0].caret).toBe(12);
  });

  it("adds nothing when the dialog is cancelled or can't open", async () => {
    pick.mockResolvedValueOnce([]);
    await attach();
    pick.mockRejectedValueOnce(new Error("no dialog"));
    await attach();
    expect(added).toEqual([]);
  });

  it("opens one dialog at a time, and none while the field is locked", async () => {
    await Promise.all([attach(), attach()]);
    expect(pick).toHaveBeenCalledTimes(1);
    locked = true;
    await attach();
    expect(pick).toHaveBeenCalledTimes(1);
  });
});
