import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LpmCommandLists } from "../lpmCommands";

const bridge = vi.hoisted(() => ({
  ListLpmCommands: vi.fn<(project: string) => Promise<LpmCommandLists>>(),
  SaveLpmCommand: vi.fn<(...args: unknown[]) => Promise<LpmCommandLists>>(),
  changed: null as ((project: unknown) => void) | null,
}));

vi.mock("../../bridge/commands", () => ({
  ListLpmCommands: bridge.ListLpmCommands,
  SaveLpmCommand: bridge.SaveLpmCommand,
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, callback: (project: unknown) => void) => {
    if (name === "lpm-commands-changed") bridge.changed = callback;
    return () => {};
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const listing = (...names: string[]): LpmCommandLists => ({
  global: {
    folders: [],
    commands: names.map((name) => ({ name, scope: "global", folder: null, description: "", body: "x", argumentHint: "" })),
  },
  project: null,
  projectError: null,
});

let store: typeof import("./lpmCommands");
const state = () => store.useLpmCommandsStore.getState();
const load = (project = "web") => state().load(project);
const names = (project = "web") => state().byProject[project]?.global.commands.map((c) => c.name);
const settle = () => new Promise((r) => setTimeout(r));
const save = () =>
  store.saveLpmCommand("web", { name: "b", scope: "global", folder: null, description: "", body: "x" } as never, null);

beforeEach(async () => {
  vi.resetModules();
  bridge.ListLpmCommands.mockReset();
  bridge.SaveLpmCommand.mockReset();
  store = await import("./lpmCommands");
});

describe("reading a project's skills", () => {
  it("keeps why a read failed, drops it once another starts, and shows what that one reads", async () => {
    bridge.ListLpmCommands.mockRejectedValueOnce(new Error("peer request timed out"));
    await load();
    expect(state().failed).toEqual({ web: "peer request timed out" });
    const second = deferred<LpmCommandLists>();
    bridge.ListLpmCommands.mockReturnValueOnce(second.promise);
    const reading = load();
    expect(state().failed).toEqual({});
    second.resolve(listing("a"));
    await reading;
    expect(names()).toEqual(["a"]);
  });

  it("keeps showing the lists it has when a later read fails", async () => {
    bridge.ListLpmCommands.mockResolvedValueOnce(listing("a"));
    await load();
    bridge.ListLpmCommands.mockRejectedValueOnce("boom");
    await load();
    expect(names()).toEqual(["a"]);
    expect(state().failed).toEqual({});
  });

  it("fails one project without touching another", async () => {
    bridge.ListLpmCommands.mockImplementation((p) => (p === "web" ? Promise.reject("gone") : Promise.resolve(listing("a"))));
    await Promise.all([load("web"), load("api")]);
    expect(state().failed).toEqual({ web: "gone" });
    expect(names("api")).toEqual(["a"]);
  });

  it("never lets a read from before a save replace what the save answered", async () => {
    const early = deferred<LpmCommandLists>();
    bridge.ListLpmCommands.mockReturnValueOnce(early.promise);
    const reading = load();
    bridge.SaveLpmCommand.mockResolvedValueOnce(listing("a", "b"));
    await save();
    early.resolve(listing("a"));
    await reading;
    expect(names()).toEqual(["a", "b"]);
  });

  it("never says a read failed over what a save answered meanwhile", async () => {
    const early = deferred<LpmCommandLists>();
    bridge.ListLpmCommands.mockReturnValueOnce(early.promise);
    const reading = load();
    bridge.SaveLpmCommand.mockResolvedValueOnce(listing("b"));
    await save();
    early.reject("peer disconnected");
    await reading;
    expect(state().failed).toEqual({});
    expect(names()).toEqual(["b"]);
  });

  it("reads once more when a change is announced while it's reading", async () => {
    const early = deferred<LpmCommandLists>();
    bridge.ListLpmCommands.mockResolvedValueOnce(listing("a"));
    await load();
    bridge.ListLpmCommands.mockReturnValueOnce(early.promise).mockResolvedValueOnce(listing("a", "new"));
    const reading = load();
    bridge.changed!("web");
    early.resolve(listing("a"));
    await reading;
    await settle();
    expect(names()).toEqual(["a", "new"]);
    expect(bridge.ListLpmCommands).toHaveBeenCalledTimes(3);
  });

  it("tries a project whose read failed again when a change is announced", async () => {
    bridge.ListLpmCommands.mockRejectedValueOnce("peer not connected").mockResolvedValueOnce(listing("a"));
    await load();
    bridge.changed!("");
    await settle();
    expect(names()).toEqual(["a"]);
  });
});
