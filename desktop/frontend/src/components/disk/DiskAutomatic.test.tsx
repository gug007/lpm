// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AutoCleanupStatus } from "../../autoCleanup";

const h = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  bridge: {
    DiskAuto: vi.fn(),
    DiskHistory: vi.fn(),
    LoadSettings: vi.fn(),
    PeerInvoke: vi.fn(),
    PeerSettingsGet: vi.fn(),
    PeerSettingsSet: vi.fn(),
    SaveSettings: vi.fn(),
  },
}));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ...h.bridge,
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    h.handlers.set(name, handler);
    return () => h.handlers.delete(name);
  },
}));

const { useSettingsStore } = await import("../../store/settings");
const { useDisk } = await import("../../store/disk");
const { NO_PICKS } = await import("../../diskPicks");
const { DiskAutomatic } = await import("./DiskAutomatic");
const { useAutoCleanup } = await import("../../hooks/useAutoCleanup");

function Shown({ machine }: { machine: string }) {
  return <DiskAutomatic machine={machine} auto={useAutoCleanup(machine)} />;
}

const SLUG = "aaaaaaaa";
const now = () => Math.floor(Date.now() / 1000);
const off: AutoCleanupStatus = { next: null, last: null };
let container: HTMLElement;
let root: Root;

const render = (machine: string) => act(async () => root.render(<Shown machine={machine} />));
const click = (el: Element | null | undefined) => act(async () => void (el as HTMLElement).click());
const toggle = () => container.querySelector('[role="switch"]');
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(text));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  h.handlers.clear();
  h.bridge.DiskAuto.mockResolvedValue(off);
  h.bridge.LoadSettings.mockResolvedValue({});
  h.bridge.SaveSettings.mockResolvedValue(null);
  useSettingsStore.setState({ autoCleanup: undefined });
  useDisk.setState({ lastOpen: false, checkedAt: null, items: [], picks: NO_PICKS, memory: "kept" });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Clean up automatically", () => {
  it("is off until it's turned on, every week for what went unused for 3 days", async () => {
    await render("");
    expect(toggle()?.getAttribute("aria-checked")).toBe("false");
    expect(container.textContent).not.toContain("How often");
    h.bridge.DiskAuto.mockResolvedValue({ next: now() + 86_400, last: null });
    await click(toggle());
    expect(useSettingsStore.getState().autoCleanup).toEqual({ on: true, every: "week", unusedDays: 3, belowGb: 100 });
    expect(container.textContent).toContain("Next cleanup: tomorrow");
    await click(button("Every day"));
    expect(useSettingsStore.getState().autoCleanup).toMatchObject({ on: true, every: "day" });
  });

  it("says what a limit above the free space means, until there is room again", async () => {
    const said = "80 GB is free now, so it cleans up every day until there is more room.";
    useSettingsStore.setState({ autoCleanup: { on: true, every: "week", unusedDays: 3, belowGb: 100 } });
    useDisk.setState({ disk: { free: 80e9, total: 500e9, clones: true } });
    await render("");
    expect(container.textContent).toContain(said);
    await act(async () => useDisk.setState({ disk: { free: 120e9, total: 500e9, clones: true } }));
    expect(container.textContent).not.toContain("is free now");
    await act(async () => useDisk.setState({ disk: { free: 80e9, total: 500e9, clones: true } }));
    for (const change of [{ every: "day" as const }, { belowGb: 0 }]) {
      await act(async () => useSettingsStore.setState((s) => ({ autoCleanup: { ...s.autoCleanup!, every: "week", belowGb: 100, ...change } })));
      expect(container.textContent).not.toContain("is free now");
    }
    useDisk.setState({ disk: null });
  });

  it("lists what the last one deleted, unfolded when its notice led here", async () => {
    const last = { started: now(), finished: now(), cleaned: [{ group: "build" as const, name: "web", freed: 2e9 }] };
    h.bridge.DiskAuto.mockResolvedValue({ next: null, last });
    await render("");
    expect(container.textContent).toContain("Last cleanup: today, freed 2 GB");
    expect(container.textContent).not.toContain("Build files");
    act(() => useDisk.getState().showLast(""));
    expect(container.textContent).toContain("webBuild files2 GB");
  });

  it("follows and changes a connected computer's own choice", async () => {
    h.bridge.PeerInvoke.mockResolvedValue(off);
    h.bridge.PeerSettingsGet.mockResolvedValue({ autoCleanup: { on: true, every: "month", unusedDays: 7, belowGb: 0 } });
    h.bridge.PeerSettingsSet.mockImplementation(async (_: string, patch: unknown) => patch);
    await render(SLUG);
    expect(toggle()?.getAttribute("aria-checked")).toBe("true");
    h.bridge.PeerInvoke.mockResolvedValue({ next: now() + 86_400, last: null });
    await act(async () => h.handlers.get(`peer-evt-${SLUG}`)?.({ name: "disk-auto-changed" }));
    expect(container.textContent).toContain("tomorrow, once that computer is idle");
    await click(toggle());
    expect(h.bridge.PeerSettingsSet).toHaveBeenCalledWith(SLUG, {
      autoCleanup: { on: false, every: "month", unusedDays: 7, belowGb: 0 },
    });
    expect(useSettingsStore.getState().autoCleanup).toBeUndefined();
    expect(h.bridge.SaveSettings).not.toHaveBeenCalled();
  });

  it("keeps the list of the last one that freed something when a later one finds nothing", async () => {
    const day = 86_400;
    const earlier = { started: now() - day, finished: now() - day, cleaned: [{ group: "build" as const, name: "web", freed: 2e9 }] };
    h.bridge.DiskAuto.mockResolvedValue({ next: null, last: { started: now(), finished: now(), cleaned: [] }, earlier });
    await render("");
    expect(container.textContent).toContain("Last looked today: nothing to clean.");
    expect(container.textContent).toContain("Last cleanup: yesterday, freed 2 GB");
  });

  it("shows what it would delete now, also while it's off", async () => {
    const old = { group: "build" as const, project: null, usedAt: now() - 5 * 86_400, tick: true };
    useDisk.setState({
      checkedAt: Date.now(),
      items: [
        { ...old, id: "build/web", name: "web", bytes: 4e9 },
        { ...old, id: "build/api", name: "api", bytes: 1e9, usedAt: now() - 86_400 },
      ],
    });
    await render("");
    expect(toggle()?.getAttribute("aria-checked")).toBe("false");
    await click(button("Right now it would clean about 4 GB"));
    expect(container.textContent).toContain("webBuild files4 GB");
    expect(container.textContent).not.toContain("api");
  });

  describe("by what is ticked", () => {
    const old = { project: null, usedAt: now() - 40 * 86_400, bytes: 1e9 };
    const tick = (group: "packages" | "simulators" | "docker", id: string) => ({ [id]: { group, on: true, at: now() } });
    const onlyFor = () => container.querySelector('[role="switch"][aria-label="Also clean what can\'t be restored"]');

    beforeEach(() => {
      useSettingsStore.setState({ autoCleanup: { on: true, every: "week", unusedDays: 3, belowGb: 0 } });
      useDisk.setState({
        checkedAt: Date.now(),
        items: [
          { ...old, id: "build/web", group: "build", name: "web", tick: true },
          { ...old, id: "packages/web", group: "packages", name: "web", tick: false },
          { ...old, id: "simulator/1", group: "simulators", name: "iPad", tick: false },
          { ...old, id: "docker", group: "docker", name: "Docker build cache", usedAt: null, tick: false },
        ],
      });
    });

    it("names the kinds it takes and what it leaves", async () => {
      await render("");
      expect(container.textContent).toContain("on this page: build files, old test runs and download caches.");
      expect(onlyFor()).toBeNull();
      act(() => useDisk.setState({ picks: { groups: { build: false }, items: { ...tick("packages", "packages/web"), ...tick("docker", "docker") } } }));
      expect(container.textContent).toContain("on this page: old test runs, download caches and installed packages.");
      expect(container.textContent).toContain("It leaves Docker's build cache to you.");
      expect(container.textContent).toContain("Right now it would clean about 1 GB");
      act(() => useDisk.setState({ picks: { groups: { build: false, runs: false, caches: false }, items: {} } }));
      expect(container.textContent).toContain("Nothing it can clean is ticked on this page.");
      expect(container.textContent).toContain("Right now it would clean nothing.");
    });

    it("says that caches go though they're used, unless an older lpm there keeps them", async () => {
      const cache = { ...old, id: "cache/npm", group: "caches" as const, name: "npm", usedAt: now(), tick: true };
      useDisk.setState({ items: [{ ...cache, emptiedAt: null }] });
      await render("");
      expect(container.textContent).toContain("Download caches go about once a month, even if you use them");
      expect(container.textContent).toContain("Right now it would clean about 1 GB");
      act(() => useDisk.setState({ items: [{ ...cache, emptiedAt: now() - 86_400 }] }));
      expect(container.textContent).toContain("Right now it would clean nothing.");
      act(() => useDisk.setState({ items: [cache] }));
      expect(container.textContent).not.toContain("even if you use them");
    });

    it("asks once more before it takes what can't be restored", async () => {
      useDisk.setState({ picks: { groups: {}, items: tick("simulators", "simulator/1") } });
      await render("");
      expect(container.textContent).toContain("Also clean unused simulators");
      expect(container.textContent).toContain("Right now it would clean about 1 GB");
      expect(onlyFor()?.getAttribute("aria-checked")).toBe("false");
      await click(onlyFor());
      expect(useSettingsStore.getState().autoCleanup).toMatchObject({ on: true, forGood: true });
      expect(container.textContent).toContain("download caches and unused simulators.");
      expect(container.textContent).toContain("Right now it would clean about 2 GB");
    });

    it("promises an older lpm's own choice, and nothing when the ticks can't be read", async () => {
      useDisk.setState({ memory: "older", picks: { groups: { build: false }, items: tick("simulators", "simulator/1") } });
      await render("");
      expect(container.textContent).toContain("on this page: build files, old test runs");
      expect(onlyFor()).toBeNull();
      act(() => useDisk.setState({ memory: "unread", picks: NO_PICKS }));
      expect(container.textContent).toContain("Nothing it can clean is ticked");
      expect(container.textContent).not.toContain("Right now it would");
    });
  });
});
