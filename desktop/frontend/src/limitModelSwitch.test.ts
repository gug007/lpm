import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({
  live: true,
  held: false,
  screen: "",
  refuses: false,
  stuck: false,
  sent: [] as string[],
}));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("./components/InteractivePane", () => ({
  hasInteractivePaneSession: () => world.live,
  isInteractivePaneSessionDead: () => !world.live,
  captureInteractivePaneLog: () => world.screen,
}));
vi.mock("./agentDialogScreen", () => ({ readAgentDialog: () => null, answerAgentDialog: vi.fn() }));
vi.mock("./claudeReadback", () => ({
  claudeRefusals: (screen: string) => screen.split("Invalid model").length - 1,
  claudeSwitchConfirm: () => null,
  claudeSaidLast: () => true,
  claudeUltracodeMark: () => false,
}));
vi.mock("./conversation/heldFromAgent", () => ({ heldFromAgent: () => world.held }));
vi.mock("./notifications/toast", () => ({ toast: { error: toastError } }));
vi.mock("./store/terminalTargets", () => ({
  sendToTerminal: (_project: string, _id: string, text: string) => {
    if (world.stuck && !text.startsWith("/")) return false;
    world.sent.push(text);
    if (world.refuses) world.screen = "Invalid model";
    return true;
  },
}));

import { whileSwitching } from "./hooks/modelSwitchLock";
import { continueWithModel } from "./limitModelSwitch";
import { claudeModelChoice, claudeModelsLeft } from "./limitModels";
import { agentModelPick, setAgentModelPick } from "./store/agentModelPicks";

const SONNET = { value: "sonnet", label: "Sonnet" };

async function go(): Promise<void> {
  const run = continueWithModel("api", "pty-1", SONNET);
  await vi.runAllTimersAsync();
  await run;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(world, { live: true, held: false, screen: "", refuses: false, stuck: false, sent: [] });
  toastError.mockClear();
  setAgentModelPick("pty-1", { model: "opus", effort: "high" });
});

describe("continuing with a model that has room", () => {
  it("switches, tells Claude to go on, and moves the composer's model with it", async () => {
    await go();
    expect(world.sent).toEqual(["/model sonnet", "continue"]);
    expect(agentModelPick("pty-1").model).toBe("sonnet");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("knows the model a phone names", () => {
    for (const ranOut of ["Fable", "Opus", "Sonnet"]) {
      for (const other of claudeModelsLeft(ranOut)) expect(claudeModelChoice(other.value)).toEqual(other);
    }
  });

  it("goes no further when Claude refuses the model", async () => {
    world.refuses = true;
    await go();
    expect(world.sent).toEqual(["/model sonnet"]);
    expect(agentModelPick("pty-1").model).toBe("opus");
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  it("says the model moved when only the continue didn't reach Claude", async () => {
    world.stuck = true;
    await go();
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining("Switched to Sonnet"), expect.anything());
  });

  it("types nothing into a tab whose agent is gone, has a panel open, or is switching already", async () => {
    world.live = false;
    await go();
    expect(toastError).toHaveBeenCalledTimes(1);
    world.live = true;
    world.held = true;
    await go();
    world.held = false;
    void whileSwitching("pty-1", "claude", () => new Promise(() => {}));
    await go();
    expect(world.sent).toEqual([]);
  });
});
