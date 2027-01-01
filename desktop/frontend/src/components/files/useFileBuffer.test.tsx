// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({
  text: "",
  gone: false,
  changed: (_files: string[] | null) => {},
  beforeWrite: null as Promise<void> | null,
}));

vi.mock("../../notifications/toast", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));
vi.mock("../../../bridge/commands", () => ({
  ReadProjectFile: vi.fn(async (_root: string, path: string) => {
    if (disk.gone) throw `cannot read ${path}: No such file or directory (os error 2)`;
    return { content: disk.text, binary: false, tooLarge: false, size: disk.text.length, writable: true };
  }),
  WriteFileIfUnchanged: vi.fn(async (_path: string, expected: string, content: string) => {
    await disk.beforeWrite;
    if (disk.text !== expected) return { written: false, currentContent: disk.text };
    disk.text = content;
    return { written: true };
  }),
}));
vi.mock("../../hooks/useGitChanged", () => ({
  useGitChanged: (_root: string, onChanged: (files: string[] | null) => void) => {
    disk.changed = onChanged;
  },
}));

import { useFileBuffer } from "./useFileBuffer";

let container: HTMLDivElement;
let root: Root;
let buffer: ReturnType<typeof useFileBuffer>;

function Harness() {
  buffer = useFileBuffer("/p", true);
  return null;
}

const run = (fn: () => unknown) =>
  act(async () => {
    await fn();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const outside = (text: string) =>
  run(() => {
    disk.text = text;
    disk.changed(["a.ts"]);
  });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  disk.text = "one";
  disk.gone = false;
  disk.beforeWrite = null;
  container = document.createElement("div");
  root = createRoot(container);
  await run(() => root.render(<Harness />));
  await run(() => buffer.open("a.ts"));
});

afterEach(() => act(() => root.unmount()));

describe("useFileBuffer", () => {
  it("saves the draft of a file that isn't open, and keeps it when the disk moved on", async () => {
    await run(() => buffer.setDraft("mine"));
    await run(() => buffer.open("b.ts"));
    disk.text = "theirs";
    let result = "";
    await run(async () => (result = await buffer.saveDraft("a.ts")));
    expect(result).toBe("conflict");
    expect(buffer.conflict).toBeNull();
    expect([...buffer.dirtyPaths]).toEqual(["a.ts"]);
    disk.text = "one";
    await run(async () => (result = await buffer.saveDraft("a.ts")));
    expect([result, disk.text, buffer.dirtyPaths.size]).toEqual(["saved", "mine", 0]);
  });

  it("takes a formatter's rewrite that lands right after a save", async () => {
    await run(() => buffer.setDraft("two"));
    await run(() => buffer.save());
    await outside("two;");
    expect(buffer.value).toBe("two;");
    expect(buffer.conflict).toBeNull();
  });

  it("raises a conflict when that rewrite meets newer typing", async () => {
    await run(() => buffer.setDraft("two"));
    await run(() => buffer.save());
    await run(() => buffer.setDraft("two and more"));
    await outside("two;");
    expect(buffer.value).toBe("two and more");
    expect(buffer.conflict).toEqual({ path: "a.ts", theirs: "two;" });
  });

  it("has nothing to reconcile when only its own save changed the file", async () => {
    await run(() => buffer.setDraft("two"));
    await run(() => buffer.save());
    await run(() => buffer.setDraft("two and more"));
    await run(() => disk.changed(["a.ts"]));
    expect(buffer.value).toBe("two and more");
    expect(buffer.conflict).toBeNull();
  });

  it("waits for a save in flight before reading the disk", async () => {
    let land = () => {};
    disk.beforeWrite = new Promise((resolve) => (land = resolve));
    await run(() => buffer.setDraft("two"));
    await run(() => {
      void buffer.save();
      disk.changed(["a.ts"]);
    });
    await run(() => land());
    expect(disk.text).toBe("two");
    expect(buffer.value).toBe("two");
    expect(buffer.conflict).toBeNull();
  });

  it("closes a file that went away, and shows it again if it comes back first", async () => {
    disk.gone = true;
    await outside("one");
    expect(buffer.file?.error).toContain("(os error 2)");
    disk.gone = false;
    await outside("back");
    expect(buffer.file?.error).toBeNull();
    expect(buffer.value).toBe("back");
    await run(() => buffer.close());
    expect(buffer.file).toBeNull();
    await outside("later");
    expect(buffer.file).toBeNull();
  });
});
