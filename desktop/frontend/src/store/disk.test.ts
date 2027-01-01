import { beforeEach, describe, expect, it, vi } from "vitest";
import { groupRows, type DiskCleaned, type DiskItem, type DiskLook, type DiskPlace } from "../diskItems";
import { NO_PICKS } from "../diskPicks";

const api = vi.hoisted(() => ({
  readPlaces: vi.fn(),
  lookIn: vi.fn(),
  readDisk: vi.fn(),
  readOutlook: vi.fn(),
  cleanItem: vi.fn(),
  resetItem: vi.fn(),
  keepPlaceOn: vi.fn(),
  readPicksOn: vi.fn(),
  savePickOn: vi.fn(),
  resetPicksOn: vi.fn(),
  sizeInUse: vi.fn(),
  compareSizes: vi.fn(),
  noteCleaned: vi.fn(),
  addFolderOn: vi.fn(),
  forgetFolderOn: vi.fn(),
  readOthers: vi.fn(),
  sizeOfOther: vi.fn(),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../diskApi", () => api);
vi.mock("../notifications/toast", () => ({ toast }));

const { useDisk, isCleaning } = await import("./disk");
const fresh = useDisk.getState();

const item = (id: string, over: Partial<DiskItem> = {}): DiskItem => ({
  id,
  group: "build",
  name: id,
  project: null,
  bytes: 100,
  usedAt: null,
  tick: true,
  ...over,
});
const place = (id: string) => ({ id, name: id });
const found = (...items: DiskItem[]): DiskLook => ({ items, leftAlone: null });
const scanned = () => vi.waitFor(() => expect(useDisk.getState().checkedAt).not.toBeNull());
const ids = () => useDisk.getState().items.map((i) => i.id);

beforeEach(() => {
  vi.clearAllMocks();
  useDisk.setState(fresh, true);
  api.readPlaces.mockResolvedValue([place("project/web"), place("project/api")]);
  api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => found(item(id.replace("project", "build"))));
  api.readDisk.mockResolvedValue({ free: 1000, total: 5000, clones: true });
  api.readOutlook.mockResolvedValue({ fullInDays: 14, less: null });
  api.cleanItem.mockResolvedValue({ freed: 100, problem: null });
  api.resetItem.mockResolvedValue({ freed: 90, problem: null });
  api.keepPlaceOn.mockResolvedValue(undefined);
  api.sizeInUse.mockResolvedValue(700);
  api.compareSizes.mockResolvedValue({});
  api.noteCleaned.mockResolvedValue(undefined);
  api.forgetFolderOn.mockResolvedValue(undefined);
  api.readPicksOn.mockResolvedValue(NO_PICKS);
  api.savePickOn.mockResolvedValue(undefined);
  api.resetPicksOn.mockResolvedValue(undefined);
});

describe("checking", () => {
  it("orders the groups by size once it ends, and keeps that while it checks again", async () => {
    const sizes: Record<string, DiskItem> = {
      "project/web": item("build/web"),
      "cache/npm": item("cache/npm", { group: "caches", bytes: 900 }),
    };
    api.readPlaces.mockResolvedValue(Object.keys(sizes).map(place));
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => found(sizes[id]!));
    useDisk.getState().open();
    expect(useDisk.getState().order).toEqual([]);
    await scanned();
    expect(useDisk.getState().order).toEqual(["caches", "build"]);
    useDisk.getState().pick("caches", false);
    expect(useDisk.getState().order).toEqual(["caches", "build"]);
    sizes["cache/npm"] = item("cache/npm", { group: "caches", bytes: 1 });
    const again = useDisk.getState().scan();
    expect(useDisk.getState().order).toEqual(["caches", "build"]);
    await again;
    await scanned();
    expect(useDisk.getState().order).toEqual(["build", "caches"]);
  });

  it("lists what it finds and what it leaves alone", async () => {
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => {
      if (id === "project/api") return { items: [], leftAlone: { why: "Its services are running", inUse: true } };
      if (id === "cache/npm") throw new Error("no");
      return found(item("build/web"));
    });
    api.readPlaces.mockResolvedValue([place("project/web"), place("project/api"), place("cache/npm")]);
    useDisk.getState().open();
    await scanned();
    expect(ids()).toEqual(["build/web"]);
    expect(useDisk.getState().left.map((l) => l.why)).toEqual(["Its services are running", "It couldn't be read"]);
    expect(useDisk.getState().disk?.free).toBe(1000);
  });

  it("measures what is in use last, once", async () => {
    const inUse = { items: [], leftAlone: { why: "Its services are running", inUse: true } };
    api.readPlaces.mockResolvedValue([place("project/web"), place("cache/xcode"), place("project/api")]);
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => (id === "project/api" ? found(item("build/api")) : inUse));
    useDisk.getState().open();
    await vi.waitFor(() => expect(useDisk.getState().held).toEqual({ "project/web": 700, "cache/xcode": 700 }));
    expect(useDisk.getState().checkedAt).not.toBeNull();
    useDisk.getState().leave();
    useDisk.getState().open();
    expect(api.sizeInUse).toHaveBeenCalledTimes(2);
  });

  it("stops when the page closes and goes on with the rest when it opens again", async () => {
    const answers: ((look: DiskLook) => void)[] = [];
    api.readPlaces.mockResolvedValue(["a", "b", "c"].map(place));
    api.lookIn.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    useDisk.getState().open();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[0]!(found(item("build/a")));
    await vi.waitFor(() => expect(answers).toHaveLength(3));
    useDisk.getState().leave();
    answers.forEach((answer) => answer(found(item("build/late"))));
    await Promise.resolve();
    expect(ids()).toEqual(["build/a"]);

    api.lookIn.mockClear();
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => found(item(`build/${id}`)));
    useDisk.getState().open();
    await scanned();
    expect(ids()).toEqual(["build/a", "build/b", "build/c"]);
    expect(api.readPlaces).toHaveBeenCalledTimes(1);
    expect(api.lookIn).toHaveBeenCalledTimes(2);
  });

  it("unfolds the last automatic cleanup on its computer until the page closes", async () => {
    useDisk.getState().showLast("aaaaaaaa");
    useDisk.getState().open();
    useDisk.getState().leave();
    useDisk.getState().open();
    await scanned();
    expect(useDisk.getState()).toMatchObject({ machine: "aaaaaaaa", lastOpen: true });
    useDisk.getState().leave();
    await vi.waitFor(() => expect(useDisk.getState().lastOpen).toBe(false));
  });

  it("starts over when it was left before it knew where to look", async () => {
    useDisk.getState().open();
    useDisk.getState().leave();
    useDisk.getState().open();
    await scanned();
    expect(api.readPlaces).toHaveBeenCalledTimes(2);
    expect(ids()).toEqual(["build/web", "build/api"]);
  });

  it("keeps what it found for the next visit", async () => {
    useDisk.getState().open();
    await scanned();
    useDisk.getState().leave();
    useDisk.getState().open();
    expect(api.readPlaces).toHaveBeenCalledTimes(1);
  });

  it("keeps the last list while it checks again, and renews it place by place", async () => {
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => ({
      items: [item(id.replace("project", "build"))],
      leftAlone: id === "project/api" ? { why: "Its services are running", inUse: true } : null,
    }));
    void useDisk.getState().scan();
    await scanned();
    const before = useDisk.getState().checkedAt;
    const answers: ((look: DiskLook) => void)[] = [];
    api.lookIn.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    useDisk.getState().pick("build", false, [item("build/api")]);
    api.readPicksOn.mockResolvedValue(useDisk.getState().picks);
    void useDisk.getState().scan();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    expect(ids()).toEqual(["build/web", "build/api"]);
    expect(useDisk.getState()).toMatchObject({ checkedAt: null, sizesFrom: before, toCheck: 2 });
    expect(useDisk.getState().left).toHaveLength(1);
    await useDisk.getState().clean();
    expect(api.cleanItem).not.toHaveBeenCalled();

    answers[1]!(found());
    await vi.waitFor(() => expect(ids()).toEqual(["build/web"]));
    expect(useDisk.getState().left).toEqual([]);
    answers[0]!(found(item("build/web", { bytes: 70 })));
    await scanned();
    expect(useDisk.getState().items).toMatchObject([{ id: "build/web", bytes: 70 }]);
    expect(useDisk.getState().sizesFrom).toBeNull();
  });

  it("drops what is in a place that is gone, and starts empty on another computer", async () => {
    void useDisk.getState().scan();
    await scanned();
    api.readPlaces.mockResolvedValue([place("project/api")]);
    void useDisk.getState().scan();
    await scanned();
    expect(ids()).toEqual(["build/api"]);
    void useDisk.getState().scan("aaaaaaaa");
    expect(ids()).toEqual([]);
    expect(useDisk.getState().sizesFrom).toBeNull();
  });

  it("asks for an update when the other computer's lpm is too old", async () => {
    api.readPlaces.mockRejectedValue("Command disk_places not found");
    await useDisk.getState().scan("aaaaaaaa");
    expect(useDisk.getState().error).toMatch(/^Update lpm/);
  });
});

