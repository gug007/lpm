// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { PendingDuplicate } from "../types";
import { SidebarPendingCopyRow } from "./SidebarPendingCopyRow";

let container: HTMLElement;
let root: Root;

const row = () => container.querySelector("[role=status]") as HTMLElement;

function render(copy: Partial<PendingDuplicate>, indented = false) {
  const pending = { id: 1, parent: "shop", name: "shop-a1", label: "Trial end date", worktree: false, ...copy };
  act(() => root.render(<SidebarPendingCopyRow copy={pending} parentLabel="saas-app" indented={indented} />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => act(() => root.unmount()));

it("names the copy being made beside a spinner", () => {
  render({ making: true });
  expect(row().textContent).toBe("Trial end dateCopying");
  expect(row().querySelector(".animate-spin")).not.toBeNull();
  expect(row().getAttribute("aria-label")).toBe("Trial end date, duplicate of saas-app: Copying");
  render({ making: true, worktree: true });
  expect(row().textContent).toBe("Trial end dateCreating");
});

it("says that the ones after it wait, with nothing spinning", () => {
  render({});
  expect(row().textContent).toBe("Trial end dateWaiting");
  expect(row().querySelector(".animate-spin")).toBeNull();
});

it("steps in under a folder", () => {
  render({}, true);
  expect(row().className).toContain("pl-[27px]");
});
