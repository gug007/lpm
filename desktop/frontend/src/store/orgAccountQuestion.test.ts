import { beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ current: {} as { askOrgAccount?: boolean } }));

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./settings", async (original) => ({
  ...(await original<typeof import("./settings")>()),
  getSettings: () => settings.current,
}));

import { prefixName } from "../peer/markers";
import type { ProjectInfo } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { useClaudePoolStore, type ClaudePool, type PoolAccount } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";
import { answerOrgAccountQuestion, okToAutomateOn, okToUseAccount, useOrgAccountQuestion } from "./orgAccountQuestion";

const account = (id: string, plan: string, signedIn = true): PoolAccount => ({
  id,
  plan,
  signedIn,
  confirmed: true,
  email: "",
  planLabel: "",
});
const pool = (over: Partial<ClaudePool> = {}) =>
  ({
    allowed: [],
    accounts: [account("default", "max"), account("side", "pro"), account("work", "team"), account("out", "", false)],
    pools: [],
    ...over,
  }) as unknown as ClaudePool;
const ACCOUNTS = ["side", "work", "out"].map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1) }));

const asked = () => useOrgAccountQuestion.getState().question;
const use = (project: Partial<ProjectInfo>) =>
  useAppStore.setState({ projects: [{ name: "web", ...project } as ProjectInfo] });

beforeEach(() => {
  settings.current = {};
  useOrgAccountQuestion.setState({ question: null });
  useAccountsStore.setState({ accounts: ACCOUNTS });
  useClaudePoolStore.setState({ pool: pool() });
  use({});
});

describe("okToUseAccount", () => {
  it("asks before an organization's account, and goes by the answer", async () => {
    const yes = okToUseAccount(["web"], "work", "project");
    expect(asked()).toMatchObject({ account: "Work", use: { kind: "project", projectNames: ["web"] } });
    answerOrgAccountQuestion(true);
    expect(await yes).toBe(true);
    expect(asked()).toBeNull();

    const no = okToUseAccount(["web"], "work", "tab");
    answerOrgAccountQuestion(false);
    expect(await no).toBe(false);
  });

  it.each(["default", "side", "out"])("doesn't ask about %s", async (id) => {
    expect(await okToUseAccount(["web"], id, "project")).toBe(true);
    expect(asked()).toBeNull();
  });

  it("doesn't ask in a project already on the account", async () => {
    use({ claudeAccount: "work" });
    expect(await okToUseAccount(["web"], "work", "tab")).toBe(true);
  });

  it("doesn't ask about one already allowed to take turns, or with the setting off", async () => {
    useClaudePoolStore.setState({ pool: pool({ allowed: ["work"] }) });
    expect(await okToUseAccount(["web"], "work", "project")).toBe(true);
    useClaudePoolStore.setState({ pool: pool() });
    settings.current = { askOrgAccount: false };
    expect(await okToUseAccount(["web"], "work", "project")).toBe(true);
  });

  it("answers no to a question another one replaces", async () => {
    const first = okToUseAccount(["web"], "work", "project");
    void okToUseAccount(["web"], "work", "tab");
    expect(await first).toBe(false);
    expect(asked()?.use).toEqual({ kind: "tab" });
  });

  it("asks once for several projects, about those not on the account yet", async () => {
    useAppStore.setState({
      projects: [{ name: "web", claudeAccount: "work" }, { name: "api" }, { name: "docs" }] as ProjectInfo[],
    });
    const ok = okToUseAccount(["web", "api", "docs"], "work", "project");
    expect(asked()?.use).toEqual({ kind: "project", projectNames: ["api", "docs"] });
    answerOrgAccountQuestion(true);
    expect(await ok).toBe(true);
    expect(asked()).toBeNull();
  });

  it("goes by a paired computer's own accounts and setting", async () => {
    const machine = { accounts: ACCOUNTS, statuses: {}, usage: {}, pool: pool() };
    useMachineClaudeStore.setState({ machines: { abcdef12: machine } });
    const name = prefixName("abcdef12", "web");
    void okToUseAccount([name], "work", "project");
    expect(asked()?.use).toEqual({ kind: "project", projectNames: [name] });
    answerOrgAccountQuestion(false);
    useMachineClaudeStore.setState({ machines: { abcdef12: { ...machine, askOrg: false } } });
    expect(await okToUseAccount([name], "work", "project")).toBe(true);
  });
});

describe("okToAutomateOn", () => {
  const inWeb = { targets: ["web"], everyProject: false };
  const everywhere = { targets: [], everyProject: true };
  const standalone = { targets: [], everyProject: false };

  it.each([inWeb, everywhere, standalone])("asks before %o runs on an organization's account", async (scope) => {
    const ok = okToAutomateOn(null, "work", null, scope);
    expect(asked()).toMatchObject({ account: "Work", use: { kind: "automation" } });
    answerOrgAccountQuestion(false);
    expect(await ok).toBe(false);
  });

  it("doesn't ask again about the account it was saved with", async () => {
    expect(await okToAutomateOn(null, "work", "work", everywhere)).toBe(true);
    void okToAutomateOn(null, "work", "side", everywhere);
    expect(asked()).not.toBeNull();
  });

  it("doesn't ask where its projects use the account anyway", async () => {
    use({ claudeAccount: "work" });
    expect(await okToAutomateOn(null, "work", null, inWeb)).toBe(true);
    void okToAutomateOn(null, "work", null, everywhere);
    expect(asked()).not.toBeNull();
  });

  it("goes by the main login when that is an organization's", async () => {
    useClaudePoolStore.setState({ pool: pool({ accounts: [account("default", "team"), account("side", "pro")] }) });
    expect(await okToAutomateOn(null, "", null, standalone)).toBe(true);
    use({ claudeAccount: "side" });
    void okToAutomateOn(null, "", null, inWeb);
    expect(asked()?.account).toBe("Main login");
  });

  it("goes by the accounts of the computer it's saved on", async () => {
    const machine = { accounts: ACCOUNTS, statuses: {}, usage: {}, pool: pool({ allowed: ["work"] }) };
    useMachineClaudeStore.setState({ machines: { abcdef12: machine } });
    expect(await okToAutomateOn("abcdef12", "work", null, standalone)).toBe(true);
  });
});
