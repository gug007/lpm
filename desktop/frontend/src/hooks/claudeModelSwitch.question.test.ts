import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Claude's "Switch model?" question, asked a while after the command went in.
const claude = vi.hoisted(() => ({ asking: false, answered: 0, takesAnswer: true, live: true, error: vi.fn() }));
const QUESTION = {
  question: "Switch model?",
  options: [{ label: "Yes, switch to Sonnet 5.6" }, { label: "No, go back" }],
};

vi.mock("../agentDialogScreen", () => ({
  readAgentDialog: () => (claude.asking ? QUESTION : null),
  answerAgentDialog: async () => {
    if (!claude.takesAnswer) return "changed";
    claude.asking = false;
    claude.answered++;
    return "sent";
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { error: claude.error } }));
vi.mock("../components/InteractivePane", () => ({
  hasInteractivePaneSession: () => claude.live,
  isInteractivePaneSessionDead: () => false,
}));

import { noteDelivering } from "../components/terminal/deliveries";
import { agentModelPick, setAgentModelPick } from "../store/agentModelPicks";
import { applyClaude } from "./claudeModelSwitch";
import { waitFor } from "./modelSwitchRun";

let sent: string[] = [];

/** Types the command for `typing` ms, then asks `asks` ms after it went in. */
function submit(typing: number, asks: number) {
  return (text: string) => {
    if (claude.asking) return false;
    sent.push(text);
    noteDelivering("t1", true);
    setTimeout(() => noteDelivering("t1", false), typing);
    if (text.startsWith("/model")) setTimeout(() => (claude.asking = true), typing + asks);
    return true;
  };
}

async function settle<T>(done: Promise<T>): Promise<{ landed: T; took: number }> {
  const from = Date.now();
  let took = 0;
  void done.then(() => (took = Date.now() - from));
  await vi.runAllTimersAsync();
  return { landed: await done, took };
}

// As the window for many sessions waits for Claude to name the new value.
const confirm = async (half: "model" | "effort") =>
  half === "effort" || (await waitFor(() => (claude.answered > 0 ? true : null), 3000)) === true;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(claude, { asking: false, answered: 0, takesAnswer: true, live: true });
  claude.error.mockClear();
  sent = [];
  noteDelivering("t1", false);
  setAgentModelPick("t1", { model: "opus", effort: "high" });
});
afterEach(() => vi.useRealTimers());

it("answers a question that comes once a slowly typed command is in", async () => {
  const target = { model: "sonnet", effort: "low" };
  const { landed } = await settle(applyClaude({ terminalId: "t1", target, submit: submit(3000, 200), screen: () => "" }));
  expect(claude.answered).toBe(1);
  expect(sent).toEqual(["/model sonnet", "/effort low"]);
  expect(landed).toEqual(target);
  expect(agentModelPick("t1")).toEqual(target);
});

it("answers one Claude asks only while it is waited on to confirm", async () => {
  const target = { model: "sonnet", effort: "low" };
  const { landed } = await settle(
    applyClaude({ terminalId: "t1", target, submit: submit(300, 2500), screen: () => "", confirm }),
  );
  expect(claude.answered).toBe(1);
  expect(sent).toEqual(["/model sonnet", "/effort low"]);
  expect(landed).toEqual(target);
});

it("reports no switch when a late question can't be answered", async () => {
  claude.takesAnswer = false;
  const { landed } = await settle(
    applyClaude({ terminalId: "t1", target: { model: "sonnet", effort: "low" }, submit: submit(300, 2500), screen: () => "", confirm }),
  );
  expect(sent).toEqual(["/model sonnet"]);
  expect(landed).toEqual({});
  expect(agentModelPick("t1")).toEqual({ model: "opus", effort: "high" });
});

it("answers a late one in a tab that waits for no confirmation", async () => {
  const target = { model: "sonnet", effort: "" };
  const { landed } = await settle(applyClaude({ terminalId: "t1", target, submit: submit(300, 2500), screen: () => "" }));
  expect(claude.answered).toBe(1);
  expect(landed).toEqual({ model: "sonnet" });
});

it("says Claude is asking when a late question there can't be answered", async () => {
  claude.takesAnswer = false;
  const { landed } = await settle(
    applyClaude({ terminalId: "t1", target: { model: "sonnet", effort: "" }, submit: submit(300, 2500), screen: () => "" }),
  );
  expect(landed).toEqual({});
  expect(agentModelPick("t1").model).toBe("opus");
  expect(claude.error).toHaveBeenCalledWith(expect.stringContaining("Claude is asking"));
});

it("goes on at once when Claude says it switched", async () => {
  const { took } = await settle(
    applyClaude({ terminalId: "t1", target: { model: "sonnet", effort: "" }, submit: () => true, screen: () => "  ⎿  Set model to Sonnet 5.6" }),
  );
  expect(took).toBeLessThan(1300);
});

it("doesn't wait on a terminal that closed while the command was typed", async () => {
  const closes = () => {
    noteDelivering("t1", true);
    setTimeout(() => (claude.live = false), 500);
    return true;
  };
  const { took } = await settle(applyClaude({ terminalId: "t1", target: { model: "", effort: "low" }, submit: closes, screen: () => "" }));
  expect(took).toBeLessThan(2000);
});

it("gives up on a command that is never done being typed", async () => {
  const stuck = () => (noteDelivering("t1", true), true);
  const { took } = await settle(applyClaude({ terminalId: "t1", target: { model: "sonnet", effort: "" }, submit: stuck, screen: () => "" }));
  expect(took).toBeLessThan(15_000);
});

it("takes no longer where nothing is asked and the command is in at once", async () => {
  const { took } = await settle(applyClaude({ terminalId: "t1", target: { model: "", effort: "low" }, submit: () => true, screen: () => "" }));
  expect(took).toBeLessThan(1300);
});
