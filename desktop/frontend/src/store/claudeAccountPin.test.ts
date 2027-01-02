import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ set: vi.fn(), success: vi.fn(), error: vi.fn() }));

vi.mock("../../bridge/commands", () => ({ SetClaudeAccountChoice: mocks.set }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));

import type { ProjectInfo } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { setClaudeAccountChoice } from "./claudeAccountPin";
import { useClaudePoolStore, type ClaudePool } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";

const work = { kind: "pin", id: "work" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.set.mockResolvedValue(undefined);
  useAccountsStore.setState({ accounts: [{ id: "work", label: "Work" }] });
  useAppStore.setState({ projects: [{ name: "web" }, { name: "api" }, { name: "docs" }] as ProjectInfo[] });
});

it("names the project it set the account for", async () => {
  expect(await setClaudeAccountChoice(["web"], work)).toEqual(["web"]);
  expect(mocks.success).toHaveBeenCalledExactlyOnceWith("New Claude sessions in web use Work");
});

it("names the computer the project is on when it isn't this one", async () => {
  useAppStore.setState({ projects: [{ name: "peer-abcdef12-web", label: "web" }] as ProjectInfo[] });
  useMachineClaudeStore.setState({
    aliases: { abcdef12: "Studio" },
    machines: { abcdef12: { accounts: [{ id: "work", label: "Acme" }], statuses: {}, usage: {}, pool: null } },
    load: () => Promise.reject(new Error("away")),
  });
  await setClaudeAccountChoice(["peer-abcdef12-web"], work);
  expect(mocks.success).toHaveBeenCalledExactlyOnceWith("New Claude sessions in web on Studio use Acme");
});

it("sets several projects and says so once", async () => {
  expect(await setClaudeAccountChoice(["web", "api", "docs"], work)).toEqual(["web", "api", "docs"]);
  expect(mocks.set.mock.calls).toEqual([["web", work], ["api", work], ["docs", work]]);
  expect(mocks.success).toHaveBeenCalledExactlyOnceWith("New Claude sessions in 3 projects use Work");
});

it("sets the rest when one fails, and names that one", async () => {
  mocks.set.mockImplementation((name: string) => (name === "api" ? Promise.reject("no file") : Promise.resolve()));
  expect(await setClaudeAccountChoice(["web", "api", "docs"], work)).toEqual(["web", "docs"]);
  expect(mocks.error).toHaveBeenCalledExactlyOnceWith("Failed to change the Claude account for api: no file");
  expect(mocks.success).toHaveBeenCalledExactlyOnceWith("New Claude sessions in 2 projects use Work");
});

it("says what going by Settings means now", async () => {
  useClaudePoolStore.setState({ pool: { active: false, mainLabel: "Personal", pools: [] } as unknown as ClaudePool });
  await setClaudeAccountChoice(["web"], { kind: "main" });
  expect(mocks.success).toHaveBeenLastCalledWith("New Claude sessions in web use the same as Settings", {
    description: "Switching is off, so Personal.",
  });
  await setClaudeAccountChoice(["web"], { kind: "pin", id: "" });
  expect(mocks.success).toHaveBeenLastCalledWith("New Claude sessions in web use Personal");
  useClaudePoolStore.setState({ pool: null });
  await setClaudeAccountChoice(["web"], { kind: "pin", id: "" });
  expect(mocks.success).toHaveBeenLastCalledWith("New Claude sessions in web use your main login");
});