describe("cleaning", () => {
  beforeEach(async () => {
    void useDisk.getState().scan();
    await scanned();
  });

  it("deletes only what is ticked, one at a time, then says what is left", async () => {
    useDisk.getState().pick("build", false, [item("build/api")]);
    await useDisk.getState().clean();
    expect(api.cleanItem.mock.calls.map(([, i]) => (i as DiskItem).id)).toEqual(["build/web"]);
    expect(useDisk.getState().run).toMatchObject({ over: true, results: { "build/web": { freed: 100 } } });
    useDisk.getState().finish();
    expect(useDisk.getState().run).toBeNull();
    expect(ids()).toEqual(["build/api"]);
  });

  it("stops after the item it is on, and goes on when the page closes", async () => {
    let answer: (done: DiskCleaned) => void = () => {};
    api.cleanItem.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const over = useDisk.getState().clean();
    useDisk.getState().leave();
    expect(isCleaning(useDisk.getState())).toBe(true);
    await useDisk.getState().scan();
    expect(ids()).toHaveLength(2);
    useDisk.getState().stop();
    answer({ freed: 100, problem: null });
    await over;
    expect(api.cleanItem).toHaveBeenCalledTimes(1);
    expect(useDisk.getState().run?.over).toBe(true);
  });

  it("cleans one row alone, and leaves every tick as it was", async () => {
    useDisk.getState().pick("build", false, [item("build/api")]);
    const { picks } = useDisk.getState();
    await useDisk.getState().cleanThese("", [item("build/api")]);
    expect(api.cleanItem.mock.calls.map(([, one]) => one.id)).toEqual(["build/api"]);
    expect(useDisk.getState().picks).toEqual(picks);
    useDisk.getState().finish();
    expect(ids()).toEqual(["build/web"]);
    expect(api.savePickOn).toHaveBeenCalledTimes(1);
  });

  it("checks a computer that was cleaned before anyone looked at it", async () => {
    useDisk.getState().open();
    api.lookIn.mockClear();
    await useDisk.getState().cleanThese("aaaaaaaa", [item("build/web")]);
    expect(api.cleanItem).toHaveBeenCalledWith("aaaaaaaa", item("build/web"));
    expect(useDisk.getState()).toMatchObject({ machine: "aaaaaaaa", items: [], checkedAt: null });
    expect(api.lookIn).not.toHaveBeenCalled();
    useDisk.getState().finish();
    await scanned();
    expect(api.lookIn).toHaveBeenCalledTimes(2);
  });

  it("goes on past an item that couldn't be deleted", async () => {
    api.cleanItem.mockResolvedValueOnce({ freed: 0, problem: "An agent is at work." });
    await useDisk.getState().clean();
    expect(api.cleanItem).toHaveBeenCalledTimes(2);
    useDisk.getState().finish();
    expect(ids()).toHaveLength(1);
  });
});

