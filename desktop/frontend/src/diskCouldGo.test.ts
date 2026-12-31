import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiskItem, DiskLook } from "./diskItems";

const api = vi.hoisted(() => ({ readPlaces: vi.fn(), readPicksOn: vi.fn(), lookIn: vi.fn() }));
const page = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock("./diskApi", () => api);
vi.mock("./store/disk", () => ({ useDisk: { getState: () => page.state } }));

const item = (id: string, more: Partial<DiskItem> = {}): DiskItem => ({
  id,
  group: "build",
  name: id,
  project: null,
  bytes: 1e9,
  usedAt: null,
  tick: true,
  ...more,
});
const look = (...items: DiskItem[]): DiskLook => ({ items, leftAlone: null });
const PICKS = { groups: {}, items: {} };

let addUpCouldGo: typeof import("./diskCouldGo").addUpCouldGo;
let couldGoBytes: typeof import("./diskCouldGo").couldGoBytes;
let forgetCouldGo: typeof import("./diskCouldGo").forgetCouldGo;
const saidBytes = (done: ReturnType<typeof vi.fn>) => (done.mock.calls.length > 0 ? couldGoBytes(done.mock.calls[0]![0]) : null);
const settled = () => vi.waitFor(() => expect(api.readPlaces).toHaveBeenCalled()).then(() => new Promise((r) => setTimeout(r)));

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  page.state = { machine: "", checkedAt: null, items: [], picks: PICKS, run: null };
  api.readPicksOn.mockResolvedValue(PICKS);
  api.readPlaces.mockResolvedValue([{ id: "project/web", name: "web" }, { id: "project/api", name: "api" }]);
  api.lookIn.mockImplementation(async (_: string, place: { id: string }) =>
    place.id === "project/web"
      ? look(item("build/web", { bytes: 4e9 }), item("simulator/x", { group: "simulators", bytes: 50e9 }))
      : look(item("build/api", { bytes: 2e9 }), item("packages/api", { group: "packages", tick: false, bytes: 9e9 })),
  );
  ({ addUpCouldGo, couldGoBytes, forgetCouldGo } = await import("./diskCouldGo"));
});

describe("addUpCouldGo", () => {
  it("takes what the page found lately, and reads nothing", () => {
    page.state = { ...page.state, checkedAt: Date.now(), items: [item("build/web", { bytes: 3e9 })] };
    const done = vi.fn();
    addUpCouldGo("", done);
    expect(saidBytes(done)).toBe(3e9);
    expect(api.readPlaces).not.toHaveBeenCalled();
  });

  it("leaves out what the page cleaned since", () => {
    page.state = {
      ...page.state,
      checkedAt: Date.now(),
      items: [item("build/web", { bytes: 3e9 }), item("build/api")],
      run: { results: { "build/web": { freed: 3e9, problem: null } } },
    };
    const done = vi.fn();
    addUpCouldGo("", done);
    expect(saidBytes(done)).toBe(1e9);
  });

  it("adds up what is picked and comes back by itself, once for that computer", async () => {
    page.state = { ...page.state, checkedAt: Date.now(), items: [item("build/here")] };
    const done = vi.fn();
    addUpCouldGo("abcd1234", done);
    await vi.waitFor(() => expect(saidBytes(done)).toBe(6e9));
    expect(api.lookIn.mock.calls.map(([machine]) => machine)).toEqual(["abcd1234", "abcd1234"]);

    const again = vi.fn();
    addUpCouldGo("abcd1234", again);
    expect(saidBytes(again)).toBe(6e9);
    expect(api.readPlaces).toHaveBeenCalledTimes(1);
  });

  it("is one pass for all who ask, which goes on where it stopped", async () => {
    const answers: ((found: DiskLook) => void)[] = [];
    api.lookIn.mockImplementation(() => new Promise((answer) => answers.push(answer)));
    const [first, second] = [vi.fn(), vi.fn()];
    const stopFirst = addUpCouldGo("", first);
    const stopSecond = addUpCouldGo("", second);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    expect(api.readPlaces).toHaveBeenCalledTimes(1);

    stopFirst();
    answers[0]!(look(item("build/web", { bytes: 4e9 })));
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    stopSecond();
    answers[1]!(look(item("build/api", { bytes: 2e9 })));
    await new Promise((r) => setTimeout(r));

    const again = vi.fn();
    addUpCouldGo("", again);
    await vi.waitFor(() => expect(answers).toHaveLength(3));
    answers[2]!(look(item("build/api", { bytes: 2e9 })));
    await vi.waitFor(() => expect(saidBytes(again)).toBe(6e9));
    expect(api.readPlaces).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it("doesn't look where nothing comes back", async () => {
    api.readPlaces.mockResolvedValue([
      { id: "android", name: "Android tools", forGood: true },
      { id: "simulators", name: "Simulators", forGood: true },
      { id: "project/api", name: "api" },
    ]);
    const done = vi.fn();
    addUpCouldGo("", done);
    await vi.waitFor(() => expect(saidBytes(done)).toBe(2e9 + 2e9));
    expect(api.lookIn.mock.calls.map(([, place]) => place.id)).toEqual(["simulators", "project/api"]);
  });

  it("follows what the person unticked", async () => {
    api.readPicksOn.mockResolvedValue({ groups: {}, items: { "build/web": { group: "build", on: false, at: 1 } } });
    const done = vi.fn();
    addUpCouldGo("", done);
    await vi.waitFor(() => expect(saidBytes(done)).toBe(2e9));
  });

  it("leaves out what someone ticked besides, and what is in use", async () => {
    api.readPlaces.mockResolvedValue([{ id: "project/api", name: "api" }]);
    api.readPicksOn.mockResolvedValue({ groups: { packages: true }, items: {} });
    api.lookIn.mockResolvedValue(
      look(item("build/api", { bytes: 2e9 }), item("packages/api", { group: "packages", tick: false, bytes: 9e9 }), item("build/busy", { busy: "In use" })),
    );
    const done = vi.fn();
    addUpCouldGo("", done);
    await vi.waitFor(() => expect(saidBytes(done)).toBe(2e9));
    expect(done.mock.calls[0]![0]).toMatchObject([{ id: "build", state: "all", items: [{ id: "build/api", checked: true }] }]);
  });

  it("looks again once some of it was cleaned", async () => {
    const [first, second] = [vi.fn(), vi.fn()];
    addUpCouldGo("", first);
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    forgetCouldGo("");
    addUpCouldGo("", second);
    await vi.waitFor(() => expect(second).toHaveBeenCalled());
    expect(api.readPlaces).toHaveBeenCalledTimes(2);
  });

  it("says nothing when the computer can't be read or it is stopped", async () => {
    const done = vi.fn();
    api.readPlaces.mockRejectedValueOnce(new Error("unknown command"));
    addUpCouldGo("", done);
    await settled();
    addUpCouldGo("", done)();
    await settled();
    expect(done).not.toHaveBeenCalled();
    expect(api.lookIn).not.toHaveBeenCalled();
  });
});
