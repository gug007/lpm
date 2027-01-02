import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ setClaude: vi.fn(), setCodex: vi.fn(), success: vi.fn(), ok: vi.fn() }));

vi.mock("../../bridge/commands", () => ({
  SetClaudeAccountChoice: mocks.setClaude,
  SetCodexAccount: mocks.setCodex,
  CodexAccounts: () => Promise.reject(new Error("not read here")),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { success: mocks.success, error: vi.fn() } }));
vi.mock("../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("./orgAccountQuestion", () => ({ okToUseAccount: mocks.ok }));

import type { ProjectInfo } from "../types";
import { claudeNeedsSignIn, closeAccountSignIn, useAccountSignIn } from "./accountSignIn";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { pickClaudeAccount } from "./claudeAccountPick";
import { useCodexAccountsStore } from "./codexAccounts";
import { pickCodexAccount } from "./codexAccountPick";

const out = { signedIn: false, email: "" };
const signedIn = { signedIn: true, email: "ada@example.com" };
const asked = () => useAccountSignIn.getState().asked;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setClaude.mockResolvedValue(undefined);
  mocks.setCodex.mockResolvedValue(undefined);
  mocks.ok.mockResolvedValue(true);
  useAccountSignIn.setState({ asked: null });
  useAppStore.setState({ projects: [{ name: "shop" }] as ProjectInfo[] });
  useAccountsStore.setState({
    accounts: [{ id: "work", label: "Work" }, { id: "side", label: "Side" }],
    statuses: { default: signedIn, work: out, side: signedIn },
  });
  useCodexAccountsStore.setState({
    machines: {
      "": { accounts: [{ id: "team", label: "Team" }], statuses: { default: { ...signedIn, plan: "" }, team: { ...out, plan: "" } }, usage: {}, profileHome: false },
    },
  });
});

describe("picking a signed-out account", () => {
  it("signs it in first, then sets the project and says so", async () => {
    const picked = pickClaudeAccount(["shop"], { kind: "pin", id: "work" });
    expect(asked()).toMatchObject({ tool: "claude", host: null, account: { id: "work", label: "Work" } });
    expect(mocks.setClaude).not.toHaveBeenCalled();
    closeAccountSignIn(true);
    await picked;
    expect(asked()).toBeNull();
    expect(mocks.setClaude).toHaveBeenCalledWith("shop", { kind: "pin", id: "work" });
    expect(mocks.success).toHaveBeenCalledWith("New Claude sessions in shop use Work");
  });

  it("changes nothing when the sign-in is cancelled", async () => {
    const picked = pickClaudeAccount(["shop"], { kind: "pin", id: "work" });
    closeAccountSignIn(false);
    await picked;
    expect(mocks.setClaude).not.toHaveBeenCalled();
    expect(mocks.ok).not.toHaveBeenCalled();
  });

  it("asks for no sign-in where there is one", async () => {
    await pickClaudeAccount(["shop"], { kind: "pin", id: "side" });
    expect(asked()).toBeNull();
    expect(mocks.setClaude).toHaveBeenCalledOnce();
  });

  it("does the same for Codex", async () => {
    const cancelled = pickCodexAccount("shop", "team");
    expect(asked()).toMatchObject({ tool: "codex", account: { id: "team", label: "Team" } });
    closeAccountSignIn(false);
    await cancelled;
    expect(mocks.setCodex).not.toHaveBeenCalled();
    const picked = pickCodexAccount("shop", "team");
    closeAccountSignIn(true);
    await picked;
    expect(mocks.setCodex).toHaveBeenCalledWith("shop", "team");
    expect(mocks.success).toHaveBeenCalledWith("New Codex sessions in shop use Team");
  });
});

describe("claudeNeedsSignIn", () => {
  const machine = { accounts: [{ id: "work", label: "Work" }], statuses: { default: out, work: out } };

  it("leaves out a login that can't be replaced on a paired computer", () => {
    expect(claudeNeedsSignIn(null, machine, "default")).toBe(true);
    expect(claudeNeedsSignIn("abcdef12", machine, "default")).toBe(false);
    expect(claudeNeedsSignIn("abcdef12", { ...machine, replacesLogins: true }, "default")).toBe(true);
    expect(claudeNeedsSignIn("abcdef12", machine, "work")).toBe(true);
    expect(claudeNeedsSignIn(null, machine, "gone")).toBe(false);
  });
});
