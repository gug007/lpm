// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DiskItemRow as Item } from "../../diskItems";

const bridge = vi.hoisted(() => ({ RevealInFinder: vi.fn(async () => null), DiskKeep: vi.fn(async () => null) }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...bridge,
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const { useAppStore } = await import("../../store/app");
const { useDisk } = await import("../../store/disk");
const { DiskItemRow } = await import("./DiskItemRow");

const GB = 1e9;
const parts = Array.from({ length: 10 }, (_, i) => ({ path: `apps/${i}/build`, bytes: (10 - i) * GB }));
const web: Item = {
  id: "build/web",
  group: "build",
  name: "web",
  project: "web",
  bytes: 55 * GB,
  usedAt: null,
  tick: true,
  checked: true,
  parts,
};
let container: HTMLElement;
let root: Root;

const render = (item: Item) => act(async () => root.render(<DiskItemRow item={item} now={Date.now()} />));
const labelled = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const click = (el: Element | null | undefined) => act(async () => void (el as HTMLElement).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useAppStore.setState({ projects: [{ name: "web", root: "/code/web" }] as never });
  useDisk.setState({ machine: "", items: [web], left: [] });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("shows which folders go, the biggest ones, and where they are", async () => {
  await render(web);
  expect(container.textContent).not.toContain("apps/0/build");
  await click(labelled("Show the folders of web"));
  expect(labelled("Folders of web")?.textContent).toContain("apps/0/build10 GB");
  expect(container.textContent).toContain("and 2 more folders");
  await click(container.querySelector('[aria-label$=": apps/0/build"]'));
  expect(bridge.RevealInFinder).toHaveBeenCalledWith("/code/web/apps/0/build");
});

it("says which build it is where a project has several", async () => {
  await render({ ...web, id: "build/web/core/target", folder: "core/target", usedAt: Date.now() / 1000 - 9 * 86_400 });
  expect(container.textContent).toContain("web · core/target");
  expect(container.textContent).toContain("Used 9 days ago");
  await click(labelled("More for web · core/target"));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Never clean this project")));
  expect(useDisk.getState().left).toMatchObject([{ id: "project/web", name: "web", kept: true }]);
});

it("keeps lpm away from what Xcode built for one app", async () => {
  const shop: Item = { ...web, id: "cache/xcode/Shop-a", name: "Xcode", folder: "Shop", project: null };
  useDisk.setState({ items: [shop, web] });
  await render(shop);
  await click(labelled("More for Xcode · Shop"));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Never clean this")));
  expect(bridge.DiskKeep).toHaveBeenCalledWith("cache/xcode/Shop-a", true);
  expect(useDisk.getState().items).toEqual([web]);
  expect(useDisk.getState().left).toMatchObject([{ id: "cache/xcode/Shop-a", name: "Xcode · Shop" }]);
});

it("only names the folders of a project on another computer", async () => {
  useDisk.setState({ machine: "aaaaaaaa" });
  await render(web);
  await click(labelled("Show the folders of web"));
  expect(container.textContent).toContain("apps/0/build");
  expect(container.querySelector('[aria-label$=": apps/0/build"]')).toBeNull();
});

it("keeps lpm away from the project for good", async () => {
  await render(web);
  await click(labelled("More for web"));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Never clean this project")));
  expect(bridge.DiskKeep).toHaveBeenCalledWith("project/web", true);
  expect(useDisk.getState().items).toEqual([]);
  expect(useDisk.getState().left).toMatchObject([{ id: "project/web", name: "web", kept: true }]);
});

it("shows one that is open without a tick box", async () => {
  await render({ ...web, id: "simulator/a", group: "recent", project: null, parts: [], busy: "Open now", checked: false });
  expect(container.querySelector('[role="checkbox"]')).toBeNull();
  expect(labelled("More for web")).toBeNull();
  expect(container.textContent).toContain("Open now");
});
