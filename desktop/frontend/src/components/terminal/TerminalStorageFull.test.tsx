// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const GB = 1e9;
const world = vi.hoisted(() => ({
  readDisk: vi.fn(),
  addUp: vi.fn((_machine: string, _done: (bytes: number) => void) => () => {}),
  show: vi.fn(),
}));
vi.mock("../../diskApi", () => ({ readDisk: world.readDisk }));
vi.mock("../../diskCouldGo", () => ({ addUpCouldGo: world.addUp }));
vi.mock("../../machineWords", () => ({ MACHINE: { thisMachine: "this Mac" } }));
vi.mock("../../store/disk", () => ({ useDisk: { getState: () => ({ show: world.show }) } }));
vi.mock("../../peer/usePeerState", () => ({
  usePeerState: () => ({ state: { peers: [{ slug: "abcd1234", alias: "Studio" }] } }),
  peerAlias: (peers: { slug: string; alias: string }[], slug: string) => peers.find((p) => p.slug === slug)?.alias,
}));
vi.mock("../disk/DiskSpaceModal", () => ({
  DiskSpaceModal: ({ onClose }: { onClose: () => void }) => <button onClick={onClose}>Close the page</button>,
}));

import { hearStorageFull } from "../../store/terminalStorageFull";
import { TerminalStorageFull } from "./TerminalStorageFull";

const disk = (free: number) => ({ free: free * GB, total: 1000 * GB, clones: true });
let host: HTMLDivElement;
let root: Root;
let id = "";
let tests = 0;

const bar = () => host.querySelector('[data-testid="storage-full-bar"]');
const click = (name: string) =>
  act(async () => {
    [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!.click();
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const says = (text = "cc: error: No space left on device\r\n") => act(async () => hearStorageFull(id)(text));
const render = (visible = true) => act(async () => root.render(<TerminalStorageFull id={id} visible={visible} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.clearAllMocks();
  id = `tab-${++tests}`;
  world.readDisk.mockResolvedValue(disk(0.4));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("the bar under a terminal that ran out of space", () => {
  it("never looks at the disk while nothing says it's full", async () => {
    await render();
    await wait(120_000);
    expect(world.readDisk).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
  });

  it("says how much is free, and how much could go once that is known", async () => {
    await render();
    await says();
    await wait(1);
    expect(bar()?.getAttribute("role")).toBe("status");
    expect(bar()?.textContent).toContain("The disk is full · 400 MB free on this Mac");
    expect(bar()?.textContent).toContain("A command here ran out of space.");
    expect(bar()?.textContent).not.toContain("clean up");

    await act(async () => world.addUp.mock.calls[0][1](12.4 * GB));
    expect(bar()?.textContent).toContain("lpm can clean up about 12.4 GB that comes back by itself.");
    await wait(90_000);
    expect(world.addUp).toHaveBeenCalledTimes(1);
  });

  it("says nearly full while a little is left", async () => {
    world.readDisk.mockResolvedValue(disk(12));
    await render();
    await says();
    await wait(1);
    expect(bar()?.textContent).toContain("The disk is nearly full · 12 GB free on this Mac");
  });

  it("stays away when the disk has room and it was only words", async () => {
    world.readDisk.mockResolvedValue(disk(300));
    await render();
    await says();
    await wait(120_000);
    expect(bar()).toBeNull();
    expect(world.readDisk).toHaveBeenCalledTimes(1);
    expect(world.addUp).not.toHaveBeenCalled();
  });

  it("goes away by itself once there is room", async () => {
    await render();
    await says();
    await wait(1);
    world.readDisk.mockResolvedValue(disk(80));
    await wait(30_000);
    expect(bar()).toBeNull();
    const looks = world.readDisk.mock.calls.length;
    await wait(120_000);
    expect(world.readDisk).toHaveBeenCalledTimes(looks);
  });

  it("waits to look until the terminal is on screen", async () => {
    await render(false);
    await says();
    await wait(120_000);
    expect(world.readDisk).not.toHaveBeenCalled();
    await render();
    await wait(1);
    expect(bar()).not.toBeNull();
  });

  it("doesn't come back right after it's closed", async () => {
    await render();
    await says();
    await wait(1);
    await click("Dismiss");
    expect(bar()).toBeNull();
    await says();
    await wait(60_000);
    expect(bar()).toBeNull();
  });

  it("looks at the computer the terminal runs on, and opens its page", async () => {
    id = `peer-abcd1234-tab-${tests}`;
    await render();
    await says();
    await wait(1);
    expect(world.readDisk).toHaveBeenCalledWith("abcd1234");
    expect(bar()?.textContent).toContain("free on Studio");

    await click("Free up space");
    expect(world.show).toHaveBeenCalledWith("abcd1234");
    world.readDisk.mockResolvedValue(disk(80));
    await wait(120_000);
    expect(bar()).not.toBeNull();
    await click("Close the page");
    await wait(1);
    expect(bar()).toBeNull();
  });

  it("opens this computer's page for a terminal here", async () => {
    await render();
    await says();
    await wait(1);
    await click("Free up space");
    expect(world.show).toHaveBeenCalledWith("");
    expect(host.textContent).toContain("Close the page");
  });
});
