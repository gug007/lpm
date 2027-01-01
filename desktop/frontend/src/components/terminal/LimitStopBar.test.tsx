// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LimitStop } from "../../claudeLimitStop";

const bridge = vi.hoisted(() => ({
  ClaudeLimitStop: vi.fn(async (): Promise<LimitStop | null> => null),
  DismissClaudeLimitStop: vi.fn(async () => {}),
}));
const events = vi.hoisted(() => ({ listeners: new Map<string, (payload: unknown) => void>() }));
const settings = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: (payload: unknown) => void) => {
    events.listeners.set(name, cb);
    return () => events.listeners.delete(name);
  },
}));
const world = vi.hoisted(() => ({
  schedule: vi.fn(),
  cancel: vi.fn(),
  switchModel: vi.fn(async () => {}),
  held: null as { kind: string } | null,
}));
vi.mock("../../sendLater/actions", () => ({ scheduleWithUndo: world.schedule, cancelScheduled: world.cancel }));
vi.mock("../../limitModelSwitch", () => ({ continueWithModel: world.switchModel }));
vi.mock("../../conversation/useAgentHeld", () => ({
  useAgentHeld: (_: string, watching: boolean) => (watching ? world.held : null),
}));
vi.mock("../../store/claudeAccountPin", () => ({ openClaudeAccountSettings: settings.open }));
vi.mock("./LimitAwakeNote", () => ({
  LimitAwakeNote: ({ children }: { children: unknown }) => children,
}));
vi.mock("./TabClaudeAccountList", () => ({
  TabClaudeAccountList: ({ onPick }: { onPick: (account: string, label: string) => void }) => (
    <button type="button" onClick={() => onPick("acct-3", "Claude 3")}>
      Claude 3
    </button>
  ),
}));

import { useTellLimitCard } from "../../conversation/limitCard";
import type { ConversationItem } from "../../conversation/types";
import { whileSwitching } from "../../hooks/modelSwitchLock";
import { whenWords } from "../../sendLater/limitContinue";
import { useSendLater, type ScheduledPrompt } from "../../store/sendLater";
import { useTerminalTargets } from "../../store/terminalTargets";
import { LimitStopBar } from "./LimitStopBar";

const soon = () => Math.floor(Date.now() / 1000) + 62 * 3600;
const weekly = (): LimitStop => ({
  kind: "limit",
  account: "default",
  accountLabel: "Main login",
  window: "weekly",
  resetsAt: soon(),
  offer: { account: "acct-2", label: "Claude 2", fiveHour: 18, weekly: 41, near: false },
});

let host: HTMLDivElement;
let root: Root;
const onContinue = vi.fn();
const onContinueIn = vi.fn();

const bar = () => host.querySelector('[data-testid="limit-stop-bar"]');
const button = (text: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text) as HTMLButtonElement | undefined;

const continueAt = () =>
  [...host.querySelectorAll("button")].find((b) => b.title.startsWith("Tells Claude to continue"));

async function render(withContinue = true, withAgents = false, inConversation = false) {
  await act(async () => {
    root.render(
      <LimitStopBar
        visible
        projectName="api"
        terminalId="pty-1"
        onContinue={withContinue ? onContinue : undefined}
        onContinueIn={withAgents ? onContinueIn : undefined}
        inConversation={inConversation}
      />,
    );
  });
}

const opusOut = (): LimitStop => ({
  kind: "model",
  account: "default",
  accountLabel: "Main login",
  model: "Opus",
  resetsAt: soon(),
});

