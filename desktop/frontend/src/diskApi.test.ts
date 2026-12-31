import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiskItem } from "./diskItems";
import { prefixName, prefixRoot } from "./peer/markers";

const h = vi.hoisted(() => ({
  app: { projects: [] as unknown[], removingNames: new Set<string>(), removeProjectsBatch: vi.fn() },
  entries: {} as Record<string, unknown>,
  busy: false,
  readMergedCopy: vi.fn(),
  bridge: {
    CopySpace: vi.fn(),
    DiskClean: vi.fn(),
    DiskReset: vi.fn(),
    DiskOutlook: vi.fn(),
    DiskLook: vi.fn(),
    DiskPlaces: vi.fn(),
    DiskInUseSize: vi.fn(),
    DiskKeep: vi.fn(),
    DiskOthers: vi.fn(),
    DiskOtherSize: vi.fn(),
    MachineDiskSpace: vi.fn(),
    PeerInvoke: vi.fn(),
  },
}));
vi.mock("../bridge/commands", () => h.bridge);
vi.mock("./store/app", () => ({ useAppStore: { getState: () => h.app } }));
vi.mock("./store/mergedCopies", () => ({ useMergedCopies: { getState: () => ({ entries: h.entries }) } }));
vi.mock("./diskIdleCopies", async (original) => ({
  ...(await original<typeof import("./diskIdleCopies")>()),
  idleCopies: () => [],
}));
vi.mock("./sidebarAgents", () => ({ agentBusy: () => h.busy }));
vi.mock("./mergedCopies", async (original) => ({
  ...(await original<typeof import("./mergedCopies")>()),
  readMergedCopy: h.readMergedCopy,
}));

const { cleanItem, lookIn, readOutlook, readPlaces, resetItem } = await import("./diskApi");

const SLUG = "aaaaaaaa";
const merged = { number: 212, title: "Fix", clean: true };
const there = prefixName(SLUG, "web-2");
const copy = { id: "copy/web-2", name: "web-2" };
const nothing = { items: [], leftAlone: null };
const row: DiskItem = {
  ...copy,
  group: "copies",
  project: "web-2",
  bytes: 500,
  usedAt: null,
  tick: false,
  mergedIn: 212,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.busy = false;
  h.app.removingNames = new Set();
  h.app.projects = [
    { name: "web", root: "/web" },
    { name: "web-2", root: "/web-2", parentName: "web" },
    { name: "web-3", root: "/web-3", parentName: "web" },
    { name: there, root: prefixRoot(SLUG, "/web-2"), parentName: prefixName(SLUG, "web") },
  ];
  h.entries = {
    "/web": merged,
    "/web-2": merged,
    "/web-3": { ...merged, clean: false },
    [prefixRoot(SLUG, "/web-2")]: merged,
  };
  h.readMergedCopy.mockResolvedValue(merged);
  h.bridge.CopySpace.mockResolvedValue({ bytes: 500, freeable: [], running: false, inUse: null });
  h.app.removeProjectsBatch.mockImplementation(async (names: string[]) => names);
  h.bridge.DiskPlaces.mockResolvedValue([]);
  h.bridge.PeerInvoke.mockResolvedValue([]);
});

