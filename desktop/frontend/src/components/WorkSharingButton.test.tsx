// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SharedWork, SharingComputer, WorkCommand } from "../workSharing";

const bridge = vi.hoisted(() => ({
  rows: [] as SharingComputer[],
  waiting: [] as WorkCommand[],
  sparing: null as SharedWork["sparing"],
  list: vi.fn(),
  set: vi.fn(),
  use: vi.fn(),
  spare: vi.fn(),
  stop: vi.fn(),
  events: new Map<string, (changed: string | null) => void>(),
  peers: null as null | ((peers: { slug: string; alias: string }[]) => void),
}));
vi.mock("../../bridge/commands", () => ({
  WorkSharing: bridge.list,
  SetWorkSharing: bridge.set,
  WorkSharingUse: bridge.use,
  SetWorkSparing: bridge.spare,
  StopWork: bridge.stop,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (changed: string | null) => void) => {
    bridge.events.set(name, cb);
    return () => bridge.events.delete(name);
  },
}));
vi.mock("../peer/route", () => ({
  watchConnectedPeers: (cb: (peers: { slug: string; alias: string }[]) => void) => {
    bridge.peers = cb;
    cb([{ slug: "1234abcd", alias: "Studio" }]);
    return () => {};
  },
}));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "web-copy", parentName: "web" }] }) },
}));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));

import { prefixName } from "../peer/markers";
import { toast } from "../notifications/toast";
import { WorkSharingButton } from "./WorkSharingButton";

