import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StatusEntry } from "../types";

const world = vi.hoisted(() => ({
  statuses: [] as unknown[],
  changed: new Set<() => void>(),
  sent: [] as string[],
}));

vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<object>()),
  TerminalForegroundCommand: async () => "claude",
}));
vi.mock("../../bridge/runtime", async (original) => ({ ...(await original<object>()), EventsOn: () => () => {} }));
vi.mock("../components/InteractivePane", () => ({ interactivePaneOutputAt: () => 0 }));
vi.mock("../hooks/useAgentModelSwitch", () => ({ isSwitchingModel: () => false }));
vi.mock("../conversation/heldFromPanel", () => ({ openPanelEsc: () => null }));
vi.mock("../conversation/pending", () => ({ sendWhenDue: (send: () => boolean) => send() }));
vi.mock("../conversation/promptOrigin", () => ({ notePromptOrigin: () => {} }));
vi.mock("../composerPayload", () => ({ buildTerminalPayload: async (_: string, text: string) => text }));
vi.mock("../store/messageHistory", () => ({ recordMessage: () => {} }));
vi.mock("../stopKeyEvent", () => ({ onStopKey: () => () => {} }));
vi.mock("./announce", () => ({ announceMissed: () => {}, announceSent: () => {} }));
vi.mock("./closeout", () => ({ enableCloseout: () => () => {} }));
vi.mock("./freshChanges", () => ({ projectRootOf: () => "", readFreshChanges: async (text: string) => text }));
vi.mock("./queuedTodos", () => ({ watchQueuedTodos: () => () => {} }));
vi.mock("../projectStatusEntries", () => ({
  projectStatusEntries: () => world.statuses,
  onStatusEntriesChange: (run: () => void) => {
    world.changed.add(run);
    return () => world.changed.delete(run);
  },
}));
vi.mock("../store/sendLater", async (original) => ({
  ...(await original<object>()),
  markPromptSent: async () => {},
  pauseQueue: async () => {},
}));
vi.mock("../store/terminalTargets", async (original) => ({
  ...(await original<object>()),
  sendToTerminal: (_project: string, _id: string, text: string) => world.sent.push(text) > 0,
}));

import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { startSendLaterRunner } from "./runner";

const NOW = new Date(2026, 9, 26, 14, 30).getTime();
const tab = (key: string) => ({ projectName: "app", historyKey: key, label: key });

const prompt: ScheduledPrompt = {
  id: "a",
  projectName: "app",
  historyKey: "own",
  terminalLabel: "own",
  agent: "claude",
  text: "review the branches",
  images: {},
  dueAt: NOW,
  createdAt: NOW,
  state: "due",
  kind: "done",
  force: false,
  after: { ...tab("tests"), also: [tab("billing"), tab("search")] },
};

function status(pane: string, value: string, startedAt = NOW - 60_000): StatusEntry {
  const timestamp = Date.now();
  const ended = value === "Done" || value === "Error" ? { endedAt: timestamp } : {};
  return { key: `claude_code_${pane}`, value, paneID: pane, timestamp, turnStart: startedAt, ...ended } as StatusEntry;
}

async function report(...statuses: StatusEntry[]) {
  world.statuses = statuses;
  world.changed.forEach((run) => run());
  await vi.advanceTimersByTimeAsync(50);
}

const left = () => (useSendLater.getState().left.a ?? []).map((t) => t.label);

describe("a prompt waiting on several tabs", () => {
  let stop = () => {};

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW });
    world.sent.length = 0;
    world.statuses = ["tests", "billing", "search"].map((pane) => status(pane, "Running"));
    useTerminalTargets.getState().setProjectTargets(
      "app",
      ["own", "tests", "billing", "search"].map((id) => ({ id, label: id, emoji: "", historyKey: id, agent: "claude" })),
    );
    useSendLater.setState({ items: [prompt], loaded: true, sender: true, holds: {}, left: {} });
    stop = startSendLaterRunner();
    await vi.advanceTimersByTimeAsync(1_000);
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it("counts down as they finish, and goes out once after the last", async () => {
    expect(left()).toEqual(["tests", "billing", "search"]);
    await report(status("tests", "Running"), status("billing", "Done"), status("search", "Running"));
    expect(left()).toEqual(["tests", "search"]);
    expect(useSendLater.getState().holds.a).toBe("after");
    await report(status("tests", "Done"), status("billing", "Done"), status("search", "Running"));
    expect(left()).toEqual(["search"]);
    expect(world.sent).toEqual([]);
    await report(status("tests", "Done"), status("billing", "Done"), status("search", "Done"));
    expect(world.sent).toEqual(["review the branches"]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(world.sent).toHaveLength(1);
  });

  it("doesn't wait again for one that starts another turn", async () => {
    await report(status("tests", "Done"), status("billing", "Running"), status("search", "Running"));
    await report(status("tests", "Running", Date.now()), status("billing", "Running"), status("search", "Running"));
    expect(left()).toEqual(["billing", "search"]);
    await report(status("tests", "Running", NOW + 900), status("billing", "Done"), status("search", "Done"));
    expect(world.sent).toEqual(["review the branches"]);
  });

  it("holds for a problem in one of them once the others are through", async () => {
    await report(status("tests", "Error"), status("billing", "Running"), status("search", "Done"));
    expect(left()).toEqual(["billing", "tests"]);
    expect(useSendLater.getState().holds.a).toBe("after");
    await report(status("tests", "Error"), status("billing", "Done"), status("search", "Done"));
    expect(left()).toEqual(["tests"]);
    expect(useSendLater.getState().holds.a).toBe("problem");
    expect(world.sent).toEqual([]);
  });
});
