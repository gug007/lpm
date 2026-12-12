// @vitest-environment happy-dom
import { act, createRef, type RefObject } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetFiles, hasUnsavedFiles, heldStack } from "../files/fileDrafts";
import { createDiffRowsStore, type DiffRowsStore } from "./diffPoolRows";
import type { DiffModels } from "./reviewSource";
import { heldRowsAnchor, useHeldStack } from "./useHeldStack";

vi.mock("./modelText", () => ({
  syncModelText: (model: { text: string }, text: string) => {
    model.text = text;
  },
}));

type Entry = { models: DiffModels | null; diskBaseline: string };
type Api = ReturnType<typeof useHeldStack>;

const KEY = "files-tab";

function entry(text: string, diskBaseline = text): Entry {
  const modified = { text, getValue: () => modified.text };
  return { models: { original: modified, modified } as unknown as DiffModels, diskBaseline };
}
const textOf = (e: Entry) => e.models!.modified.getValue();

let root: Root | null = null;

function mount(store: DiffRowsStore, entries: Map<string, Entry>) {
  const api = createRef<Api>() as RefObject<Api>;
  const entriesRef = { current: entries };
  function Harness() {
    api.current = useHeldStack(KEY, entriesRef, store, (path, patch) => store.getState().patch(path, patch));
    return null;
  }
  root = createRoot(document.createElement("div"));
  act(() => root!.render(<Harness />));
  return api.current;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  forgetFiles(KEY);
});

describe("a stack's held edits", () => {
  it("outlive a remount and come back dirty on their file", () => {
    const before = createDiffRowsStore();
    const edited = new Map([["a.ts", entry("mine\n", "disk\n")]]);
    const first = mount(before, edited);
    act(() => before.getState().patch("a.ts", { dirty: true }));
    expect(hasUnsavedFiles(KEY)).toBe(true);
    first.keep();
    act(() => root!.unmount());
    expect(heldStack(KEY).drafts.get("a.ts")).toEqual({ baseline: "disk\n", draft: "mine\n" });

    const after = createDiffRowsStore();
    const second = mount(after, new Map());
    second.take(() => true);
    expect(after.getState().dirtyPaths.has("a.ts")).toBe(true);
    expect(hasUnsavedFiles(KEY)).toBe(true);

    const rebuilt = entry("disk\n");
    second.restore("a.ts", rebuilt);
    expect(textOf(rebuilt)).toBe("mine\n");
    expect(rebuilt.diskBaseline).toBe("disk\n");
    expect(after.getState().rows["a.ts"]?.theirs).toBeUndefined();
  });

  it("raises the conflict when the file moved on disk meanwhile", () => {
    const store = createDiffRowsStore();
    const api = mount(store, new Map([["a.ts", entry("mine\n", "disk\n")]]));
    act(() => store.getState().patch("a.ts", { dirty: true }));
    api.keep();
    api.take(() => true);

    const rebuilt = entry("theirs\n");
    api.restore("a.ts", rebuilt);
    expect(textOf(rebuilt)).toBe("mine\n");
    expect(rebuilt.diskBaseline).toBe("disk\n");
    expect(store.getState().rows["a.ts"]).toMatchObject({ dirty: true, theirs: "theirs\n" });
  });

  it("drops a draft the disk already matches", () => {
    const store = createDiffRowsStore();
    const api = mount(store, new Map([["a.ts", entry("same\n", "disk\n")]]));
    act(() => store.getState().patch("a.ts", { dirty: true }));
    api.keep();
    api.take(() => true);

    api.restore("a.ts", entry("same\n"));
    expect(store.getState().dirtyPaths.size).toBe(0);
    expect(hasUnsavedFiles(KEY)).toBe(false);
  });

  it("leaves a draft for a file no longer listed held but not dirty", () => {
    const before = createDiffRowsStore();
    const first = mount(before, new Map([["gone.ts", entry("mine\n", "disk\n")]]));
    act(() => before.getState().patch("gone.ts", { dirty: true }));
    first.keep();
    act(() => root!.unmount());

    const after = createDiffRowsStore();
    const second = mount(after, new Map());
    second.take(() => false);
    expect(after.getState().dirtyPaths.size).toBe(0);
    second.keep();
    expect(heldStack(KEY).drafts.has("gone.ts")).toBe(true);
  });

  it("holds the reading position for the next mount", () => {
    const api = mount(createDiffRowsStore(), new Map());
    api.holdAnchor("b.ts", 42);
    expect(heldRowsAnchor(KEY)).toEqual({ paths: ["b.ts"], index: 0, offset: 42 });
    expect(heldRowsAnchor(undefined)).toBeNull();
  });
});
