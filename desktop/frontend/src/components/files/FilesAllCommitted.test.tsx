// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FilesAllCommitted } from "./FilesAllCommitted";

let container: HTMLDivElement;
let root: Root;
const onShow = vi.fn();
const show = (counts: { turn: number | null; branch: number | null }) =>
  act(() => root.render(<FilesAllCommitted counts={counts} onShow={onShow} />));
const buttons = () => [...container.querySelectorAll("button")];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("leads to the scopes that still have files, and leaves the others out", () => {
  show({ turn: 2, branch: 3 });
  expect(container.textContent).toContain("You can still review:");
  expect(buttons().map((b) => b.textContent)).toEqual(["Last turn2", "Branch3"]);
  act(() => buttons()[1].click());
  expect(onShow).toHaveBeenCalledWith("branch");

  show({ turn: 0, branch: 3 });
  expect(buttons().map((b) => b.textContent)).toEqual(["Branch3"]);

  show({ turn: null, branch: 0 });
  expect(container.textContent).toContain("No uncommitted changes");
  expect(container.textContent).not.toContain("You can still review");
  expect(buttons()).toHaveLength(0);
});
