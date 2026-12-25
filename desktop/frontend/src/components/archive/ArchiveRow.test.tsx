// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ArchivedProject } from "../../projectArchive";

vi.mock("../../../bridge/commands", () => ({ RevealInFinder: vi.fn(), SetClipboardText: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ArchiveRow } from "./ArchiveRow";

const SHOP = {
  name: "shop",
  label: "Shop",
  root: "/Users/ana/shop",
  machine: "",
  isRemote: false,
  copies: 0,
  automations: 2,
  archivedAt: Date.now() - 3 * 864e5,
} as ArchivedProject;

let container: HTMLDivElement;
let root: Root;
const onOpen = vi.fn();
const nothing = () => {};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onOpen.mockReset();
  act(() =>
    root.render(
      <ArchiveRow
        project={SHOP}
        size={null}
        selected={false}
        onToggle={nothing}
        onOpen={onOpen}
        onUnarchive={nothing}
        onFree={nothing}
        onRemove={nothing}
        onTrash={nothing}
      />,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const button = (scope: ParentNode, text: string) =>
  [...scope.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
const menu = () => document.querySelector<HTMLElement>("[data-context-menu]")!;
const openMenu = () =>
  act(() => container.querySelector<HTMLButtonElement>('button[aria-label="More for Shop"]')!.click());

it("leaves Open to the row while it has room for it", () => {
  openMenu();
  expect(menu().parentElement).toBe(document.body);
  expect(button(menu(), "Copy path")).toBeDefined();
  expect(button(menu(), "Open")).toBeUndefined();
});

it("offers Open in the menu once the row has dropped it", () => {
  button(container, "Open")!.style.display = "none";
  openMenu();
  act(() => button(menu(), "Open")!.click());
  expect(onOpen).toHaveBeenCalledOnce();
});