describe("what is remembered of a check and a cleanup", () => {
  const start = async () => {
    void useDisk.getState().scan();
    await scanned();
  };

  it("compares what it found with an earlier day", async () => {
    const earlier = { "build/web": { at: 1, bytes: 40 } };
    api.compareSizes.mockResolvedValue(earlier);
    await start();
    expect(api.compareSizes).toHaveBeenCalledWith("", { "build/web": 100, "build/api": 100 });
    await vi.waitFor(() => expect(useDisk.getState().earlier).toEqual(earlier));
  });

  it("notes a cleanup after each thing that went, as one", async () => {
    await start();
    api.cleanItem.mockResolvedValueOnce({ freed: 60, problem: "Part of it is in use" });
    await useDisk.getState().clean();
    await vi.waitFor(() => expect(api.noteCleaned).toHaveBeenCalledTimes(2));
    const [first, second] = api.noteCleaned.mock.calls;
    expect(first![1]).toBe(second![1]);
    expect(first![2]).toEqual([{ group: "build", name: "build/web", freed: 60 }]);
    expect(second![2]).toEqual([
      { group: "build", name: "build/web", freed: 60 },
      { group: "build", name: "build/api", freed: 100 },
    ]);
  });

  it("cleans all the same when the other computer's lpm keeps no history", async () => {
    api.noteCleaned.mockRejectedValue("Command disk_note not found");
    api.compareSizes.mockRejectedValue("Command disk_checked not found");
    await start();
    await useDisk.getState().clean();
    expect(api.cleanItem).toHaveBeenCalledTimes(2);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("resetting simulators", () => {
  const simulators = [
    item("simulator/1", { group: "simulators" }),
    item("simulator/2", { group: "recent" }),
    item("build/web"),
  ];

  beforeEach(async () => {
    api.readPlaces.mockResolvedValue([place("simulators")]);
    api.lookIn.mockResolvedValue(found(...simulators));
    void useDisk.getState().scan();
    await scanned();
  });

  it("empties them and deletes the rest", async () => {
    await useDisk.getState().clean(true);
    expect(api.resetItem.mock.calls.map(([, one]) => one.id)).toEqual(["simulator/1", "simulator/2"]);
    expect(api.cleanItem.mock.calls.map(([, one]) => one.id)).toEqual(["build/web"]);
  });

  it("deletes them unless that was chosen", async () => {
    await useDisk.getState().clean();
    expect(api.resetItem).not.toHaveBeenCalled();
    expect(api.cleanItem).toHaveBeenCalledTimes(3);
  });
});

describe("how the disk fills up", () => {
  it("is read with a check and again after a cleanup", async () => {
    useDisk.getState().open();
    await scanned();
    await vi.waitFor(() => expect(useDisk.getState().outlook?.fullInDays).toBe(14));
    api.readOutlook.mockResolvedValue({ fullInDays: null, less: null });
    await useDisk.getState().clean();
    expect(useDisk.getState().outlook).toEqual({ fullInDays: null, less: null });
  });
});

describe("folders someone adds", () => {
  const scratch = { id: "folder/1", name: "~/scratch" };
  const own = item("folder/1", { group: "folders", tick: false });

  beforeEach(async () => {
    void useDisk.getState().scan();
    await scanned();
    api.addFolderOn.mockResolvedValue(scratch);
  });

  it("lists it unticked, and not any more once it's taken off", async () => {
    api.lookIn.mockResolvedValue(found(own));
    await useDisk.getState().addFolder("/Users/me/scratch");
    expect(api.addFolderOn).toHaveBeenCalledWith("", "/Users/me/scratch");
    expect(ids()).toEqual(["build/web", "build/api", "folder/1"]);
    expect(groupRows(useDisk.getState().items, NO_PICKS).at(-1)).toMatchObject({ id: "folders", state: "none" });

    await useDisk.getState().forgetFolder("folder/1");
    expect(api.forgetFolderOn).toHaveBeenCalledWith("", "folder/1");
    expect(ids()).toEqual(["build/web", "build/api"]);
  });

  it("stays ticked once it's emptied", async () => {
    api.lookIn.mockResolvedValue(found(own));
    await useDisk.getState().addFolder("/Users/me/scratch");
    useDisk.getState().pick("folders", true, [own]);
    await useDisk.getState().clean();
    expect(useDisk.getState().picks.items["folder/1"]).toMatchObject({ on: true });
  });
});

describe("remembering what is ticked", () => {
  const picked = (id: string, on: boolean, group = "build") => ({ groups: {}, items: { [id]: { group, on, at: 1 } } });
  const ticked = () => {
    const { items, picks } = useDisk.getState();
    return groupRows(items, picks).flatMap((g) => g.items.filter((i) => i.checked).map((i) => i.id));
  };
  const check = async () => {
    void useDisk.getState().scan();
    await scanned();
  };

  it("brings back what was ticked and keeps it after a cleanup and another check", async () => {
    api.readPicksOn.mockResolvedValue(picked("build/api", false));
    await check();
    expect(ticked()).toEqual(["build/web"]);
    await useDisk.getState().clean();
    useDisk.getState().finish();
    expect(ids()).toEqual(["build/api"]);
    expect(ticked()).toEqual([]);
    await check();
    expect(ticked()).toEqual(["build/web"]);
  });

  it("saves only what differs from lpm's choice, in the order it was ticked", async () => {
    await check();
    let done = () => {};
    api.savePickOn.mockReturnValueOnce(new Promise<void>((resolve) => (done = resolve)));
    useDisk.getState().pick("build", false);
    useDisk.getState().pick("build", true, [item("build/web")]);
    useDisk.getState().pick("build", true);
    await vi.waitFor(() => expect(api.savePickOn).toHaveBeenCalledTimes(1));
    done();
    await vi.waitFor(() => expect(api.savePickOn).toHaveBeenCalledTimes(3));
    expect(api.savePickOn.mock.calls).toEqual([
      ["", { group: "build", items: null, on: false }],
      ["", { group: "build", items: ["build/web"], on: true }],
      ["", { group: "build", items: null, on: null }],
    ]);
    expect(useDisk.getState().picks).toEqual(NO_PICKS);
  });

  it("goes back to lpm's choice", async () => {
    api.readPicksOn.mockResolvedValue(picked("build/api", false));
    await check();
    useDisk.getState().reset();
    expect(ticked()).toEqual(["build/web", "build/api"]);
    await vi.waitFor(() => expect(api.resetPicksOn).toHaveBeenCalledWith(""));
  });

  it("unticks what was only for this once", async () => {
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) =>
      found(item(id.replace("project", "build")), item(id.replace("project", "packages"), { group: "packages", tick: false })),
    );
    useDisk.getState().open();
    await scanned();
    useDisk.getState().pick("packages", true);
    await useDisk.getState().clean(false, ["packages"]);
    expect(api.cleanItem.mock.calls.map(([, one]) => one.id)).toContain("packages/web");
    expect(useDisk.getState().picks).toEqual(NO_PICKS);
    expect(api.savePickOn).toHaveBeenLastCalledWith("", { group: "packages", items: null, on: null });
  });

  it("forgets the tick of what is deleted for good", async () => {
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) =>
      found(item(id.replace("project", "simulator"), { group: "simulators", tick: false })),
    );
    await check();
    useDisk.getState().pick("simulators", true, [item("simulator/web", { group: "simulators", tick: false })]);
    await useDisk.getState().clean();
    await vi.waitFor(() => expect(api.savePickOn).toHaveBeenCalledTimes(2));
    expect(api.savePickOn).toHaveBeenLastCalledWith("", { group: "simulators", items: ["simulator/web"], on: null });
    expect(useDisk.getState().picks).toEqual(NO_PICKS);
  });

  it("says when it can't save, and saves the next one", async () => {
    await check();
    api.savePickOn.mockRejectedValueOnce("No space left on device");
    useDisk.getState().pick("build", false, [item("build/web")]);
    useDisk.getState().pick("build", false, [item("build/api")]);
    await vi.waitFor(() => expect(api.savePickOn).toHaveBeenCalledTimes(2));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(ticked()).toEqual([]);
  });

  it("keeps ticks for the visit when the other computer's lpm is too old", async () => {
    api.readPicksOn.mockRejectedValue("Command disk_picks not found");
    await useDisk.getState().scan("aaaaaaaa");
    await scanned();
    useDisk.getState().pick("build", false, [item("build/api")]);
    expect(ticked()).toEqual(["build/web"]);
    await useDisk.getState().scan("aaaaaaaa");
    await scanned();
    expect(ticked()).toEqual(["build/web"]);
    expect(useDisk.getState().memory).toBe("older");
    expect(api.savePickOn).not.toHaveBeenCalled();
  });

  it("saves nothing over ticks it can't read until they are reset", async () => {
    api.readPicksOn.mockRejectedValue("what you ticked couldn't be read: EOF");
    await check();
    useDisk.getState().pick("build", false);
    expect(useDisk.getState().memory).toBe("unread");
    useDisk.getState().reset();
    useDisk.getState().pick("build", false);
    await vi.waitFor(() => expect(api.savePickOn).toHaveBeenCalledTimes(1));
    expect(api.resetPicksOn).toHaveBeenCalledTimes(1);
  });
});

