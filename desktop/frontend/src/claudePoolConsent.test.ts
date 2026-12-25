import { describe, expect, it } from "vitest";
import { accountsToAsk, allowing, consentChange, consentMembers, listsWaiting } from "./claudePoolConsent";
import type { ClaudePool, PoolAccount, PoolView } from "./store/claudePool";

const account = (id: string, over: Partial<PoolAccount> = {}): PoolAccount => ({
  id,
  confirmed: false,
  signedIn: true,
  email: `${id}@example.com`,
  plan: "pro",
  planLabel: "Pro",
  ...over,
});

const ownList = (project: string, members: string[]): PoolView => ({
  key: `project:${project}`,
  project,
  members,
  current: null,
  pick: null,
});

const pool = (over: Partial<ClaudePool> = {}) =>
  ({
    maxMembers: 3,
    main: ["default"],
    allowed: [],
    accounts: [
      account("default"),
      account("work", { plan: "team" }),
      account("side"),
      account("out", { signedIn: false }),
    ],
    pools: [{ ...ownList("", ["default"]), key: "__main__", project: null }],
    ...over,
  }) as ClaudePool;

const turnOn = { patch: { enabled: true } };

describe("turning switching on", () => {
  it("asks about every signed-in account, the ones taking turns first", () => {
    expect(consentMembers(turnOn, pool())).toEqual(["default", "work", "side"]);
    expect(consentMembers(turnOn, pool({ main: ["side", "default"] }))).toEqual(["side", "default", "work"]);
  });

  it("makes the ticked accounts the ones that take turns", () => {
    expect(consentChange(turnOn, pool(), ["default", "side"])).toEqual({
      enabled: true,
      consent: true,
      confirm: ["default", "side"],
      main: ["default", "side"],
    });
  });

  it("leaves out an account that isn't ticked", () => {
    const change = consentChange(turnOn, pool({ main: ["default", "side"] }), ["side"]);
    expect(change.main).toEqual(["side"]);
    expect(change.confirm).toEqual(["side"]);
  });

  it("allows an organization's account only when it's ticked", () => {
    expect(consentChange(turnOn, pool(), ["default"]).allowed).toBeUndefined();
    expect(consentChange(turnOn, pool({ allowed: ["old"] }), ["default", "work"]).allowed).toEqual(["old", "work"]);
  });

  it("keeps a signed-out account's place while there's room, without confirming it", () => {
    const three = pool({ main: ["out", "default"] });
    expect(consentChange(turnOn, three, ["default", "side"])).toMatchObject({
      main: ["out", "default", "side"],
      confirm: ["default", "side"],
    });
    expect(consentChange(turnOn, three, ["default", "work", "side"]).main).toEqual(["default", "work", "side"]);
  });
});

describe("adding an account to a list", () => {
  it("asks only about that account and never touches switching or the turns", () => {
    const request = { patch: allowing(pool(), ["work"]), members: ["work"] };
    expect(consentMembers(request, pool())).toEqual(["work"]);
    expect(consentChange(request, pool(), ["work"])).toEqual({ allowed: ["work"], consent: true, confirm: ["work"] });
  });
});

it("asks about accounts not confirmed, and organizations' ones not allowed", () => {
  const some = pool({
    accounts: [
      account("default", { confirmed: true }),
      account("side"),
      account("work", { plan: "team", confirmed: true }),
      account("out", { signedIn: false }),
    ],
  });
  expect(accountsToAsk(some, ["default", "side", "work", "out"])).toEqual(["side", "work"]);
  expect(accountsToAsk({ ...some, allowed: ["work"] }, ["work"])).toEqual([]);
});

it("names the projects whose own list still waits for a tick", () => {
  const lists = pool({ pools: [ownList("docs", ["side", "out"]), ownList("api", ["default"])] });
  expect(listsWaiting(lists, ["default"])).toEqual({ projects: ["docs"], accounts: ["side"] });
  expect(listsWaiting(lists, ["default", "side"])).toEqual({ projects: [], accounts: [] });
});
