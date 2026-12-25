// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OpenFile } from "./useFileBuffer";
import type { FileView } from "./useFileView";
import { isProsePath, useFileWrap } from "./useFileWrap";

const file = (path: string, over: Partial<OpenFile> = {}): OpenFile => ({
  path,
  loading: false,
  error: null,
  binary: false,
  tooLarge: false,
  size: 1,
  writable: true,
  baseline: "",
  ...over,
});

let root: Root;
let wrap: ReturnType<typeof useFileWrap>;

function Harness({ open, view, deleted }: { open: OpenFile | null; view: FileView; deleted: boolean }) {
  wrap = useFileWrap(open, view, deleted);
  return null;
}
const show = (open: OpenFile | null, view: FileView = "source", deleted = false) =>
  act(() => root.render(<Harness open={open} view={view} deleted={deleted} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("useFileWrap", () => {
  it("wraps text and not code, and remembers a choice for each", () => {
    show(file("AGENTS.md"));
    expect(wrap.on).toBe(true);
    show(file("src/a.ts"));
    expect(wrap.on).toBe(false);
    act(() => wrap.set!(true));
    expect(wrap.on).toBe(true);
    show(file("notes.txt"));
    act(() => wrap.set!(false));

    act(() => root.unmount());
    root = createRoot(document.createElement("div"));
    show(file("README.md"));
    expect(wrap.on).toBe(false);
    show(file("src/b.rs"));
    expect(wrap.on).toBe(true);
  });

  it("offers the choice only where lines of text show", () => {
    const offered = (...args: Parameters<typeof show>) => {
      show(...args);
      return wrap.set !== null;
    };
    expect(offered(null)).toBe(false);
    expect(offered(file("a.md"), "preview")).toBe(false);
    expect(offered(file("a.md"), "diff")).toBe(true);
    expect(offered(file("a.svg"))).toBe(true);
    expect(offered(file("a.svg"), "picture")).toBe(false);
    expect(offered(file("a.png", { binary: true }))).toBe(false);
    expect(offered(file("a.pdf"))).toBe(false);
    expect(offered(file("a.ts", { loading: true }))).toBe(false);
    expect(offered(file("a.ts", { tooLarge: true }))).toBe(false);
    expect(offered(file("a.ts", { error: "gone" }))).toBe(false);
    expect(offered(file("a.ts", { error: "gone" }), "diff", true)).toBe(true);
  });
});

it("takes notes, prompts and docs for text, and data for code", () => {
  for (const path of ["a.md", "docs/B.MARKDOWN", "x/prompt.txt", ".cursor/rules/a.mdc", "LICENSE", "docs/README"]) {
    expect(isProsePath(path), path).toBe(true);
  }
  for (const path of ["a.ts", "Makefile", ".gitignore", "data.csv", "app.log", "readme/a.ts"]) {
    expect(isProsePath(path), path).toBe(false);
  }
});