const allOut = (): LimitStop => ({
  kind: "limit",
  account: "default",
  accountLabel: "Work",
  window: "fiveHour",
  resetsAt: soon(),
  firstFree: { account: "acct-2", label: "Personal", resetsAt: soon() },
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  world.held = null;
  useSendLater.setState({ items: [], holds: {} });
  useTerminalTargets.setState({
    byProject: { api: [{ id: "pty-1", label: "Claude Code", emoji: "", historyKey: "h1", agent: "claude" }] },
  });
  events.listeners.clear();
  bridge.ClaudeLimitStop.mockResolvedValue(weekly());
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("LimitStopBar", () => {
  it("shows the stop and continues on the account with room in one click", async () => {
    await render();
    expect(bridge.ClaudeLimitStop).toHaveBeenCalledWith("pty-1");
    expect(bar()?.textContent).toContain("Main login hit its weekly limit");
    expect(bar()?.textContent).toContain("Claude 2 has room · 5-hour 18% · weekly 41%");
    act(() => button("Continue on Claude 2")!.click());
    expect(onContinue).toHaveBeenCalledWith("acct-2", "Claude 2");
  });

  it("lists the other accounts above the bar", async () => {
    await render();
    act(() => button("Other account")!.click());
    act(() => button("Claude 3")!.click());
    expect(onContinue).toHaveBeenCalledWith("acct-3", "Claude 3");
  });

  it("puts the bar away and tells the machine", async () => {
    await render();
    act(() => (host.querySelector('[aria-label="Dismiss"]') as HTMLButtonElement).click());
    expect(bar()).toBeNull();
    expect(bridge.DismissClaudeLimitStop).toHaveBeenCalledWith("pty-1");
  });

  it("asks again when the project's terminals are listed again", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(null);
    await render();
    expect(bar()).toBeNull();
    bridge.ClaudeLimitStop.mockResolvedValue(weekly());
    await act(async () => events.listeners.get("terminals-changed")?.("api"));
    expect(bar()).not.toBeNull();
  });

  it("offers no move for a hold, only settings", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue({ kind: "hold", account: "default", accountLabel: "Main login", resetsAt: 0 });
    await render();
    expect(button("Continue on Claude 2")).toBeUndefined();
    act(() => button("Open settings")!.click());
    expect(settings.open).toHaveBeenCalledWith(null);
  });

  it("offers no move for a single model's limit", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(opusOut());
    await render();
    expect(bar()?.textContent).toContain("Main login hit its weekly Opus limit");
    expect(button("Continue on Claude 2")).toBeUndefined();
    expect(button("Other account")).toBeUndefined();
    expect(continueAt()).toBeUndefined();
  });

  it("switches to a model with room when one runs out, every agent under Other agent", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(opusOut());
    await render(true, true);
    act(() => button("Switch to Sonnet")!.click());
    expect(world.switchModel).toHaveBeenCalledWith("api", "pty-1", { value: "sonnet", label: "Sonnet" });
    expect(button("Continue in Codex")).toBeUndefined();
    act(() => button("Other agent")!.click());
    act(() => button("Continue in Codex")!.click());
    expect(onContinueIn).toHaveBeenCalledWith("codex");
  });

  it("goes on with the strongest model left, or another one picked", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue({ ...opusOut(), model: "Fable" });
    await render();
    act(() => button("Other model")!.click());
    expect(button("Switch to Fable")).toBeUndefined();
    act(() => button("Switch to Haiku")!.click());
    expect(world.switchModel).toHaveBeenCalledWith("api", "pty-1", { value: "haiku", label: "Haiku" });
    expect(button("Switch to Sonnet")).toBeUndefined();
    act(() => button("Switch to Opus")!.click());
    expect(world.switchModel).toHaveBeenLastCalledWith("api", "pty-1", { value: "opus", label: "Opus" });
  });

  it("locks the model button while a switch is under way in the tab", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(opusOut());
    await render();
    let done!: () => void;
    let run!: Promise<unknown>;
    act(() => void (run = whileSwitching("pty-1", "claude", () => new Promise<void>((r) => (done = r)))));
    expect(button("Switching model…")?.disabled).toBe(true);
    await act(async () => {
      done();
      await run;
    });
    expect(button("Switch to Sonnet")?.disabled).toBe(false);
  });

  it("continues once the limit resets, ahead of the other agents", async () => {
    const stop = allOut();
    bridge.ClaudeLimitStop.mockResolvedValue(stop);
    await render(true, true);
    const at = stop.resetsAt * 1000 + 30_000;
    expect(continueAt()?.textContent).toBe(`Continue ${whenWords(at, Date.now())}`);
    act(() => continueAt()!.click());
    expect(world.schedule.mock.calls[0][0]).toMatchObject({
      projectName: "api",
      historyKey: "h1",
      agent: "claude",
      text: "continue",
      kind: "limit",
      dueAt: at,
    });
    expect(button("Continue in Codex")).toBeDefined();
  });

  it("shows what is set for the reset, wherever it was set, and takes it back", async () => {
    const stop = allOut();
    bridge.ClaudeLimitStop.mockResolvedValue(stop);
    const item = {
      id: "s1",
      projectName: "api",
      historyKey: "h1",
      kind: "limit",
      state: "scheduled",
      dueAt: stop.resetsAt * 1000 + 30_000,
    } as ScheduledPrompt;
    useSendLater.setState({ items: [item] });
    await render(true, true);
    expect(bar()?.textContent).toContain(`Continues ${whenWords(item.dueAt, Date.now())}`);
    expect(continueAt()).toBeUndefined();
    act(() => button("Cancel")!.click());
    expect(world.cancel).toHaveBeenCalledWith(item);
    act(() => useSendLater.setState({ items: [] }));
    expect(continueAt()).toBeDefined();
  });

  it("leaves the reset alone when there's nothing to wait for or Claude waits by itself", async () => {
    await render(true, true);
    expect(continueAt()).toBeUndefined();
    world.held = { kind: "limit" };
    bridge.ClaudeLimitStop.mockResolvedValue(allOut());
    await act(async () => events.listeners.get("terminals-changed")?.("api"));
    expect(button("Continue in Codex")).toBeDefined();
    expect(continueAt()).toBeUndefined();
    world.held = null;
    bridge.ClaudeLimitStop.mockResolvedValue({ ...allOut(), resetsAt: 0 });
    await act(async () => events.listeners.get("terminals-changed")?.("api"));
    expect(continueAt()).toBeUndefined();
  });

  it("offers no move where the tab can't switch accounts", async () => {
    await render(false);
    expect(bar()).not.toBeNull();
    expect(button("Continue on Claude 2")).toBeUndefined();
  });

  it("offers another agent when no account has room", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(allOut());
    await render(true, true);
    expect(bar()?.textContent).toContain("Every account is at a limit.");
    act(() => button("Continue in Codex")!.click());
    expect(onContinueIn).toHaveBeenCalledWith("codex");
    act(() => button("Other agent")!.click());
    act(() => button("Continue in OpenCode")!.click());
    expect(onContinueIn).toHaveBeenCalledWith("opencode");
  });

  it("leaves a plan's limit to the chat's card, and only that", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(allOut());
    await render(true, true, true);
    expect(bar()).toBeNull();
    await render(true, true);
    expect(button("Continue in Codex")).toBeDefined();
  });

  it("comes back over the chat once something follows the card there", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(allOut());
    const Chat = ({ last }: { last: ConversationItem }) => {
      useTellLimitCard("pty-1", true, last);
      return null;
    };
    const other = createRoot(document.createElement("div"));
    const card: ConversationItem = { id: "l", kind: "notice", notice: "error", text: "You've hit your session limit" };
    await render(true, true, true);
    act(() => other.render(<Chat last={card} />));
    expect(bar()).toBeNull();
    act(() => other.render(<Chat last={{ id: "m", kind: "prompt", text: "/model" } as ConversationItem} />));
    expect(button("Continue in Codex")).toBeDefined();
    act(() => other.unmount());
    expect(bar()).toBeNull();
  });

  it("stays over the chat for one model's limit", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue(opusOut());
    await render(true, true, true);
    expect(bar()).not.toBeNull();
  });

  it("keeps the account with room first, and no agent beside it", async () => {
    await render(true, true);
    expect(button("Continue on Claude 2")).toBeDefined();
    expect(button("Continue in Codex")).toBeUndefined();
  });

  it("offers an agent where the tab can't switch accounts", async () => {
    await render(false, true);
    expect(button("Continue in Codex")).toBeDefined();
  });

  it("hides a stop whose limit has reset", async () => {
    bridge.ClaudeLimitStop.mockResolvedValue({ ...weekly(), resetsAt: Math.floor(Date.now() / 1000) - 5 });
    await render();
    expect(bar()).toBeNull();
  });
});
