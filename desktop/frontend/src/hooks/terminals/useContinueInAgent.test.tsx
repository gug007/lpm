// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LimitStop } from "../../claudeLimitStop";

const bridge = vi.hoisted(() => ({
  ClaudeLimitStop: vi.fn(async (): Promise<LimitStop | null> => null),
  WriteHandoffMemory: vi.fn(async () => ({ name: "webhook-retry", path: "/m/api/webhook-retry.md" })),
}));
const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../components/InteractivePane", () => ({ disposeInteractivePaneSession: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: toasts }));
const cancelScheduled = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../sendLater/actions", () => ({ cancelScheduled, scheduleWithUndo: vi.fn() }));

import { makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { useSendLater, type ScheduledPrompt } from "../../store/sendLater";
import type { ActionInfo, AICLI } from "../../types";
import { useContinueInAgent } from "./useContinueInAgent";

let root: Root;
let host: HTMLDivElement;
let continueIn: (termId: string, agent: AICLI) => Promise<void>;
const createTerminalWithCmd = vi.fn(async () => ({ id: "pty-9", reused: false }));

const claudeTab = makeTerminal("pty-1", "Claude Code", {
  resumeCmd: "claude --resume 1b2c3d",
  sessionTitle: "Webhook retries",
});
const tree: PaneNode = makePaneLeaf("pane-1", [claudeTab, makeTerminal("pty-2", "Terminal 1")], 0);

function Harness({ actions = [] }: { actions?: ActionInfo[] }) {
  continueIn = useContinueInAgent({ projectName: "api", tree, actions, createTerminalWithCmd });
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  host = document.createElement("div");
  root = createRoot(host);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
});

describe("useContinueInAgent", () => {
  it("saves the conversation, then opens the agent beside it working under that session", async () => {
    await act(() => continueIn("pty-1", "codex"));
    expect(bridge.WriteHandoffMemory).toHaveBeenCalledWith("api", "claude", "1b2c3d", "codex", "Webhook retries", null, null);
    expect(createTerminalWithCmd).toHaveBeenCalledTimes(1);
    const [label, cmd, opts] = createTerminalWithCmd.mock.calls[0] as unknown as [string, string, Record<string, unknown>];
    expect(label).toBe("Codex");
    expect(cmd).toBe("codex");
    expect(opts.paneId).toBe("pane-1");
    expect(opts.memory).toEqual({ session: "webhook-retry" });
    expect(String(opts.prompt)).toMatch(/^\$lpm-memory webhook-retry .*\/m\/api\/webhook-retry\.md/);
    expect(toasts.success).toHaveBeenCalled();
  });

  it("says why a Claude tab moved when it stopped at a limit", async () => {
    bridge.ClaudeLimitStop.mockResolvedValueOnce({
      kind: "limit",
      account: "default",
      accountLabel: "Work",
      window: "fiveHour",
      resetsAt: 0,
    });
    await act(() => continueIn("pty-1", "codex"));
    const reason = (bridge.WriteHandoffMemory.mock.calls[0] as unknown[])[6];
    expect(reason).toMatch(/^Work hit its /);
  });

  it("no longer continues the tab at its limit's reset, but keeps a prompt written for it", async () => {
    const forReset = { id: "s1", projectName: "api", historyKey: claudeTab.historyKey ?? "pty-1", kind: "limit", text: "continue" } as ScheduledPrompt;
    useSendLater.setState({ items: [forReset] });
    await act(() => continueIn("pty-1", "codex"));
    expect(cancelScheduled).toHaveBeenCalledWith(forReset);
    cancelScheduled.mockClear();
    useSendLater.setState({ items: [{ ...forReset, text: "now run the tests" }] });
    await act(() => continueIn("pty-1", "codex"));
    expect(cancelScheduled).not.toHaveBeenCalled();
  });

  it("opens nothing when the memory can't be written", async () => {
    bridge.WriteHandoffMemory.mockRejectedValueOnce("This conversation isn't saved yet");
    await act(() => continueIn("pty-1", "codex"));
    expect(createTerminalWithCmd).not.toHaveBeenCalled();
    expect(toasts.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't hand this conversation to Codex"));
  });

  it("does nothing for a tab without a conversation", async () => {
    await act(() => continueIn("pty-2", "codex"));
    expect(bridge.WriteHandoffMemory).not.toHaveBeenCalled();
    expect(createTerminalWithCmd).not.toHaveBeenCalled();
  });
});
