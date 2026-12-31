// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { groupRows, type DiskItem, type DiskItemRow as Item } from "../../diskItems";

const bridge = vi.hoisted(() => ({ RevealInFinder: vi.fn(async () => null), DiskKeep: vi.fn(async () => null), DiskPickAge: vi.fn(async () => null), DiskSimulatorApps: vi.fn(async (): Promise<unknown> => []), DiskOpenWorktree: vi.fn(async () => "web-try") }));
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
const row = (item: DiskItem & { checked: boolean }): Item => ({ ...item, going: item });
const web: Item = row({
  id: "build/web",
  group: "build",
  name: "web",
  project: "web",
  bytes: 55 * GB,
  usedAt: null,
  tick: true,
  checked: true,
  parts,
});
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

it("offers to clean only this row once all is checked, unless it's in use", async () => {
  const docker = row({ ...web, id: "docker", group: "docker", name: "Docker build cache", project: null, tick: false, checked: false, parts: [] });
  useDisk.setState({ checkedAt: null, run: null, asking: null });
  await render(docker);
  expect(labelled("More for Docker build cache")).toBeNull();
  await act(async () => useDisk.setState({ checkedAt: Date.now() }));
  await click(labelled("More for Docker build cache"));
  await click([...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Clean only this…")));
  expect(useDisk.getState().asking).toBe(docker);
  await render({ ...docker, busy: "Open now" });
  expect(labelled("More for Docker build cache")).toBeNull();
});

it("offers only the old part of Docker's build cache, and says what each choice frees", async () => {
  const docker: DiskItem = {
    ...web,
    id: "docker",
    group: "docker",
    name: "Docker build cache",
    project: null,
    bytes: 9.7 * GB,
    aged: [
      { days: 3, bytes: 7.6 * GB },
      { days: 7, bytes: 5.9 * GB },
    ],
    parts: [],
  };
  const choices = () => [...(labelled("Only what wasn't used for")?.querySelectorAll("button") ?? [])];
  const show = (item: DiskItem) => render(groupRows([item], useDisk.getState().picks)[0].items[0]);
  useDisk.setState({ picks: { groups: { docker: true }, items: {}, ages: {} } });
  await show(docker);
  expect(choices().map((b) => b.textContent)).toEqual(["3 days 7.6 GB", "1 week 5.9 GB", "All 9.7 GB"]);
  expect(choices().map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
  await click(choices()[1]);
  expect(bridge.DiskPickAge).toHaveBeenCalledWith("docker", 7);
  await show(docker);
  expect(choices()[1].getAttribute("aria-pressed")).toBe("true");

  // An older Docker, an older lpm there, and one that isn't ticked.
  await show({ ...docker, aged: [] });
  expect(choices()).toEqual([]);
  await act(async () => useDisk.setState({ picks: { groups: { docker: true }, items: {} } }));
  await show(docker);
  expect(choices()).toEqual([]);
  await act(async () => useDisk.setState({ picks: { groups: { docker: false }, items: {}, ages: {} } }));
  await show(docker);
  expect(choices()).toEqual([]);
});

it("lists the apps in a simulator, and says so when it has none", async () => {
  const phone = row({ id: "simulator/1", group: "recent", name: "iPhone 17", project: null, bytes: 8 * GB, usedAt: null, tick: false, checked: false, busy: "Open now" });
  bridge.DiskSimulatorApps.mockResolvedValueOnce([
    { id: "a.shop", name: "Shop", bytes: 2 * GB, icon: null, project: "mobile-app" },
    { id: "a.notes", name: "Field Notes", bytes: GB, icon: "data:image/png;base64,eA==", project: null },
  ]);
  await render(phone);
  expect(bridge.DiskSimulatorApps).not.toHaveBeenCalled();
  await click(labelled("Show the apps in iPhone 17"));
  const apps = [...labelled("Apps in iPhone 17")!.children].map((li) => li.textContent);
  expect(apps).toEqual(["ShopBuilt by mobile-app2 GB", "Field NotesWith its data1 GB"]);
  await click(labelled("Hide the apps in iPhone 17"));
  await click(labelled("Show the apps in iPhone 17"));
  expect(labelled("Apps in iPhone 17")?.textContent).toBe("No apps of yours in it");
  bridge.DiskSimulatorApps.mockRejectedValueOnce("Command disk_simulator_apps not found");
  await click(labelled("Hide the apps in iPhone 17"));
  await click(labelled("Show the apps in iPhone 17"));
  expect(labelled("Apps in iPhone 17")?.textContent).toBe("Update lpm on that computer to see its apps here");
});

it("opens a leftover worktree in lpm, also one that can't be ticked", async () => {
  const opened = vi.fn();
  const refreshProjects = vi.fn(async () => {});
  useAppStore.setState({ openProjectDetailView: opened, refreshProjects });
  const lookAgain = vi.fn(async () => {});
  useDisk.setState({ lookAgain, checkedAt: 1 });
  await render(
    row({ id: "worktree/web/try", group: "worktrees", name: "web", folder: "try", project: "web", root: "/code/try", bytes: GB, usedAt: null, tick: false, checked: false, busy: "12 files not committed", place: "worktrees/web" }),
  );
  await click(labelled("More for web · try"));
  const entries = () => [...document.querySelectorAll<HTMLElement>('button')].filter((b) => /lpm|Reveal|Never/.test(b.textContent ?? ""));
  expect(entries()[0]?.textContent).toContain("Open in lpm");
  await click(entries()[0]);
  expect(bridge.DiskOpenWorktree).toHaveBeenCalledWith("worktree/web/try");
  expect(lookAgain).toHaveBeenCalledWith({ id: "worktrees/web", name: "web" });
  expect(opened).toHaveBeenCalledWith("web-try", "changes");
});