describe("finished copies", () => {
  it("are the merged ones with nothing left in them, on that computer", async () => {
    h.bridge.DiskPlaces.mockResolvedValue([{ id: "project/web", name: "web" }]);
    h.bridge.PeerInvoke.mockResolvedValue([]);
    expect(await readPlaces("")).toEqual([{ id: "project/web", name: "web" }, copy]);
    expect(await readPlaces(SLUG)).toEqual([{ id: `copy/${there}`, name: "web-2" }]);
  });

  it("aren't offered, or removed, once someone said never to clean them", async () => {
    const kept = { id: "project/web-2", name: "web-2", kept: true };
    h.bridge.DiskPlaces.mockResolvedValue([kept]);
    expect(await readPlaces("")).toEqual([kept]);
    expect((await cleanItem("", row)).problem).toBe("You asked lpm never to clean this.");
    expect(h.app.removeProjectsBatch).not.toHaveBeenCalled();
  });

  it("aren't offered while something uses them", async () => {
    expect(await lookIn("", copy)).toEqual({ items: [row], leftAlone: null });
    h.bridge.CopySpace.mockResolvedValueOnce({ bytes: 500, freeable: [], running: false, inUse: "node is running." });
    expect(await lookIn("", copy)).toEqual(nothing);
    h.busy = true;
    expect(await lookIn("", copy)).toEqual(nothing);
    h.busy = false;
    h.bridge.CopySpace.mockRejectedValueOnce(new Error("offline"));
    expect(await lookIn("", copy)).toEqual(nothing);
  });

  it("are deleted the way the sidebar deletes them", async () => {
    expect(await cleanItem("", row)).toEqual({ freed: 500, problem: null });
    expect(h.app.removeProjectsBatch).toHaveBeenCalledWith(["web-2"]);
  });

  it.each([
    ["it has new work", () => h.readMergedCopy.mockResolvedValue({ ...merged, clean: false })],
    ["the pull request can't be read", () => h.readMergedCopy.mockResolvedValue(null)],
    ["something uses it", () => h.bridge.CopySpace.mockResolvedValue({ bytes: 500, inUse: "node is running." })],
    ["it runs, on an older lpm", () => h.bridge.CopySpace.mockResolvedValue({ bytes: 500, running: true })],
    ["its folder can't be read", () => h.bridge.CopySpace.mockResolvedValue(null)],
    ["its use can't be checked", () => h.bridge.CopySpace.mockRejectedValue(new Error("offline"))],
    ["an agent is at work in it", () => (h.busy = true)],
    ["it is already going", () => (h.app.removingNames = new Set(["web-2"]))],
  ])("stay when %s", async (_, change) => {
    change();
    const done = await cleanItem("", row);
    expect(done.freed).toBe(0);
    expect(done.problem).toBeTruthy();
    expect(h.app.removeProjectsBatch).not.toHaveBeenCalled();
  });

  it("count as kept when deleting them fails", async () => {
    h.app.removeProjectsBatch.mockResolvedValue([]);
    expect(await cleanItem("", row)).toMatchObject({ freed: 0, problem: "It couldn't be deleted." });
  });
});

describe("a simulator to reset", () => {
  const simulator = { ...row, id: "simulator/1", group: "simulators" as const };

  it("is emptied where it is", async () => {
    h.bridge.DiskReset.mockResolvedValue({ freed: 3, problem: null });
    expect(await resetItem("", simulator)).toEqual({ freed: 3, problem: null });
    h.bridge.PeerInvoke.mockResolvedValue({ freed: 4, problem: null });
    expect(await resetItem(SLUG, simulator)).toEqual({ freed: 4, problem: null });
    expect(h.bridge.PeerInvoke).toHaveBeenCalledWith(SLUG, "disk_reset", { item: "simulator/1" });
  });

  it("is never deleted instead by an lpm that can't", async () => {
    h.bridge.PeerInvoke.mockRejectedValue("Command disk_reset not found");
    const done = await resetItem(SLUG, simulator);
    expect(done).toEqual({ freed: 0, problem: "Update lpm on that computer to reset it from here." });
    expect(h.bridge.PeerInvoke).toHaveBeenCalledTimes(1);
  });
});

describe("how the disk fills up", () => {
  it("isn't known on an older lpm", async () => {
    h.bridge.DiskOutlook.mockResolvedValue({ fullInDays: 9, less: null });
    expect(await readOutlook("")).toEqual({ fullInDays: 9, less: null });
    h.bridge.PeerInvoke.mockRejectedValue("Command disk_outlook not found");
    expect(await readOutlook(SLUG)).toBeNull();
  });
});

describe("other items", () => {
  const build = { ...row, id: "build/web", group: "build" as const };

  it("are named to the computer they are on", async () => {
    h.bridge.DiskClean.mockResolvedValue({ freed: 1, problem: null });
    h.bridge.PeerInvoke.mockResolvedValue({ freed: 2, problem: null });
    expect(await cleanItem("", build)).toEqual({ freed: 1, problem: null });
    expect(await cleanItem(SLUG, build)).toEqual({ freed: 2, problem: null });
    expect(h.bridge.PeerInvoke).toHaveBeenCalledWith(SLUG, "disk_clean", { item: "build/web" });
  });

  it("say why when the call fails", async () => {
    h.bridge.DiskClean.mockRejectedValue("The connection was lost.");
    expect(await cleanItem("", build)).toEqual({ freed: 0, problem: "The connection was lost." });
  });
});
