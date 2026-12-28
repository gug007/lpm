import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../agentDialogScreen", () => ({ readAgentDialog: () => null, answerAgentDialog: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../components/InteractivePane", () => ({
  hasInteractivePaneSession: () => true,
  isInteractivePaneSessionDead: () => false,
}));

import { agentModelPick, setAgentModelPick } from "../store/agentModelPicks";
import { claudeSwitched } from "../store/claudeLevelSet";
import { applyClaude } from "./claudeModelSwitch";

const RULE = "─".repeat(40);
const input = (label = "") => [`${RULE}${label && ` ${label} ─`}`, "❯ ", RULE].join("\n");

async function switchLevel(effort: string, screen: string) {
  const done = applyClaude({ terminalId: "t1", target: { model: "", effort }, submit: () => true, screen: () => screen });
  await vi.runAllTimersAsync();
  await done;
  return agentModelPick("t1").effort;
}

beforeEach(() => {
  vi.useFakeTimers();
  setAgentModelPick("t1", { model: "opus", effort: "ultracode" });
});
afterEach(() => vi.useRealTimers());

it("still says Ultracode when only the level under it changed", async () => {
  expect(await switchLevel("high", input("ultracode"))).toBe("ultracode");
});

it("says the new level where Ultracode is off", async () => {
  expect(await switchLevel("high", input())).toBe("high");
});

it("notes the level it switched to, and leaves it be through Ultracode", async () => {
  await switchLevel("low", input());
  await switchLevel("ultracode", input("ultracode"));
  expect(claudeSwitched("t1", "effort")?.value).toBe("low");
});
