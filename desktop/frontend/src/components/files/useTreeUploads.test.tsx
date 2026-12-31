// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const drop = vi.hoisted(() => ({ fn: (_x: number, _y: number, _paths: string[]) => {} }));
vi.mock("../../../bridge/runtime", () => ({
  OnFileDrop: (fn: typeof drop.fn) => (drop.fn = fn),
  OnFileDropOff: vi.fn(),
}));

import { createTreeCursorStore } from "./treeCursor";
import type { TreeRow } from "./treeModel";
import { DROPPING_ATTR, ROW_PATH_ATTR, useTreeUploads } from "./useTreeUploads";

const row = (path: string, isDir: boolean): TreeRow => ({
  path,
  name: path,
  isDir,
  depth: 0,
  expanded: false,
  loading: false,
  error: null,
});
const items = [row("assets", true), row("src/a.ts", false), row("new.png", false)];
const store = createTreeCursorStore("enter");
const ensureVisible = vi.fn(() => true);
const send = vi.fn();
let root: Root;

function Probe({ arrived = [], takes = true }: { arrived?: string[]; takes?: boolean }) {
  const listRef = useRef<HTMLDivElement>(null);
  useTreeUploads({ listRef, cursorStore: store, items, ensureVisible, uploads: takes ? { arrived, send } : undefined });
  return (
    <div ref={listRef} id="list">
      {items.map((it) => (
        <span key={it.path} {...{ [ROW_PATH_ATTR]: it.path }} />
      ))}
    </div>
  );
}

const list = () => document.getElementById("list")!;
const rowOf = (path: string) => document.querySelector(`[${ROW_PATH_ATTR}="${path}"]`)!;
const under = (el: Element) => vi.spyOn(document, "elementFromPoint").mockReturnValue(el);
const over = () => {
  window.dispatchEvent(new CustomEvent("app:handleDragEnter"));
  window.dispatchEvent(new CustomEvent("app:handleDragOver", { detail: [1, 1] }));
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  send.mockClear();
});

it("drops into the folder under the pointer, a file's own folder, or the project's", () => {
  for (const [el, dir] of [
    [rowOf("assets"), "assets"],
    [rowOf("src/a.ts"), "src"],
    [list(), ""],
  ] as const) {
    under(el);
    drop.fn(1, 1, ["/tmp/a.png"]);
    expect(send).toHaveBeenLastCalledWith(dir, ["/tmp/a.png"]);
  }
  under(document.body);
  drop.fn(1, 1, ["/tmp/a.png"]);
  expect(send).toHaveBeenCalledTimes(3);
});

it("marks where the files would go while they are held over it", () => {
  under(rowOf("assets"));
  over();
  expect(store.getState().dropDir).toBe("assets");
  under(list());
  over();
  expect(store.getState().dropDir).toBeNull();
  expect(list().hasAttribute(DROPPING_ATTR)).toBe(true);
  window.dispatchEvent(new CustomEvent("app:handleDragLeave"));
  expect(list().hasAttribute(DROPPING_ATTR)).toBe(false);
});

it("selects what arrived", () => {
  act(() => root.render(<Probe arrived={["new.png"]} />));
  expect([...store.getState().arrived]).toEqual(["new.png"]);
  expect(ensureVisible).toHaveBeenLastCalledWith(2);
});

it("takes nothing where files can't be uploaded", () => {
  act(() => root.render(<Probe takes={false} />));
  under(list());
  drop.fn(1, 1, ["/tmp/a.png"]);
  expect(send).not.toHaveBeenCalled();
});
