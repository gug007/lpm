import { describe, expect, it, vi } from "vitest";

vi.mock("../bridge/commands", () => ({
  AcceptClaudePoolPick: vi.fn(),
  ClaudePoolState: vi.fn(),
  ResumeClaudePool: vi.fn(),
  SetClaudePool: vi.fn(),
  LoadClaudeAccounts: vi.fn(async () => ({ accounts: [] })),
  SaveClaudeAccounts: vi.fn(),
  RemoveClaudeAccount: vi.fn(),
  ClaudeAccountsStatus: vi.fn(async () => ({ statuses: [] })),
  ClaudeAccountUsage: vi.fn(async () => ({ usage: {} })),
}));
vi.mock("../bridge/runtime", () => ({
  EventsOn: vi.fn(() => () => {}),
}));

import { effectiveChoice, mainAccountsText, ownChoice, projectAccount, projectPool } from "./claudeProjectPool";
import type { ClaudePool, PoolView } from "./store/claudePool";
import type { ProjectInfo } from "./types";

const MAIN: PoolView = { key: "__main__", project: null, members: ["default", "work"], current: "work", pick: null };
const API: PoolView = { key: "project:api", project: "api", members: ["side", "home"], current: "side", pick: null };
const pool = { active: true, pools: [MAIN, API] } as unknown as ClaudePool;

function project(fields: Partial<ProjectInfo>): ProjectInfo {
  return { name: "api", isRemote: false, ...fields } as ProjectInfo;
}

describe("ownChoice", () => {
  it("reads the pin first, then the list, then neither", () => {
    expect(ownChoice(project({ claudeAccount: "", claudeAccounts: ["side"] }))).toEqual({ kind: "pin", id: "" });
    expect(ownChoice(project({ claudeAccounts: ["side"] }))).toEqual({ kind: "list", ids: ["side"] });
    expect(ownChoice(project({}))).toEqual({ kind: "main" });
  });

  it("has a copy follow its parent until it sets a key, even an empty list", () => {
    expect(ownChoice(project({ parentName: "web" }))).toEqual({ kind: "parent" });
    expect(ownChoice(project({ parentName: "web", claudeAccounts: [] }))).toEqual({ kind: "main" });
  });
});

describe("effectiveChoice", () => {
  const copy = project({ name: "api-2", parentName: "api" });

  it("goes by the parent for a copy that follows it", () => {
    expect(effectiveChoice(copy, [project({ claudeAccount: "work" }), copy])).toEqual({ kind: "pin", id: "work" });
  });

  it("goes by the main accounts when the parent sets nothing or is gone", () => {
    expect(effectiveChoice(copy, [project({}), copy])).toEqual({ kind: "main" });
    expect(effectiveChoice(copy, [copy])).toEqual({ kind: "main" });
  });
});

describe("projectPool", () => {
  it("has no pool for a pinned project", () => {
    expect(projectPool(project({ claudeAccount: "work", claudeAccounts: ["side"] }), [], pool)).toBeUndefined();
    expect(projectPool(project({ claudeAccount: "" }), [], pool)).toBeUndefined();
  });

  it("uses the project's own list", () => {
    expect(projectPool(project({ claudeAccounts: ["side", "home"] }), [], pool)).toBe(API);
  });

  it("uses the main accounts with no keys or an empty list", () => {
    expect(projectPool(project({ name: "web" }), [], pool)).toBe(MAIN);
    expect(projectPool(project({ name: "web", claudeAccounts: [] }), [], pool)).toBe(MAIN);
  });

  it("follows the parent's list on a copy with no keys of its own", () => {
    const parent = project({ claudeAccounts: ["side", "home"] });
    const copy = project({ name: "api-2", parentName: "api" });
    expect(projectPool(copy, [parent, copy], pool)).toBe(API);
  });

  it("falls back to the main accounts when a list has no pool", () => {
    expect(projectPool(project({ name: "web", claudeAccounts: ["gone"] }), [], pool)).toBe(MAIN);
  });
});

describe("mainAccountsText", () => {
  const names: Record<string, string> = { default: "Main login", work: "Work" };
  const text = (over: Partial<ClaudePool>, current = "default") =>
    mainAccountsText({ ...pool, pools: [{ ...MAIN, current }], ...over } as ClaudePool, (id) => names[id]);

  it("lists the turn order, and where it is once past the first", () => {
    expect(text({})).toBe("Main login, then Work");
    expect(text({}, "work")).toBe("Main login, then Work · now Work");
  });

  it("says why there is one account while switching doesn't run", () => {
    expect(text({ active: false })).toBe("Switching is off, so Main login");
    expect(text({ paused: "hold" }, "work")).toBe("Switching is paused, so Work");
    expect(mainAccountsText(null, (id) => names[id])).toBe("Main login");
  });
});

describe("projectAccount", () => {
  const registered = ["work", "side", "home"];

  it("uses a pin to a registered account, else the main login", () => {
    expect(projectAccount(project({ claudeAccount: "home" }), [], pool, registered)).toBe("home");
    expect(projectAccount(project({ claudeAccount: "" }), [], pool, registered)).toBe("default");
    expect(projectAccount(project({ claudeAccount: "gone" }), [], pool, registered)).toBe("default");
  });

  it("uses the pool's current account", () => {
    expect(projectAccount(project({ claudeAccounts: ["side", "home"] }), [], pool, registered)).toBe("side");
    expect(projectAccount(project({ name: "web" }), [], pool, registered)).toBe("work");
  });

  it("leaves lpm's own login to the backend", () => {
    const idle = { active: false, pools: [{ ...MAIN, current: null }] } as unknown as ClaudePool;
    expect(projectAccount(project({ name: "web" }), [], idle, registered)).toBeNull();
    expect(projectAccount(project({ name: "web" }), [], null, registered)).toBeNull();
  });
});
