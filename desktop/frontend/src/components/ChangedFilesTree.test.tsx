// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, key: index, start: 0, size: 26 })),
    getTotalSize: () => count * 26,
    measureElement: () => {},
    options: { scrollMargin: 0 },
  }),
}));
vi.mock("./DiffViewer", () => ({ DiffViewer: ({ diff }: { diff: string }) => <pre>{diff}</pre> }));

import { ChangedFilesTree } from "./ChangedFilesTree";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ChangedFilesTree", () => {
  it("opens a file's diff from the arrow as from its name", () => {
    const onClickFile = vi.fn();
    const noop = () => {};
    act(() =>
      root.render(
        <ChangedFilesTree
          scrollRef={{ current: container }}
          files={[{ path: "src/a.ts", status: "modified" } as never]}
          selected={new Set(["src/a.ts"])}
          collapsed={new Set()}
          expandedFile={null}
          diffContent=""
          diffLoading={false}
          busy={false}
          onToggleFile={noop}
          onSetSelection={noop}
          onToggleCollapse={noop}
          onClickFile={onClickFile}
          onDiscardFile={noop}
          onDiscardFolder={noop}
        />,
      ),
    );
    const arrow = container.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    act(() => arrow.click());
    expect(onClickFile).toHaveBeenCalledExactlyOnceWith("src/a.ts");
    expect(arrow.getAttribute("aria-expanded")).toBe("false");
  });
});
