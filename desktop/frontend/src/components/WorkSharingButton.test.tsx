// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SharingComputer } from "../workSharing";

const bridge = vi.hoisted(() => ({
  rows: [] as SharingComputer[],
  list: vi.fn(),
  set: vi.fn(),
  events: new Map<string, (changed: string | null) => void>(),
  peers: null as null | ((peers: { slug: string; alias: string }[]) => void),
}));
vi.mock("../../bridge/commands", () => ({ WorkSharing: bridge.list, SetWorkSharing: bridge.set }));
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
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  bridge.rows = [row("here"), row("mini"), row("air", { state: "offline" })];
  bridge.list.mockReset().mockImplementation(async () => bridge.rows);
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
    bridge.rows = [row("here"), row("mini", { running: ["npm test"] })];
    await changed("web");
    expect(menu()!.textContent).toContain("Running npm test");
    await render("web", false);
    expect(menu()).toBeNull();
    expect(bridge.events.size).toBe(0);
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
