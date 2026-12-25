// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../../bridge/commands", () => ({ GitDiscardFiles: vi.fn(), GitRestoreDiscarded: vi.fn() }));

import { FilesDiscardDialog } from "./FilesDiscardDialog";
import type { DiscardTarget } from "./discardTarget";

let container: HTMLDivElement;
let root: Root;

function show(target: DiscardTarget) {
  act(() =>
    root.render(<FilesDiscardDialog target={target} busy={false} onCancel={() => {}} onConfirm={() => {}} />),
  );
  return document.body.textContent ?? "";
}

const folder = (count: number, added: number): DiscardTarget => ({
  path: "src/lib",
  isDir: true,
  paths: Array.from({ length: count }, (_, i) => `src/lib/${i}.ts`),
  added,
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("asks to delete a new file, by name", () => {
  const text = show({ path: "src/lib/stripe-webhook.ts", isDir: false, paths: ["src/lib/stripe-webhook.ts"], added: 1 });
  expect(text).toContain("Delete stripe-webhook.ts?");
  expect(text).toContain("src/lib/stripe-webhook.ts is a new file, so discarding it deletes it. You can undo this for 7 days");
  expect(text).toContain("Delete file");
});

it("asks to discard an edited file, as before", () => {
  const text = show({ path: "src/a.ts", isDir: false, paths: ["src/a.ts"], added: 0 });
  expect(text).toContain("Discard changes to src/a.ts? You can undo this");
  expect(text).not.toContain("Delete");
});

it("says how many of a folder's files are new and go", () => {
  expect(show(folder(3, 0))).toContain("Discard changes to 3 files in src/lib? You can undo");
  expect(show(folder(3, 1))).toContain("1 of them is new and will be deleted.");
  expect(show(folder(3, 2))).toContain("2 of them are new and will be deleted.");
  expect(show(folder(3, 3))).toContain("All 3 are new and will be deleted.");
  expect(show(folder(2, 2))).toContain("Both are new and will be deleted.");
  expect(show(folder(1, 1))).toContain("Discard changes to 1 file in src/lib? It is new and will be deleted.");
});
