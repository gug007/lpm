import { afterEach, beforeEach, expect, it, vi } from "vitest";

// The switch, its record and the composer's label are the real ones here: only the
// terminal is made up.
const mocks = vi.hoisted(() => ({ screen: "", send: (_text: string): boolean => true, error: vi.fn() }));

vi.mock("./components/InteractivePane", () => ({
  captureInteractivePaneLog: () => mocks.screen,
  hasInteractivePaneSession: () => true,
  isInteractivePaneSessionDead: () => false,
}));
vi.mock("./agentDialogScreen", () => ({ readAgentDialog: () => null, answerAgentDialog: vi.fn() }));
vi.mock("./conversation/heldFromAgent", () => ({ heldFromTab: () => false }));
vi.mock("./conversation/heldFromPanel", () => ({ openPanelEsc: () => null }));
vi.mock("./notifications/toast", () => ({ toast: { success: vi.fn(), error: mocks.error } }));
vi.mock("./store/terminalTargets", () => ({ sendToTerminal: (_: string, __: string, text: string) => mocks.send(text) }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ projects: [] }) } }));

import { changeSessions } from "./changeSessions";
import { agentModelPick, setAgentModelPick } from "./store/agentModelPicks";
import { claudeSwitched } from "./store/claudeLevelSet";

const LINES: Record<string, string> = {
  "/model sonnet": "Set model to Sonnet 5.6 and saved as your default for new sessions",
  "/effort low": "Set effort level to low (saved as your default for new sessions)",
  "/effort high": "Set effort level to high (saved as your default for new sessions)",
};
const RULE = "─".repeat(40);
let ultracode = false;
let said: string[] = [];
const draw = () => (mocks.screen = [...said, `${RULE}${ultracode ? " ultracode ─" : ""}`, "❯ ", RULE].join("\n"));
/** Claude answers these commands; any other is lost on its way. */
function answers(...commands: string[]) {
  mocks.send = (text) => {
    if (commands.includes(text)) said.push(`  ⎿  ${LINES[text]}`);
    draw();
    return true;
  };
}

async function change(model: string, effort: string, mode = "") {
  const done = changeSessions([{ projectName: "shop", id: "t1" }], { kind: "pick", pick: { model, effort }, ultracode: mode });
  await vi.runAllTimersAsync();
  await done;
}
const told = () => mocks.error.mock.calls.at(-1)?.[1].description;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.error.mockClear();
  ultracode = false;
  said = [];
  draw();
  setAgentModelPick("t1", { model: "opus", effort: "high" });
});
afterEach(() => vi.useRealTimers());

it("shows no level Claude never took", async () => {
  answers();
  await change("", "low");
  expect(told()).toContain("Claude didn't confirm it");
  expect(claudeSwitched("t1", "effort")).toBeUndefined();
  expect(agentModelPick("t1")).toEqual({ model: "opus", effort: "high" });
});

it("shows none either when the second try can't even be sent", async () => {
  let sent = 0;
  mocks.send = () => sent++ === 0;
  await change("", "low");
  expect(claudeSwitched("t1", "effort")).toBeUndefined();
  expect(agentModelPick("t1").effort).toBe("high");
});

it("keeps the half Claude did take, and asks again for the other alone", async () => {
  const asked: string[] = [];
  answers("/model sonnet");
  const send = mocks.send;
  mocks.send = (text) => (asked.push(text), send(text));
  await change("sonnet", "low");
  expect(asked).toEqual(["/model sonnet", "/effort low", "/effort low"]);
  expect(told()).toContain("Changed only in part");
  expect(claudeSwitched("t1", "model")?.value).toBe("sonnet");
  expect(agentModelPick("t1")).toEqual({ model: "sonnet", effort: "high" });
});

it("keeps a level Claude took when Ultracode stayed on", async () => {
  ultracode = true;
  setAgentModelPick("t1", { model: "opus", effort: "ultracode" });
  answers("/effort low");
  await change("", "low", "ultracode off");
  expect(told()).toContain("Changed only in part");
  expect(claudeSwitched("t1", "effort")?.value).toBe("low");
  expect(agentModelPick("t1").effort).toBe("ultracode");
});

it("leaves the level alone when a model without Ultracode wasn't taken", async () => {
  ultracode = true;
  setAgentModelPick("t1", { model: "opus", effort: "ultracode" });
  answers();
  await change("haiku", "");
  expect(agentModelPick("t1")).toEqual({ model: "opus", effort: "ultracode" });
});
