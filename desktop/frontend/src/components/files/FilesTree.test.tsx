// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../../bridge/runtime", () => ({ OnFileDrop: vi.fn(), OnFileDropOff: vi.fn() }));

import { isMac } from "../../platform";
import type { NameEditView } from "./FilesNameInput";
import { FilesTree } from "./FilesTree";
import { indexEntry } from "./filesFilter";
import { DRAFT_PATH } from "./treeEdits";
import type { Listing, TreeRow } from "./treeModel";
import type { Changes } from "./useChangedFiles";
import type { TreeEdits } from "./useTreeEdits";

let container: HTMLDivElement;
let root: Root;

const row = (path: string, isDir: boolean, depth: number): TreeRow => ({
  path,
  isDir,
  name: path.split("/").pop() ?? path,
  depth,
  expanded: isDir,
  loading: false,
  error: null,
});
const ROWS = [row("src", true, 0), row("src/a.ts", false, 1), row("src/b.ts", false, 1)];
const ROOT: Listing = { status: "ready", entries: [{ name: "src", isDir: true }] };
const NO_CHANGES: Changes = { status: "ready", files: [] };

function render(over: Partial<Parameters<typeof FilesTree>[0]> = {}) {
  const onActivate = vi.fn();
  const onCursorChange = vi.fn();
  const props = {
    rows: ROWS,
    rootListing: ROOT,
    changes: NO_CHANGES,
    decorations: new Map<string, string>(),
    ignoredPaths: new Set<string>(),
    changesOnly: false,
    allChanges: false,
    onAllChangesChange: vi.fn(),
    selectedPath: null,
    dirtyPaths: new Set<string>(),
    query: "",
    onQueryChange: vi.fn(),
    results: null,
    cursorRequest: null,
    filterFocusRequest: 0,
    onActivate,
    onToggleDir: vi.fn(),
    onRowMenu: vi.fn(),
    onDiscard: vi.fn(),
    onCursorChange,
    ...over,
  };
  act(() => root.render(<FilesTree {...props} />));
  const list = container.querySelector<HTMLElement>('[role="tree"]')!;
  const input = container.querySelector<HTMLInputElement>('input[aria-label="Filter files"]')!;
  return {
    list,
    input,
    onActivate,
    onCursorChange,
    rerender: (next: Partial<typeof props>) => act(() => root.render(<FilesTree {...props} {...next} />)),
  };
}

function press(target: Element, key: string) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

