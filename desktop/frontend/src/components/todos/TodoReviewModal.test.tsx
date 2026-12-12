// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetFiles, heldFiles, holdFiles } from "../files/fileDrafts";

const pane = vi.hoisted(() => ({ dirty: 0, tabIds: [] as string[] }));

vi.mock("../files/FilesPane", () => ({
  FilesPane: ({ tabId, onDirtyChange }: { tabId: string; onDirtyChange?: (n: number) => void }) => {
    pane.tabIds.push(tabId);
    useEffect(() => onDirtyChange?.(pane.dirty), [onDirtyChange]);
    return <p>diff</p>;
  },
}));

const { TodoReviewModal } = await import("./TodoReviewModal");

const done: (() => void)[] = [];
afterEach(() => {
  done.splice(0).forEach((undo) => undo());
  new Set(pane.tabIds).forEach(forgetFiles);
  pane.tabIds = [];
});

async function review(root: string, dirty: number) {
  pane.dirty = dirty;
  const onClose = vi.fn();
  const el = document.createElement("div");
  document.body.appendChild(el);
  const r = createRoot(el);
  await act(async () =>
    r.render(<TodoReviewModal projectName="app-2" projectRoot={root} title="Changes in app-2" onClose={onClose} />),
  );
  done.push(() => {
    act(() => r.unmount());
    el.remove();
  });
  return onClose;
}

function escape() {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

function button(name: string) {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent === name);
  if (!b) throw new Error(`no ${name} button`);
  act(() => b.click());
}

describe("TodoReviewModal", () => {
  it("closes on Esc when nothing is unsaved", async () => {
    const onClose = await review("/w/app-2", 0);
    escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("asks before Esc throws unsaved edits away", async () => {
    const onClose = await review("/w/app-2", 1);
    escape();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Discard unsaved edits?");

    button("Keep editing");
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Discard unsaved edits?");

    escape();
    button("Discard & close");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("holds each copy's drafts apart", async () => {
    await review("/w/app-2", 0);
    await review("/w/app-3", 0);
    const [two, three] = pane.tabIds.filter((id, i, all) => all.indexOf(id) === i);
    expect(two).not.toBe(three);

    holdFiles(two, { path: "config.ts", buffers: new Map([["config.ts", { baseline: "a", draft: "b" }]]) });
    expect(heldFiles(three)).toBeUndefined();
  });
});
