// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CouldGo } from "../../diskCouldGo";
import { groupRows, type DiskItem } from "../../diskItems";
import { NO_PICKS } from "../../diskPicks";

const GB = 1e9;
const world = vi.hoisted(() => ({
  readDisk: vi.fn(),
  addUp: vi.fn((_machine: string, _done: (could: CouldGo) => void) => () => {}),
  forget: vi.fn(),
  cleanItem: vi.fn(),
}));
vi.mock("../../diskApi", () => ({
  readDisk: world.readDisk,
  cleanItem: world.cleanItem,
  readOutlook: async () => null,
  readPlaces: async () => [],
  readPicksOn: async () => NO_PICKS,
  noteCleaned: async () => {},
  compareSizes: async () => ({}),
  lookIn: vi.fn(),
  resetItem: vi.fn(),
  sizeInUse: async () => 0,
}));
vi.mock("../../diskCouldGo", () => ({
  couldGoBytes: (could: CouldGo) => could.reduce((n, group) => n + group.chosen, 0),
  addUpCouldGo: world.addUp,
  forgetCouldGo: world.forget,
}));
vi.mock("../../machineWords", () => ({ MACHINE: { thisMachine: "this Mac" } }));
vi.mock("../../peer/usePeerState", () => ({
  usePeerState: () => ({ state: { peers: [{ slug: "abcd1234", alias: "Studio" }] } }),
  peerAlias: (peers: { slug: string; alias: string }[], slug: string) => peers.find((p) => p.slug === slug)?.alias,
}));
vi.mock("../disk/DiskSpaceModal", () => ({
  DiskSpaceModal: ({ onClose }: { onClose: () => void }) => <button onClick={onClose}>Close the page</button>,
}));

import { useDisk } from "../../store/disk";
import { hearStorageFull } from "../../store/terminalStorageFull";
import { TerminalStorageFull } from "./TerminalStorageFull";

const item = (id: string, bytes: number): DiskItem => ({ id, group: "build", name: id, project: null, bytes: bytes * GB, usedAt: null, tick: true });
const could = (...items: DiskItem[]) => groupRows(items, NO_PICKS);
const fresh = useDisk.getState();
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
  useDisk.setState(fresh, true);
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

    await act(async () => world.addUp.mock.calls[0][1](could(item("build/web", 12.4))));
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
    expect(useDisk.getState().machine).toBe("abcd1234");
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
    expect(useDisk.getState().machine).toBe("");
    expect(host.textContent).toContain("Close the page");
  });
});

describe("freeing what comes back by itself from the bar", () => {
  const cleaning = () => host.querySelector('[data-testid="storage-cleaning-bar"]');
  let answers: ((freed: number) => void)[] = [];

  const ask = async (machine = "") => {
    await render();
    await says();
    await wait(1);
    expect(host.textContent).not.toContain("Choose what…");
    await act(async () => world.addUp.mock.calls[0][1](could(item("build/web", 8), item("build/api", 4))));
    await clickAnywhere("Free 12 GB…");
    expect(document.body.textContent).toContain("Free up 12 GB?");
    expect(world.cleanItem).not.toHaveBeenCalled();
    await clickAnywhere("Free 12 GB");
    expect(world.forget).toHaveBeenCalledWith(machine);
    expect(world.cleanItem).toHaveBeenLastCalledWith(machine, expect.objectContaining({ id: "build/web" }));
  };
  const clickAnywhere = (name: string) =>
    act(async () => {
      [...document.body.querySelectorAll("button")].find((b) => b.textContent === name)!.click();
    });
  const answer = (freed: number) => act(async () => answers.shift()!(freed * GB));

  beforeEach(() => {
    answers = [];
    world.cleanItem.mockImplementation(
      () => new Promise((resolve) => answers.push((freed) => resolve({ freed, problem: null }))),
    );
  });

  it("asks there, says how far it is, and what came of it", async () => {
    await ask();
    expect(bar()).toBeNull();
    expect(cleaning()?.textContent).toContain("Freeing up space… · 0 MB of 12 GB freed");
    await answer(8);
    expect(cleaning()?.textContent).toContain("8 GB of 12 GB freed");
    world.readDisk.mockResolvedValue(disk(20));
    await answer(4);
    await wait(1);
    expect(cleaning()?.textContent).toContain("Freed 12 GB · 20 GB free on this Mac");
    await click("Dismiss");
    expect(cleaning()).toBeNull();
    expect(useDisk.getState().run).toBeNull();
  });

  it("stops after the thing it is on", async () => {
    await ask();
    await click("Stop");
    expect(cleaning()?.textContent).toContain("Stopping…");
    await answer(8);
    await wait(1);
    expect(world.cleanItem).toHaveBeenCalledTimes(1);
    expect(cleaning()?.textContent).toContain("Freed 8 GB");
  });

  it("cleans the computer the terminal runs on", async () => {
    id = `peer-abcd1234-tab-${tests}`;
    await ask("abcd1234");
    expect(useDisk.getState().machine).toBe("abcd1234");
  });

  it("opens the page to choose, and while another computer is being cleaned", async () => {
    await render();
    await says();
    await wait(1);
    await act(async () => world.addUp.mock.calls[0][1](could(item("build/web", 8))));
    const run = { plan: [], results: {}, stopping: false, over: false, freeBefore: null };
    await act(async () => useDisk.setState({ machine: "abcd1234", run }));
    expect(host.textContent).not.toContain("Free 8 GB…");
    await act(async () => useDisk.setState({ machine: "", run: null }));
    await click("Choose what…");
    expect(host.textContent).toContain("Close the page");
  });
});
