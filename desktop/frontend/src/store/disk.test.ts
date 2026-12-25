import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiskCleaned, DiskItem, DiskLook, DiskPlace } from "../diskItems";

const api = vi.hoisted(() => ({
  readPlaces: vi.fn(),
  lookIn: vi.fn(),
  readDisk: vi.fn(),
  cleanItem: vi.fn(),
  keepPlaceOn: vi.fn(),
  sizeInUse: vi.fn(),
  readOthers: vi.fn(),
  sizeOfOther: vi.fn(),
}));
vi.mock("../diskApi", () => api);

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
  api.cleanItem.mockResolvedValue({ freed: 100, problem: null });
  api.keepPlaceOn.mockResolvedValue(undefined);
  api.sizeInUse.mockResolvedValue(700);
});

describe("checking", () => {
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
    expect(useDisk.getState().left.map((l) => l.why)).toEqual(["Its services are running", "Couldn't be checked"]);
    expect(useDisk.getState().disk?.free).toBe(1000);
  });

  it("measures the projects in use last, once", async () => {
    const inUse = { items: [], leftAlone: { why: "Its services are running", inUse: true } };
    api.readPlaces.mockResolvedValue([place("project/web"), place("cache/xcode"), place("project/api")]);
    api.lookIn.mockImplementation(async (_: string, { id }: DiskPlace) => (id === "project/api" ? found(item("build/api")) : inUse));
    useDisk.getState().open();
    await vi.waitFor(() => expect(useDisk.getState().held).toEqual({ "project/web": 700 }));
    expect(useDisk.getState().checkedAt).not.toBeNull();
    useDisk.getState().leave();
    useDisk.getState().open();
    expect(api.sizeInUse).toHaveBeenCalledTimes(1);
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
    useDisk.getState().pick(["build/api"], false);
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

  it("goes on past an item that couldn't be deleted", async () => {
    api.cleanItem.mockResolvedValueOnce({ freed: 0, problem: "An agent is at work." });
    await useDisk.getState().clean();
    expect(api.cleanItem).toHaveBeenCalledTimes(2);
    useDisk.getState().finish();
    expect(ids()).toHaveLength(1);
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

  it("changes nothing on the page when it couldn't be saved", async () => {
    api.keepPlaceOn.mockRejectedValue("No space left on device");
    await expect(useDisk.getState().keep(web)).rejects.toBeTruthy();
    expect(ids()).toHaveLength(4);
  });
});
