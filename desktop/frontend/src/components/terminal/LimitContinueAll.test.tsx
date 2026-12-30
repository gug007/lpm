// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LimitStop } from "../../claudeLimitStop";
import type { NewScheduledPrompt, ScheduledPrompt } from "../../store/sendLater";

const bridge = vi.hoisted(() => ({ ClaudeLimitStop: vi.fn() }));
const world = vi.hoisted(() => ({
  listeners: new Set<(project: string) => void>(),
  waiting: new Set<string>(),
  schedule: vi.fn(),
  remove: vi.fn(async () => null),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (_name: string, cb: (project: string) => void) => {
    world.listeners.add(cb);
    return () => world.listeners.delete(cb);
  },
}));
vi.mock("../../notifications/toast", () => ({ toast: { success: world.success, error: world.error } }));
vi.mock("../../sendLater/actions", () => ({ scheduleWithUndo: vi.fn(), cancelScheduled: vi.fn() }));
vi.mock("../../store/sendLater", async (original) => ({
  ...(await original<typeof import("../../store/sendLater")>()),
  schedulePrompt: world.schedule,
  removePrompt: world.remove,
}));
vi.mock("../../conversation/agentScreen", () => ({ screenRows: (id: string) => [id] }));
vi.mock("../../conversation/agentHeld", () => ({
  readHeld: ([id]: string[]) => (world.waiting.has(id) ? { kind: "limit" } : null),
}));
vi.mock("../../store/app", () => ({
  useAppStore: (select: (s: unknown) => unknown) =>
    select({ projects: [{ name: "api" }, { name: "web", label: "Website" }] }),
}));

import { useSendLater } from "../../store/sendLater";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { LimitContinueAll } from "./LimitContinueAll";

const RESET = Math.floor(Date.now() / 1000) + 3600;
const stop = (over: Partial<LimitStop> = {}): LimitStop => ({
  kind: "limit",
  account: "default",
  accountLabel: "Main login",
  window: "fiveHour",
  resetsAt: RESET,
  ...over,
});
const tab = (id: string, label: string, agent = "claude"): TerminalTargetInfo => ({
  id,
  label,
  emoji: "",
  historyKey: `h-${id}`,
  agent,
});

let stops: Record<string, LimitStop | null>;
let host: HTMLDivElement;
let root: Root;

const button = () => host.querySelector("button");

async function render() {
  await act(async () => {
    root.render(<LimitContinueAll projectName="api" target={tab("a1", "Claude")} stop={stop()} visible />);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  world.waiting.clear();
  world.schedule.mockImplementation(async (p: NewScheduledPrompt) => ({ ...p, id: `s-${p.historyKey}` }));
  stops = { a1: stop(), a2: stop(), w1: stop() };
  bridge.ClaudeLimitStop.mockImplementation(async (id: string) => stops[id] ?? null);
  useSendLater.setState({ items: [], holds: {} });
  useTerminalTargets.setState({
    byProject: {
      api: [tab("a1", "Claude"), tab("a2", "Claude 2"), tab("a3", "Codex", "codex")],
      web: [tab("w1", "Fix login"), tab("w2", "Claude")],
      "peer-abcdef12-api": [tab("p1", "Claude")],
    },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("counts the tabs this limit stopped, in any project of this computer, and names them", async () => {
  await render();
  expect(button()?.textContent).toBe("All 3 agents");
  expect(bridge.ClaudeLimitStop.mock.calls.flat()).toEqual(["a2", "w1", "w2"]);
  await act(async () => void button()!.parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("ClaudeapiClaude 2apiFix loginWebsite");
});

it("leaves out another account's stop, one with something set, and one Claude waits out itself", async () => {
  stops.a2 = stop({ account: "work" });
  stops.w1 = stop({ window: "weekly" });
  stops.w2 = stop({ kind: "model", model: "Opus" });
  await render();
  expect(button()).toBeNull();

  stops = { a1: stop(), a2: stop(), w1: stop(), w2: stop() };
  world.waiting.add("w2");
  useSendLater.setState({
    items: [{ id: "s", projectName: "api", historyKey: "h-a2", kind: "limit", state: "scheduled" } as ScheduledPrompt],
  });
  await act(async () => {
    world.listeners.forEach((cb) => cb("api"));
    await new Promise((r) => setTimeout(r, 200));
  });
  expect(button()?.textContent).toBe("All 2 agents");
});

it("sets each one to continue, with one Undo for them all", async () => {
  await render();
  await act(async () => button()!.click());
  expect(world.schedule.mock.calls.map(([p]) => [p.projectName, p.historyKey, p.text, p.kind, p.dueAt])).toEqual(
    [
      ["api", "h-a1"],
      ["api", "h-a2"],
      ["web", "h-w1"],
    ].map((where) => [...where, "continue", "limit", RESET * 1000 + 30_000]),
  );
  const [said, { action }] = world.success.mock.calls[0];
  expect(said).toMatch(/^3 agents continue (at|tomorrow) /);
  await act(async () => action.onClick());
  expect(world.remove.mock.calls.flat()).toEqual(["s-h-a1", "s-h-a2", "s-h-w1"]);
});

it("says when one couldn't be set, and keeps the others", async () => {
  world.schedule.mockRejectedValueOnce(new Error("no room"));
  await render();
  await act(async () => button()!.click());
  expect(world.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't schedule 1 agent"));
  expect(world.success.mock.calls[0][0]).toMatch(/^2 agents continue/);
});
