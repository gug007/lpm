// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LeftAlone } from "../../diskItems";

const h = vi.hoisted(() => ({
  changed: new Set<() => void>(),
  bridge: { DiskLook: vi.fn(), DiskWait: vi.fn(), DiskWaiting: vi.fn(), DiskForgetFolder: vi.fn(), PeerInvoke: vi.fn() },
}));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...h.bridge,
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (_: string, handler: () => void) => {
    h.changed.add(handler);
    return () => h.changed.delete(handler);
  },
}));

const { useAppStore } = await import("../../store/app");
const { useDisk } = await import("../../store/disk");
const { DiskLeftAlone } = await import("./DiskLeftAlone");

const busy: LeftAlone = { id: "project/web", name: "Web shop", why: "Its services are running", inUse: true };
let waiting: string[] = [];
let container: HTMLElement;
let root: Root;

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const click = (el: Element | undefined) => act(async () => void (el as HTMLElement).click());
const change = () => act(async () => h.changed.forEach((tell) => tell()));

async function open(left: LeftAlone[], machine = "") {
  useDisk.setState({ machine, items: [], left, held: { "project/web": 7e9 } });
  await act(async () => root.render(<DiskLeftAlone machine={machine} />));
  await click(container.querySelector("button")!);
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  h.changed.clear();
  waiting = [];
  h.bridge.DiskWaiting.mockImplementation(async () => waiting);
  h.bridge.DiskWait.mockImplementation(async (place: string, on: boolean) => {
    waiting = [...waiting.filter((one) => one !== place), ...(on ? [place] : [])];
  });
  h.bridge.DiskForgetFolder.mockResolvedValue(null);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("cleans what is in use once it's free, unless that's called off", async () => {
  await open([busy]);
  expect(container.textContent).toContain("Its services are running");
  h.bridge.DiskLook.mockResolvedValue({ items: [], leftAlone: { why: busy.why, inUse: true } });
  await click(button("Clean this when it's free"));
  expect(h.bridge.DiskWait).toHaveBeenLastCalledWith("project/web", true);
  await change();
  expect(container.textContent).toContain("so lpm leaves it alone. 7 GB can go once nothing is using them. 1 is waiting to be cleaned");
  expect(container.textContent).toContain("Waiting. lpm cleans it once nothing has used it for 10 minutes");
  await click(button("Cancel"));
  expect(h.bridge.DiskWait).toHaveBeenLastCalledWith("project/web", false);
  await change();
  expect(button("Clean this when it's free")).toBeTruthy();
});

it("looks again once lpm has cleaned it", async () => {
  waiting = ["project/web"];
  await open([busy]);
  const left = { id: "build/web", group: "build", name: "Web shop", project: "web", bytes: 1, usedAt: null, tick: false };
  h.bridge.DiskLook.mockResolvedValue({ items: [left], leftAlone: null });
  waiting = [];
  await change();
  expect(h.bridge.DiskLook).toHaveBeenCalledWith("project/web");
  expect(useDisk.getState().left).toEqual([]);
  expect(useDisk.getState().items.map((i) => i.id)).toEqual(["build/web"]);
});

it("still lists what waits when nothing uses it any more", async () => {
  waiting = ["project/web"];
  await open([]);
  expect(container.textContent).toContain("1 thing is waiting to be cleaned");
  expect(button("Cancel")).toBeTruthy();
});

it("offers no waiting where it can't: an older lpm, or what isn't in use", async () => {
  h.bridge.PeerInvoke.mockRejectedValue("Command disk_waiting not found");
  await open([busy], "aaaaaaaa");
  expect(button("Clean this when it's free")).toBeUndefined();
});

it("takes a folder with unsaved work off the list, where it stays as it is", async () => {
  await open([{ id: "folder/1", name: "~/scratch", why: "It has uncommitted Git changes", inUse: false }]);
  expect(button("Clean this when it's free")).toBeUndefined();
  await click(button("Stop listing"));
  expect(h.bridge.DiskForgetFolder).toHaveBeenCalledWith("folder/1");
  expect(useDisk.getState().left).toEqual([]);
});

const api: LeftAlone = { id: "project/api", name: "API", why: "An agent is working here", inUse: true };
const kept: LeftAlone = { id: "project/old", name: "Old", why: "You asked lpm never to clean this", inUse: false, kept: true };

it("cleans all that is in use once it's free, with one click", async () => {
  h.bridge.DiskLook.mockResolvedValue({ items: [], leftAlone: { why: api.why, inUse: true } });
  await open([busy, api, kept]);
  await click(button("Clean all when they're free"));
  await change();
  expect(waiting).toEqual(["project/web", "project/api"]);
  const rows = () => [...container.querySelectorAll("li")].map((li) => li.textContent);
  expect(rows()).toContain("API WaitingCancel");
  await click(document.querySelector('[aria-label="Cancel: API"]')!);
  await change();
  expect(waiting).toEqual(["project/web"]);
  await click(button("Clean all when they're free"));
  await change();
  await click(button("Cancel all"));
  await change();
  expect(waiting).toEqual([]);
});

it("has no button for all with one in use, or on an older lpm", async () => {
  await open([busy, kept]);
  expect(button("Clean all")).toBeUndefined();
  act(() => root.unmount());
  root = createRoot(container);
  h.bridge.PeerInvoke.mockRejectedValue("Command disk_waiting not found");
  await open([busy, api], "aaaaaaaa");
  expect(button("Clean all")).toBeUndefined();
});

it("stops the services that hold it, there too, and looks at only that project again", async () => {
  const stopProject = vi.fn(async () => {});
  useAppStore.setState({ stopProject });
  h.bridge.PeerInvoke.mockImplementation(async (_slug: string, command: string) =>
    command === "disk_waiting" ? [] : { items: [], leftAlone: null },
  );
  await open([{ ...busy, services: ["web"] }, api], "aaaaaaaa");
  expect(container.querySelectorAll('[aria-label^="Stop services"]')).toHaveLength(1);
  await click(button("Stop services"));
  expect(stopProject.mock.calls).toEqual([[expect.stringMatching(/aaaaaaaa.*web$/)]]);
  const looked = h.bridge.PeerInvoke.mock.calls.filter(([, command]) => command === "disk_look");
  expect(looked).toEqual([["aaaaaaaa", "disk_look", { place: "project/web" }]]);
  expect(useDisk.getState().left).toEqual([api]);
});

it("looks once more in a place that couldn't be checked", async () => {
  await open([{ id: "simulators", name: "Simulators", why: "Xcode's tools didn't answer for a minute", inUse: false, unchecked: true }]);
  let fail = (_: string) => {};
  h.bridge.DiskLook.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
  await click(button("Check again"));
  expect(container.textContent).toContain("Checking…");
  expect(button("Check again")).toBeUndefined();
  await act(async () => fail("Xcode's tools aren't set up."));
  expect(container.textContent).toContain("Xcode's tools aren't set up");
  h.bridge.DiskLook.mockResolvedValue({ items: [], leftAlone: null });
  await click(button("Check again"));
  expect(useDisk.getState().left).toEqual([]);
});