beforeEach(() => {
  Element.prototype.scrollIntoView ??= () => {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("FilesTree filter", () => {
  const results = [indexEntry("src/a.ts", false), indexEntry("src/b.ts", false)];

  it("hands Enter to a typed path first, with the best match for when it declines", () => {
    const onEnter = vi.fn((_opts: { openBest: () => void }) => true);
    const { input, onActivate, rerender } = render({ query: "/api", results, onEnter });
    press(input, "Enter");
    expect(onActivate).not.toHaveBeenCalled();
    onEnter.mock.calls[0][0].openBest();
    expect(onActivate).toHaveBeenCalledTimes(1);
    rerender({ query: "/api", results, onEnter: () => false });
    press(input, "Enter");
    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  // The tree lists src/a.ts first; b.ts is the best-ranked match.
  const ranked = [indexEntry("src/b.ts", false), indexEntry("src/a.ts", false)];
  const marked = () => {
    const rows = [...container.querySelectorAll('[role="treeitem"]')].filter((el) => el.textContent?.includes("Open"));
    return rows.map((el) => el.querySelector("span.truncate")!.textContent);
  };

  it("marks the match Enter opens while the box has focus, and lets the arrows move it", () => {
    const { list, input, onActivate } = render({ query: "ts", results: ranked, selectedPath: "src/a.ts" });
    expect(marked()).toEqual([]);
    act(() => input.focus());
    expect(marked()).toEqual(["b.ts"]);
    const at = input.getAttribute("aria-activedescendant")!;
    expect(document.getElementById(at)!.textContent).toContain("b.ts");
    press(input, "Enter");
    expect(onActivate).toHaveBeenLastCalledWith(expect.objectContaining({ path: "src/b.ts" }), { focusEditor: true });

    press(input, "ArrowDown");
    expect(document.activeElement).toBe(list);
    press(list, "ArrowUp");
    expect(marked()).toEqual(["a.ts"]);
    act(() => list.blur());
    expect(marked()).toEqual([]);
  });

  it("says which line Enter opens the file at", () => {
    const { input, rerender } = render({ query: "b.ts:15", results: ranked, openLine: 15 });
    act(() => input.focus());
    expect(container.querySelector('[role="tree"]')!.textContent).toContain("Open at line 15");
    rerender({ query: "b.ts", results: ranked, openLine: undefined });
    expect(container.querySelector('[role="tree"]')!.textContent).not.toContain("at line");
  });

  it("moves on from the marked match on the first arrow down", () => {
    const { list, input } = render({ query: "ts", results: [ranked[1], ranked[0]] });
    act(() => input.focus());
    expect(marked()).toEqual(["a.ts"]);
    press(input, "ArrowDown");
    expect(document.activeElement).toBe(list);
    expect(marked()).toEqual(["b.ts"]);
  });

  it("goes back to the best match with each thing typed, not when the files refresh", () => {
    const { list, input, rerender } = render({ query: "t", results: ranked });
    act(() => input.focus());
    press(input, "ArrowDown");
    press(list, "ArrowUp");
    expect(marked()).toEqual(["a.ts"]);
    rerender({ query: "t", results: [...ranked] });
    expect(marked()).toEqual(["a.ts"]);
    rerender({ query: "ts", results: ranked });
    expect(marked()).toEqual(["b.ts"]);
  });

  it("marks nothing while a typed path takes Enter", () => {
    const { input } = render({ query: "/api", results: ranked, pathRow: <p>the path</p> });
    act(() => input.focus());
    expect(marked()).toEqual([]);
    expect(input.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("shows a typed path above the matches, and alone when there are none", () => {
    const { rerender } = render({ query: "/api", results, pathRow: <p>the path</p> });
    expect(container.textContent).toContain("the path");
    expect(container.textContent).toContain("a.ts");
    rerender({ query: "/api", results: [], pathRow: <p>the path</p>, noMatches: <p>no matches</p> });
    expect(container.textContent).toContain("the path");
    expect(container.textContent).not.toContain("no matches");
    rerender({ query: "", results: null, pathRow: <p>the path</p> });
    expect(container.textContent).not.toContain("the path");
  });
});

describe("FilesTree on a folder outside the project", () => {
  const results = [indexEntry("src/a.ts", false)];
  const outside = (path: string, names: string[]) => ({
    path,
    rows: names.map((n) => ({ ...row(`${path}/${n}`, n.endsWith("/") || n === "..", 1), name: n, expanded: false })),
    note: null,
    onOpen: vi.fn(),
    onUp: vi.fn(),
  });

  it("lists it in place of the matches, and opens its rows itself", () => {
    const folder = outside("/var/log", ["..", "api/", "syslog"]);
    const { list, input, onActivate, rerender } = render({ query: "/var/log/", results, folder });
    expect(container.textContent).toContain("syslog");
    expect(container.textContent).not.toContain("a.ts");
    press(input, "ArrowDown");
    expect(document.activeElement).toBe(list);
    press(list, "ArrowRight");
    expect(folder.onOpen).toHaveBeenLastCalledWith(folder.rows[1]);
    press(list, "ArrowDown");
    press(list, "Enter");
    expect(folder.onOpen).toHaveBeenLastCalledWith(folder.rows[2]);
    press(list, "ArrowLeft");
    expect(folder.onUp).toHaveBeenCalledTimes(1);
    expect(onActivate).not.toHaveBeenCalled();
    rerender({ query: "", results: null, folder });
    expect(container.textContent).not.toContain("syslog");
  });

  it("moves the keyboard to the next folder's first entry, and back to the one it left", () => {
    const { list, input, onCursorChange, rerender } = render({
      query: "/var/log/",
      results,
      folder: outside("/var/log", ["..", "api"]),
    });
    press(input, "ArrowDown");
    rerender({ query: "/var/log/api/", results, folder: { ...outside("/var/log/api", []), note: { text: "Loading…" } } });
    expect(container.textContent).toContain("Loading…");
    rerender({ query: "/var/log/api/", results, folder: outside("/var/log/api", ["..", "error.log"]) });
    expect(onCursorChange).toHaveBeenLastCalledWith(expect.objectContaining({ path: "/var/log/api/error.log" }));
    press(list, "ArrowLeft");
    rerender({ query: "/var/log/", results, folder: outside("/var/log", ["..", "a", "api"]) });
    expect(onCursorChange).toHaveBeenLastCalledWith(expect.objectContaining({ path: "/var/log/api" }));
  });

  it("never trashes or offers a menu for what it lists", () => {
    const trash = vi.fn();
    const onRowMenu = vi.fn();
    const edits = { edit: null, pending: [], view: null, blocked: null, trash } as unknown as TreeEdits;
    const folder = outside("/var/log", ["syslog"]);
    const { list, input } = render({ query: "/var/log/", results, folder, edits, onRowMenu });
    press(input, "ArrowDown");
    act(() => {
      list.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Backspace", metaKey: isMac, ctrlKey: !isMac, bubbles: true }),
      );
      list.querySelector('[role="treeitem"]')!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    });
    expect(trash).not.toHaveBeenCalled();
    expect(onRowMenu).not.toHaveBeenCalled();
  });
});

describe("FilesTree keyboard", () => {
  it("moves focus from the list to the filter on /", () => {
    const { list, input } = render();
    act(() => list.focus());
    press(list, "/");
    expect(document.activeElement).toBe(input);
  });

  it("opens into the editor on Enter and previews on Space", () => {
    const { list, onActivate } = render();
    act(() => list.focus());
    press(list, "ArrowDown");
    press(list, "ArrowDown");
    press(list, "Enter");
    expect(onActivate).toHaveBeenLastCalledWith(ROWS[1], { focusEditor: true });
    press(list, " ");
    expect(onActivate).toHaveBeenLastCalledWith(ROWS[1], undefined);
  });

  it("reports the cursor row only while the list has focus", () => {
    const { list, onCursorChange } = render();
    act(() => list.focus());
    press(list, "ArrowDown");
    expect(onCursorChange).toHaveBeenLastCalledWith(ROWS[0]);
    act(() => list.blur());
    expect(onCursorChange).toHaveBeenLastCalledWith(null);
  });

  it("focuses and selects the filter when asked", () => {
    const { input, rerender } = render({ query: "tree" });
    const select = vi.spyOn(input, "select");
    rerender({ filterFocusRequest: 1 });
    expect(document.activeElement).toBe(input);
    expect(select).toHaveBeenCalled();
  });
});

describe("FilesTree changes only", () => {
  it("marks changed files with a letter and their folders with a dot", () => {
    render({
      decorations: new Map([
        ["src", "modified"],
        ["src/a.ts", "modified"],
        ["src/b.ts", "untracked"],
      ]),
    });
    const marks = [...container.querySelectorAll('[role="treeitem"] span[title]')].map(
      (el) => `${el.getAttribute("title")}:${el.textContent}`,
    );
    expect(marks).toEqual(["Contains changes:", "modified:M", "untracked:U"]);
  });

  it("says so when the working tree is clean", () => {
    const { list } = render({ changesOnly: true, rows: [] });
    expect(list.textContent).toContain("No uncommitted changes");
  });

  it("offers the whole diff stack above the changed files", () => {
    const changes: Changes = {
      status: "ready",
      files: [{ path: "src/a.ts", status: "modified" }],
    };
    const onAllChangesChange = vi.fn();
    const { rerender } = render({ changesOnly: true, changes, onAllChangesChange });
    const row = () =>
      container.querySelector<HTMLButtonElement>('button[title="Show every change as one diff"]');
    expect(row()!.textContent).toBe("View all changes1");
    act(() => row()!.click());
    expect(onAllChangesChange).toHaveBeenCalledWith(true);
    rerender({ allChanges: true });
    act(() => row()!.click());
    expect(onAllChangesChange).toHaveBeenLastCalledWith(false);
    rerender({ allChanges: false, changes: NO_CHANGES });
    expect(row()).toBe(null);
  });

  it("shows the git error instead of an empty list", () => {
    const { list } = render({
      changesOnly: true,
      rows: [],
      changes: { status: "error", message: "not a git repository" },
    });
    expect(list.textContent).toContain("not a git repository");
  });
});

describe("FilesTree edits", () => {
  const edits = (over: Partial<TreeEdits> = {}): TreeEdits => ({
    edit: null,
    view: null,
    pending: [],
    blocked: null,
    create: vi.fn(),
    rename: vi.fn(),
    trash: vi.fn(),
    ...over,
  });
  const draft = (over: Partial<NameEditView> = {}): NameEditView => ({
    path: DRAFT_PATH,
    initial: "",
    isDir: false,
    problem: null,
    goesTo: null,
    busy: false,
    onChange: vi.fn(),
    onCommit: vi.fn(),
    onBlur: vi.fn(),
    onCancel: vi.fn(),
    ...over,
  });
  const newFile = () => container.querySelector<HTMLButtonElement>('button[aria-label^="New file"]')!;
  const type = (input: HTMLInputElement, value: string) => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("makes a new file in the open file's folder from beside the filter", () => {
    const e = edits();
    render({ edits: e, selectedPath: "src/a.ts" });
    expect(newFile().getAttribute("aria-label")).toBe("New file in src");
    act(() => newFile().click());
    expect(e.create).toHaveBeenCalledWith("src", false);
  });

  it("makes it in the folder with the ring, or beside the file that has it", () => {
    const e = edits();
    const rows = [...ROWS, row("docs", true, 0), row("docs/x.md", false, 1), row("z.ts", false, 0)];
    const { list, input } = render({ edits: e, rows, selectedPath: "src/a.ts" });
    act(() => list.focus());
    for (let i = 0; i < 2; i++) press(list, "ArrowDown");
    expect(newFile().getAttribute("aria-label")).toBe("New file in docs");
    act(() => newFile().click());
    expect(e.create).toHaveBeenLastCalledWith("docs", false);

    press(list, "ArrowDown");
    act(() => newFile().focus());
    act(() => newFile().click());
    expect(e.create).toHaveBeenLastCalledWith("docs", false);

    act(() => list.focus());
    press(list, "End");
    expect(newFile().getAttribute("aria-label")).toBe("New file");
    act(() => newFile().click());
    expect(e.create).toHaveBeenLastCalledWith("", false);

    act(() => input.focus());
    act(() => newFile().click());
    expect(e.create).toHaveBeenLastCalledWith("src", false);
  });

  it("never makes one in a folder outside the project", () => {
    const e = edits();
    const folder = {
      path: "/var/log",
      rows: [row("/var/log/api", true, 1)],
      note: null,
      onOpen: vi.fn(),
      onUp: vi.fn(),
    };
    const { input } = render({ edits: e, query: "/var/log/", results: [], folder, selectedPath: "src/a.ts" });
    press(input, "ArrowDown");
    act(() => newFile().click());
    expect(e.create).toHaveBeenLastCalledWith("src", false);
  });

  it("offers no New file where the tree is read-only", () => {
    render({ edits: edits({ blocked: "Not here" }) });
    expect(newFile().disabled).toBe(true);
    act(() => root.unmount());
    root = createRoot(container);
    render();
    expect(newFile()).toBe(null);
  });

  it("names a new entry in a focused field at the top of its folder", () => {
    const view = draft();
    render({ edits: edits({ edit: { kind: "create", dir: "src", isDir: false }, view }) });
    const field = container.querySelector<HTMLInputElement>('input[aria-label="New file name"]')!;
    expect(document.activeElement).toBe(field);
    const items = [...container.querySelectorAll('[role="treeitem"]')];
    expect(items[1].contains(field)).toBe(true);
    type(field, "c.ts");
    expect(view.onChange).toHaveBeenLastCalledWith("c.ts");
    press(field, "Enter");
    expect(view.onCommit).toHaveBeenCalledWith("c.ts");
    press(field, "Escape");
    expect(view.onCancel).toHaveBeenCalled();
  });

  it("renames in place, with the name before the extension selected", () => {
    const view = draft({ path: "src/a.ts", initial: "a.ts" });
    render({ edits: edits({ edit: { kind: "rename", path: "src/a.ts", isDir: false }, view }) });
    const field = container.querySelector<HTMLInputElement>('input[aria-label="Rename a.ts"]')!;
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1]);
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(3);
  });

  it("shows what's wrong with the name under the field", () => {
    render({
      edits: edits({
        edit: { kind: "create", dir: "", isDir: true },
        view: draft({ isDir: true, problem: "src already exists" }),
      }),
    });
    expect(container.querySelector('[role="alert"]')!.textContent).toBe("src already exists");
    expect(container.querySelector("input[aria-invalid]")!.getAttribute("aria-invalid")).toBe("true");
  });

  it("hides what is on its way to the Trash", () => {
    const { list } = render({ edits: edits({ pending: ["src/a.ts"] }) });
    const names = [...list.querySelectorAll('[role="treeitem"] span.truncate')].map((el) => el.textContent);
    expect(names).toEqual(["src", "b.ts"]);
  });

  it("moves the cursor's row to the Trash on the chord", () => {
    const e = edits();
    const { list } = render({ edits: e });
    act(() => list.focus());
    press(list, "ArrowDown");
    press(list, "ArrowDown");
    act(() => {
      list.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Backspace",
          metaKey: isMac,
          ctrlKey: !isMac,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(e.trash).toHaveBeenCalledWith(ROWS[1]);
  });
});
