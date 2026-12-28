import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apply: vi.fn(),
  held: vi.fn(),
  send: vi.fn(),
  success: vi.fn(),
  focus: vi.fn(),
  dismiss: vi.fn(),
  panel: vi.fn(),
  error: vi.fn(),
  screens: {} as Record<string, string>,
  titles: {} as Record<string, Record<string, string>>,
  tabs: {} as Record<string, { ids: string[] }>,
}));

vi.mock("./components/InteractivePane", () => ({ captureInteractivePaneLog: (id: string) => mocks.screens[id] ?? "" }));
vi.mock("./conversation/heldFromAgent", () => ({ heldFromTab: mocks.held }));
vi.mock("./conversation/heldFromPanel", () => ({ openPanelEsc: mocks.panel }));
vi.mock("./hooks/claudeModelSwitch", () => ({ applyClaude: mocks.apply }));
vi.mock("./notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error, dismiss: mocks.dismiss } }));
vi.mock("./agentDialogScreen", () => ({ readAgentDialog: () => null }));
vi.mock("./store/terminalTargets", () => ({ sendToTerminal: mocks.send }));
vi.mock("./store/terminalTitles", () => ({ useTerminalTitles: { getState: () => ({ byProject: mocks.titles }) } }));
vi.mock("./store/projectClaudeTabs", () => ({ useProjectClaudeTabs: { getState: () => ({ byProject: mocks.tabs }) } }));
vi.mock("./store/app", () => ({
  useAppStore: { getState: () => ({ focusProjectTerminal: mocks.focus, projects: [{ name: "storefront" }, { name: "storefront-a", label: "checkout" }] }) },
}));

import { changeCommands, changeSessions, pickTyped, type SessionChange } from "./changeSessions";

const TABS = [
  { projectName: "storefront", id: "t1" },
  { projectName: "storefront-a", id: "t2" },
];
const pick = (model: string, effort: string, ultracode = ""): SessionChange => ({ kind: "pick", pick: { model, effort }, ultracode });

type Switch = { terminalId: string; target: { model: string; effort: string }; confirm: (half: string, value: string) => Promise<boolean> };
const says = (id: string, line: string) => (mocks.screens[id] = `${mocks.screens[id] ?? ""}\n  ⎿  ${line}`);
/** Claude taking a switch: it prints its line, and nothing refuses. */
async function takes({ terminalId, target, confirm }: Switch) {
  if (target.model) says(terminalId, `Set model to ${target.model} and saved as your default for new sessions`);
  if (target.effort.startsWith("ultracode")) says(terminalId, target.effort.endsWith("off") ? "Ultracode off. Effort stays high." : "Ultracode on (this session only)");
  else if (target.effort) says(terminalId, `Set effort level to ${target.effort} (saved as your default)`);
  return loses({ terminalId, target, confirm });
}
let notices = 0;
const said = (options: object) => expect.objectContaining(options);
/** The command lost on its way: no refusal, and no line either. */
async function loses({ target, confirm }: Switch) {
  const landed: Record<string, string> = {};
  for (const half of ["model", "effort"] as const) {
    if (!target[half]) continue;
    if (!(await confirm(half, target[half]))) break;
    landed[half] = target[half];
  }
  return landed;
}

async function run(change: SessionChange, tabs = TABS) {
  const done = changeSessions(tabs, change);
  await vi.runAllTimersAsync();
  await done;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.held.mockReturnValue(false);
  mocks.panel.mockReturnValue(null);
  mocks.send.mockReturnValue(true);
  mocks.apply.mockReset().mockImplementation(takes);
  mocks.error.mockReset().mockImplementation(() => `notice-${++notices}`);
  mocks.screens = {};
  mocks.titles = { storefront: { t1: "Fix rounding" }, "storefront-a": { t2: "Refunds" } };
  mocks.tabs = { storefront: { ids: ["t1"] }, "storefront-a": { ids: ["t2"] } };
});

afterEach(() => vi.useRealTimers());

it("sends only what was picked", () => {
  expect(changeCommands(pick("", ""))).toEqual([]);
  expect(changeCommands(pick("opus", "high", "ultracode"))).toEqual(["/model opus", "/effort high", "/effort ultracode"]);
  expect(changeCommands({ kind: "command", text: "  /compact " })).toEqual(["/compact"]);
  expect(changeCommands({ kind: "command", text: "  " })).toEqual([]);
});

it("knows a typed model or level from any other command", () => {
  expect(pickTyped(" /effort low ")).toEqual(pick("", "low"));
  expect(pickTyped("/model haiku")).toEqual(pick("haiku", ""));
  expect(pickTyped("/effort ultracode off")).toEqual(pick("", "", "ultracode off"));
  for (const text of ["/compact", "/effort", "/effort banana", "/model default", "make /effort low"]) {
    expect(pickTyped(text)).toBeNull();
  }
});