describe("never cleaning something", () => {
  const web = { id: "project/web", name: "web" };

  beforeEach(async () => {
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => {
      const name = id.replace("project/", "");
      return found(item(`build/${name}`, { project: name }), item(`packages/${name}`, { group: "packages", project: name }));
    });
    void useDisk.getState().scan();
    await scanned();
  });

  it("takes all of the project off the list, and back when it's allowed again", async () => {
    await useDisk.getState().keep(web);
    expect(api.keepPlaceOn).toHaveBeenCalledWith("", "project/web", true);
    expect(ids()).toEqual(["build/api", "packages/api"]);
    expect(useDisk.getState().left).toEqual([expect.objectContaining({ ...web, kept: true, inUse: false })]);

    await useDisk.getState().allow(web);
    expect(api.keepPlaceOn).toHaveBeenLastCalledWith("", "project/web", false);
    expect(useDisk.getState().left).toEqual([]);
    expect(ids()).toEqual(["build/api", "packages/api", "build/web", "packages/web"]);
  });

  it("keeps its leftover worktrees through another look at it, and brings them back with it", async () => {
    const trees = { id: "worktrees/web", name: "Worktrees of web" };
    const tree = item("worktree/web/fix", { group: "worktrees", project: "web", tick: false });
    api.readPlaces.mockResolvedValue([place("project/web"), place("project/api"), trees]);
    const look = api.lookIn.getMockImplementation()!;
    api.lookIn.mockImplementation(async (machine: string, one: DiskPlace) => (one.id === trees.id ? found(tree) : look(machine, one)));
    void useDisk.getState().scan();
    await scanned();
    await useDisk.getState().lookAgain(web);
    expect(ids()).toContain(tree.id);
    await useDisk.getState().keep(web);
    expect(ids()).not.toContain(tree.id);
    await useDisk.getState().allow(web);
    expect(ids().filter((id) => id === tree.id)).toHaveLength(1);
  });

  it("changes nothing on the page when it couldn't be saved", async () => {
    api.keepPlaceOn.mockRejectedValue("No space left on device");
    await expect(useDisk.getState().keep(web)).rejects.toBeTruthy();
    expect(ids()).toHaveLength(4);
  });
});