const row = (id: string, over: Partial<SharingComputer> = {}): SharingComputer => ({
  id,
  name: id === "here" ? "" : id,
  on: true,
  state: "ready",
  platform: "macos",
  running: [],
  always: false,
  canUse: false,
  wake: "",
  ...over,
});
const command = (id: number, text: string, ranMs = 0): WorkCommand => ({ id, command: text, ranMs });

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  bridge.rows = [row("here"), row("mini"), row("air", { state: "offline" })];
  bridge.waiting = [];
  bridge.sparing = null;
  bridge.list
    .mockReset()
    .mockImplementation(async () => ({ computers: bridge.rows, waiting: bridge.waiting, sparing: bridge.sparing }));
  for (const call of [bridge.use, bridge.spare, bridge.stop]) call.mockReset().mockResolvedValue(undefined);
  bridge.set.mockReset().mockImplementation(async (_p: string, id: string, on: boolean) => {
    bridge.rows = bridge.rows.map((r) => (r.id === id ? { ...r, on } : r));
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (project = "web", active = true) =>
  act(async () => root.render(<WorkSharingButton projectName={project} active={active} />));
const pill = () => container.querySelector("button");
const menu = () => document.querySelector('[role="dialog"]');
const changed = (project: string | null) =>
  act(async () => bridge.events.get("work-sharing-changed")!(project));
const button = (label: string) =>
  [...menu()!.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
const toggles = () => [...document.querySelectorAll<HTMLButtonElement>('[role="switch"]')];

describe("WorkSharingButton", () => {
  it("stays away until another computer can take work", async () => {
    bridge.rows = [];
    await render();
    expect(pill()).toBeNull();
  });

  it("stays away when the computer the project is on has an older lpm", async () => {
    bridge.list.mockRejectedValue("unknown command");
    await render(prefixName("1234abcd", "web"));
    expect(pill()).toBeNull();
  });

  it("switches a computer off for the project, and keeps the last one on", async () => {
    await render();
    expect(pill()!.textContent).toBe("2 computers");
    await act(async () => pill()!.click());
    expect(toggles()).toHaveLength(2);
    expect(menu()!.textContent).toContain("airOffline");
    await act(async () => toggles()[1].click());
    expect(bridge.set).toHaveBeenCalledWith("web", "mini", false);
    expect(pill()!.textContent).toBe("This Mac only");
    expect(toggles()[0].disabled).toBe(true);
    expect(toggles()[1].disabled).toBe(false);
  });

  it("goes back to what is kept when a change fails", async () => {
    bridge.set.mockRejectedValue("disk full");
    await render();
    await act(async () => pill()!.click());
    await act(async () => toggles()[1].click());
    expect(toast.error).toHaveBeenCalled();
    expect(pill()!.textContent).toBe("2 computers");
  });

  it("follows what the computers run while the project is on screen", async () => {
    await render();
    await act(async () => pill()!.click());
    bridge.rows = [row("here"), row("mini", { running: [command(7, "npm test", 72_000)] })];
    await changed("web");
    expect(menu()!.textContent).toContain("1:12 · npm test");
    await act(async () => button("Stop it on mini").click());
    expect(bridge.stop).toHaveBeenCalledWith("web", [7]);
    await render("web", false);
    expect(menu()).toBeNull();
    expect(bridge.events.size).toBe(0);
  });

  it("shows what waits, and cancels it", async () => {
    bridge.waiting = [1, 2, 3, 4].map((n) => command(n, `npm test ${n}`));
    await render();
    expect(pill()!.textContent).toBe("2 computers · 4 waiting");
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("npm test 1npm test 2and 2 more");
    await act(async () => button("Cancel all").click());
    expect(bridge.stop).toHaveBeenCalledWith("web", [1, 2, 3, 4]);
  });

  it("makes a computer usable from the menu", async () => {
    bridge.rows = [row("here"), row("mini"), row("studio", { state: "notAllowed", canUse: true })];
    await render();
    await act(async () => pill()!.click());
    bridge.use.mockImplementation(async () => {
      bridge.rows = [row("here"), row("mini"), row("studio")];
    });
    await act(async () => button("Allow: studio").click());
    expect(bridge.use).toHaveBeenCalledWith("web", "studio");
    expect(toggles()).toHaveLength(3);
  });

  it("says when a computer couldn't be made usable", async () => {
    bridge.rows = [row("here"), row("mini", { state: "notAllowed", canUse: true })];
    bridge.use.mockRejectedValue("it didn't answer");
    await render();
    await act(async () => pill()!.click());
    await act(async () => button("Allow: mini").click());
    expect(toast.error).toHaveBeenCalledWith("Couldn't use mini: it didn't answer");
    expect(button("Allow: mini").disabled).toBe(false);
  });

  it("spares this computer on battery, when it has one", async () => {
    await render();
    await act(async () => pill()!.click());
    expect(menu()!.textContent).not.toContain("on battery");
    bridge.sparing = { on: false, onBattery: true };
    await changed(null);
    await act(async () => button("Spare this Mac on battery").click());
    expect(bridge.spare).toHaveBeenCalledWith("web", true);
    expect(menu()!.textContent).toContain("This Mac is on battery, so it goes last");
  });

  it("reads its list again only for its own project, and not while hidden", async () => {
    await render("web-copy");
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await changed("api");
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await changed("web");
    await changed(null);
    expect(bridge.list).toHaveBeenCalledTimes(3);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await changed("web");
    expect(bridge.list).toHaveBeenCalledTimes(3);
    hidden.mockRestore();
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(bridge.list).toHaveBeenCalledTimes(4);
  });

  it("asks again once the computer the project is on is back", async () => {
    await render(prefixName("1234abcd", "web"));
    await act(async () => bridge.peers!([]));
    expect(pill()).not.toBeNull();
    expect(bridge.list).toHaveBeenCalledTimes(1);
    await act(async () => bridge.peers!([{ slug: "1234abcd", alias: "Studio" }]));
    expect(bridge.list).toHaveBeenCalledTimes(2);
  });

  it("names the computer a connected one's project is on", async () => {
    await render(prefixName("1234abcd", "web"));
    await act(async () => pill()!.click());
    expect(menu()!.textContent).toContain("Studio");
    expect(menu()!.textContent).not.toContain("This Mac");
  });
});