describe("changeSessions", () => {
  it("switches every session and says how many", async () => {
    await run(pick("opus", "high"));
    expect(mocks.apply.mock.calls.map(([r]) => r.terminalId)).toEqual(["t1", "t2"]);
    expect(mocks.success).toHaveBeenCalledWith("Changed 2 sessions");
  });

  it("asks again when Claude never says it took the switch", async () => {
    mocks.apply.mockImplementationOnce(loses);
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.apply).toHaveBeenCalledTimes(2);
    expect(mocks.success).toHaveBeenCalledWith("Changed 1 session");
  });

  it("names a session Claude stayed silent in, and never counts it", async () => {
    mocks.apply.mockImplementation((r) => (r.terminalId === "t1" ? loses(r) : takes(r)));
    await run(pick("", "high"));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith("Changed 1 of 2 sessions", said({
      description: "Claude didn't confirm it in: Fix rounding in storefront",
    }));
  });

  it("opens the session that didn't take it", async () => {
    mocks.apply.mockImplementation((r) => (r.terminalId === "t2" ? loses(r) : takes(r)));
    await run(pick("", "high"));
    const { action } = mocks.error.mock.calls[0][1];
    expect(action.label).toBe("Open tab");
    action.onClick();
    expect(mocks.focus).toHaveBeenCalledWith("storefront-a", "t2");
  });

  it("takes a notice down once the sessions it names have changed, and no sooner", async () => {
    mocks.error.mockReturnValueOnce("notice");
    mocks.panel.mockReturnValue("close");
    await run(pick("", "high"));
    expect(mocks.error.mock.calls[0][1].action.staysOpen).toBe(true);
    mocks.panel.mockReturnValue(null);
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.dismiss).not.toHaveBeenCalled();
    await run(pick("", "low"), [TABS[1]]);
    expect(mocks.dismiss).toHaveBeenCalledWith("notice");
  });

  it("leaves a notice up when it is an earlier pick that goes through", async () => {
    mocks.error.mockReturnValueOnce("later");
    const both = Promise.all([changeSessions([TABS[0]], pick("", "low")), changeSessions([TABS[0]], pick("", "high"))]);
    await vi.runAllTimersAsync();
    await both;
    expect(mocks.success).toHaveBeenCalledWith("Changed 1 session");
    expect(mocks.dismiss).not.toHaveBeenCalledWith("later");
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.dismiss).toHaveBeenCalledWith("later");
  });

  it("waits for every session a counted notice has named", async () => {
    mocks.error.mockReturnValueOnce("same").mockReturnValueOnce("same");
    mocks.panel.mockReturnValue("close");
    await run(pick("", "high"), [TABS[0]]);
    await run(pick("", "high"), [TABS[1]]);
    mocks.panel.mockReturnValue(null);
    await run(pick("", "high"), [TABS[1]]);
    expect(mocks.dismiss).not.toHaveBeenCalledWith("same");
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.dismiss).toHaveBeenCalledWith("same");
  });

  it("takes a command's notice down for that same command alone", async () => {
    mocks.error.mockReturnValueOnce("pick").mockReturnValueOnce("compact");
    mocks.panel.mockReturnValueOnce("close").mockReturnValueOnce("close");
    await run(pick("", "high"), [TABS[0]]);
    await run({ kind: "command", text: "/compact" }, [TABS[0]]);
    await run({ kind: "command", text: "/cost" }, [TABS[0]]);
    expect(mocks.dismiss).not.toHaveBeenCalled();
    await run({ kind: "command", text: " /compact" }, [TABS[0]]);
    expect(mocks.dismiss.mock.calls).toEqual([["compact"]]);
  });

  it("goes on to the next session with each press", async () => {
    mocks.panel.mockReturnValue("close");
    await run(pick("", "high"));
    const { action } = mocks.error.mock.calls[0][1];
    for (let i = 0; i < 3; i++) action.onClick();
    expect(mocks.focus.mock.calls.map(([, id]) => id)).toEqual(["t1", "t2", "t1"]);
    mocks.panel.mockReturnValue(null);
    await run(pick("", "high"), [TABS[1]]);
    action.onClick();
    action.onClick();
    expect(mocks.focus.mock.calls.slice(3).map(([, id]) => id)).toEqual(["t1", "t1"]);
  });

  it("says itself that a panel is open, and sends that session nothing", async () => {
    mocks.panel.mockImplementation((id) => (id === "t2" ? "close" : null));
    await run(pick("", "high"));
    expect(mocks.held.mock.calls.map(([, id]) => id)).toEqual(["t1"]);
    expect(mocks.apply.mock.calls.map(([r]) => r.terminalId)).toEqual(["t1"]);
    const { description, action } = mocks.error.mock.calls[0][1];
    expect(description).toBe("Claude has something open in: Refunds in checkout. Close it there, then try again");
    expect(action.staysOpen).toBe(false);
  });

  it("doesn't take an old line for the answer", async () => {
    says("t1", "Set effort level to high (saved as your default)");
    says("t1", "Set effort level to low (saved as your default)");
    mocks.apply.mockImplementation(loses);
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("counts one whose old answers leave the screen as the new one comes", async () => {
    const line = "  ⎿  Set effort level to high (saved as your default)";
    mocks.screens.t1 = [line, line, line].join("\n");
    mocks.apply.mockImplementation(async (r) => {
      mocks.screens.t1 = [line, line, line].join("\n");
      return loses(r);
    });
    await run(pick("", "high"), [TABS[0]]);
    expect(mocks.apply).toHaveBeenCalledTimes(1);
    expect(mocks.success).toHaveBeenCalledWith("Changed 1 session");
  });

  it("counts a session that took only half of the pick as not changed", async () => {
    mocks.apply.mockResolvedValueOnce({ model: "opus" });
    await run(pick("opus", "max"));
    expect(mocks.error).toHaveBeenCalledWith("Changed 1 of 2 sessions", said({ description: "Changed only in part: Fix rounding in storefront" }));
  });

  it("says so when Ultracode alone was left out", async () => {
    mocks.apply.mockImplementationOnce(takes).mockResolvedValueOnce({});
    await run(pick("", "medium", "ultracode"), [TABS[0]]);
    expect(mocks.error.mock.calls[0][1].description).toBe("Changed only in part: Fix rounding in storefront");
  });

  it("sets the level and Ultracode one after the other", async () => {
    await run(pick("", "medium", "ultracode"), [TABS[0]]);
    expect(mocks.apply.mock.calls.map(([r]) => r.target.effort)).toEqual(["medium", "ultracode"]);
    expect(mocks.success).toHaveBeenCalledWith("Changed 1 session");
  });

  it("leaves Ultracode alone when the level was refused", async () => {
    mocks.apply.mockResolvedValueOnce({});
    await run(pick("", "medium", "ultracode"), [TABS[0]]);
    expect(mocks.apply).toHaveBeenCalledTimes(1);
  });

  it("says a session is still switching when it is asked twice at once", async () => {
    const both = Promise.all([changeSessions([TABS[0]], pick("", "low")), changeSessions([TABS[0]], pick("", "high"))]);
    await vi.runAllTimersAsync();
    await both;
    expect(mocks.success).toHaveBeenCalledWith("Changed 1 session");
    expect(mocks.error).toHaveBeenCalledWith("Changed 0 of 1 session", said({ description: "Still switching: Fix rounding in storefront" }));
  });

  it("switches for a level typed as a command, and says it was sent", async () => {
    await run({ kind: "command", text: "/effort low" });
    expect(mocks.apply.mock.calls.map(([r]) => r.target.effort)).toEqual(["low", "low"]);
    expect(mocks.success).toHaveBeenCalledWith("Sent to 2 sessions");
  });

  it("goes on with the others when one is held back", async () => {
    mocks.held.mockReturnValueOnce(true);
    await run({ kind: "command", text: "/compact" });
    expect(mocks.send.mock.calls).toEqual([["storefront-a", "t2", "/compact"]]);
    expect(mocks.error).toHaveBeenCalledWith("Sent to 1 of 2 sessions", said({ description: "Not sent to: Fix rounding in storefront" }));
  });

  it("names a few of the sessions left out as the tabs do, and counts the rest", async () => {
    mocks.held.mockReturnValue(true);
    const ids = ["t1", "t2", "t3", "t4", "t5"];
    mocks.titles = { "storefront-a": Object.fromEntries(ids.map((id) => [id, ""])) };
    mocks.tabs = { "storefront-a": { ids } };
    await run(
      { kind: "command", text: "/compact" },
      ids.map((id) => ({ projectName: "storefront-a", id })),
    );
    expect(mocks.error).toHaveBeenCalledWith("Sent to 0 of 5 sessions", said({
      description: "Not sent to: Claude · tab 1 in checkout, Claude · tab 2 in checkout, Claude · tab 3 in checkout and 2 more",
    }));
  });

  it("does nothing with nothing picked", async () => {
    await run(pick("", ""));
    expect(mocks.apply).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
