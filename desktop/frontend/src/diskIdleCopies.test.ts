import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiskItem } from "./diskItems";
import { prefixName, prefixRoot } from "./peer/markers";
import type { UnsavedWork } from "./unsavedWork";

const h = vi.hoisted(() => ({
  app: { projects: [] as unknown[], removingNames: new Set<string>(), removeProjectsBatch: vi.fn() },
  settings: { pinnedProjects: [] as string[] },
  entries: {} as Record<string, unknown>,
  busy: false,
  work: vi.fn(),
  bridge: { CopySpace: vi.fn(), CopyUsed: vi.fn(), DiskPlaces: vi.fn(), PeerInvoke: vi.fn() },
}));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<typeof import("../bridge/commands")>()),
  ...h.bridge,
}));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => h.app } }));
vi.mock("./store/settings", () => ({ useSettingsStore: { getState: () => h.settings } }));
vi.mock("./store/mergedCopies", () => ({ useMergedCopies: { getState: () => ({ entries: h.entries }) } }));
vi.mock("./sidebarAgents", () => ({ agentBusy: () => h.busy }));
vi.mock("./unsavedWork", async (original) => ({
  ...(await original<typeof import("./unsavedWork")>()),
  loadUnsavedWork: h.work,
}));

const { cleanItem, lookIn, readPlaces } = await import("./diskApi");
const { onlyThere } = await import("./diskIdleCopies");

const SLUG = "aaaaaaaa";
const DAY = 86_400;
const daysAgo = (days: number) => Math.floor(Date.now() / 1000) - days * DAY;
const place = { id: "idle/web-2", name: "dark-mode" };
const nothing = { items: [], leftAlone: null };
const NONE: UnsavedWork = { changed: 0, untracked: 0, unpushed: 0, base: null };
const commits = (n: number): UnsavedWork => ({ ...NONE, onlyHere: { commits: n, offHead: 0 } });
let used: number;
let row: DiskItem;

beforeEach(() => {
  vi.clearAllMocks();
  used = daysAgo(37);
  row = {
    id: place.id,
    group: "idle",
    name: "Web",
    folder: "dark-mode",
    project: "web-2",
    bytes: 500,
    usedAt: used,
    tick: false,
    note: "3 commits not pushed",
    onlyHere: true,
  };
  h.busy = false;
  h.entries = {};
  h.settings.pinnedProjects = [];
  h.app.removingNames = new Set();
  h.app.projects = [
    { name: "web", label: "Web", root: "/web" },
    { name: "web-2", label: "dark-mode", root: "/web-2", parentName: "web" },
    { name: prefixName(SLUG, "api-2"), root: prefixRoot(SLUG, "/api-2"), parentName: prefixName(SLUG, "api") },
    { name: prefixName(SLUG, "api"), root: prefixRoot(SLUG, "/api") },
  ];
  h.app.removeProjectsBatch.mockImplementation(async (names: string[]) => names);
  h.bridge.CopyUsed.mockResolvedValue(used);
  h.bridge.CopySpace.mockResolvedValue({ bytes: 500, freeable: [], running: false, inUse: null });
  h.bridge.DiskPlaces.mockResolvedValue([]);
  h.bridge.PeerInvoke.mockResolvedValue([]);
  h.work.mockResolvedValue(commits(3));
});

describe("copies nobody uses", () => {
  it("are looked for among the copies on that computer", async () => {
    expect(await readPlaces("")).toEqual([place]);
    expect(await readPlaces(SLUG)).toEqual([{ id: `idle/${prefixName(SLUG, "api-2")}`, name: "api-2" }]);
  });

  it("are listed with when they were used and what is only in them", async () => {
    expect(await lookIn("", place)).toEqual({ items: [row], leftAlone: null });
    expect(h.bridge.CopyUsed).toHaveBeenCalledWith("web-2", 21);
  });

  it.each([
    ["used in the last 3 weeks", () => h.bridge.CopyUsed.mockResolvedValue(daysAgo(20))],
    ["on a computer that can't say", () => h.bridge.CopyUsed.mockRejectedValue("Command copy_used not found")],
    ["running", () => h.bridge.CopySpace.mockResolvedValue({ bytes: 500, running: true, inUse: null })],
    ["used by something", () => h.bridge.CopySpace.mockResolvedValue({ bytes: 500, inUse: "node is running." })],
    ["not to be read", () => h.work.mockRejectedValue(new Error("couldn't read the repository"))],
    ["pinned", () => (h.settings.pinnedProjects = ["web-2"])],
    ["being removed", () => (h.app.removingNames = new Set(["web-2"]))],
    ["one an agent works in", () => (h.busy = true)],
    ["finished", () => (h.entries = { "/web-2": { number: 1, title: "x", clean: true } })],
  ])("leave out one that is %s", async (_, change) => {
    change();
    expect(await lookIn("", place)).toEqual(nothing);
    expect((await cleanItem("", row)).freed).toBe(0);
    expect(h.app.removeProjectsBatch).not.toHaveBeenCalled();
  });

  it("leave lpm the way the sidebar removes them", async () => {
    expect(await cleanItem("", row)).toEqual({ freed: 500, problem: null });
    expect(h.app.removeProjectsBatch).toHaveBeenCalledWith(["web-2"]);
  });

  it("stay with work in them that nobody was told about", async () => {
    h.work.mockResolvedValue(commits(4));
    expect((await cleanItem("", row)).problem).toBe("What is only in it changed. Check again first.");
    expect(h.app.removeProjectsBatch).not.toHaveBeenCalled();
  });
});

it("says what is only in a copy", () => {
  expect(onlyThere(NONE)).toBeNull();
  expect(onlyThere(null)).toBe("not in Git");
  expect(onlyThere({ ...NONE, unpushed: 1 })).toBe("1 commit not pushed");
  expect(
    onlyThere({ ...NONE, changed: 3, untracked: 1, onlyHere: { commits: 2, offHead: 0, stashes: 1, ignored: [".env"] } }),
  ).toBe("2 commits not pushed · 4 files not committed · 1 stash · 1 ignored file differs");
});
