// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  files: vi.fn(),
  lines: vi.fn(),
  discard: vi.fn(async () => "kept-1"),
  announce: vi.fn(),
  error: vi.fn(),
}));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  GitChangedFiles: mocks.files,
  GitFileLineCounts: mocks.lines,
  GitDiscardAll: mocks.discard,
}));
vi.mock("../gitDiscardUndo", async (original) => ({
  ...(await original<typeof import("../gitDiscardUndo")>()),
  announceDiscard: mocks.announce,
}));
vi.mock("../notifications/toast", () => ({ toast: { error: mocks.error } }));

import { DISCARD_KEPT_TEXT } from "../gitDiscardUndo";
import { DiscardAllDialog } from "./DiscardAllDialog";

const FILES = [
  { path: "src/Checkout.tsx", status: "modified", staged: false },
  { path: "notes.md", status: "untracked", staged: false },
];

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const onChanged = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.files.mockResolvedValue(FILES);
  mocks.lines.mockResolvedValue([{ path: "src/Checkout.tsx", added: 84, removed: 12 }]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const open = () =>
  act(async () =>
    root.render(<DiscardAllDialog open projectPath="/p/web" onClose={onClose} onChanged={onChanged} />),
  );
const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

describe("DiscardAllDialog", () => {
  it("lists every file with its line counts, and the undo", async () => {
    await open();
    const text = document.body.textContent ?? "";
    expect(text).toContain("Discard changes to 2 files?");
    expect(text).toContain("Checkout.tsx");
    expect(text).toContain("84");
    expect(text).toContain("12");
    expect(text).toContain("notes.md");
    expect(text).toContain(DISCARD_KEPT_TEXT);
  });

  it("discards, then closes with the undo offered", async () => {
    await open();
    await act(async () => button("Discard 2 files").click());
    expect(mocks.discard).toHaveBeenCalledWith("/p/web");
    expect(mocks.announce).toHaveBeenCalledWith("/p/web", "kept-1", "Discarded all changes", onChanged);
    expect(onClose).toHaveBeenCalled();
  });

  it("stays open when the discard fails", async () => {
    mocks.discard.mockRejectedValueOnce("locked");
    await open();
    await act(async () => button("Discard 2 files").click());
    expect(mocks.error).toHaveBeenCalledWith("Discard failed: locked");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("has nothing to discard in a clean project", async () => {
    mocks.files.mockResolvedValue([]);
    await open();
    expect(document.body.textContent).toContain("There are no changes to discard.");
    expect(button("Discard all").disabled).toBe(true);
  });
});
