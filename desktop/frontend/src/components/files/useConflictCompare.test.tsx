// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DiffConflictBanner } from "../review/DiffConflictBanner";
import type { FileConflict } from "./useFileBuffer";
import { useConflictCompare } from "./useConflictCompare";

let container: HTMLDivElement;
let root: Root;
let latest: ReturnType<typeof useConflictCompare>;

function Probe({ conflict, mine }: { conflict: FileConflict | null; mine: string }) {
  latest = useConflictCompare(conflict, mine);
  if (!conflict) return null;
  return (
    <DiffConflictBanner
      path={conflict.path}
      onOverwrite={vi.fn()}
      onUseTheirs={vi.fn()}
      onDismiss={vi.fn()}
      compare={latest}
    />
  );
}

const render = (theirs: string | null, mine: string, path = "src/a.ts") =>
  act(() => root.render(<Probe conflict={theirs === null ? null : { path, theirs }} mine={mine} />));
const compare = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Compare")!;

beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

it("says how many lines differ, and again when the file changes", () => {
  render("a\nb\nc\n", "a\nB\nC\n");
  expect(container.textContent).toContain("while you were editing. 2 lines differ.");
  render("a\nb\nC\n", "a\nB\nC\n");
  expect(container.textContent).toContain("1 line differs.");
});

it("compares until pressed again, or the conflict is over", () => {
  render("a\n", "b\n");
  expect(latest.on).toBe(false);
  act(() => compare().click());
  expect(latest).toMatchObject({ on: true, theirs: "a\n" });
  render("c\n", "b\n");
  expect(latest).toMatchObject({ on: true, theirs: "c\n" });
  act(() => compare().click());
  expect(latest.on).toBe(false);

  act(() => compare().click());
  render(null, "b\n");
  render("d\n", "b\n");
  expect(latest.on).toBe(false);
});
