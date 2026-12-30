// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LimitReset } from "../../sendLater/limitReset";

const NOW = new Date(2026, 11, 11, 13, 0).getTime();
const AT_THREE = new Date(2026, 11, 11, 15, 0).getTime();

const world = vi.hoisted(() => ({
  limit: null as unknown,
  offer: null as { account: string; label: string } | null,
  shell: false,
  send: vi.fn<(project: string, id: string, text: string) => boolean>(),
  schedule: vi.fn(),
  cancel: vi.fn(),
  move: vi.fn(),
  ok: vi.fn<(project: string, account: string, use: string) => Promise<boolean>>(),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("../../agentAway", () => ({ heldFromShell: () => world.shell }));
vi.mock("../../conversation/heldFromPanel", () => ({ heldFromPanel: () => false }));
vi.mock("../../hooks/useLimitReset", () => ({ useLimitReset: () => world.limit }));
vi.mock("../../hooks/useLimitSwitchOffer", () => ({ useLimitSwitchOffer: () => world.offer }));
vi.mock("../../hooks/useNow", () => ({ useNow: () => NOW }));
vi.mock("../../sendLater/actions", () => ({ scheduleWithUndo: world.schedule, cancelScheduled: world.cancel }));
vi.mock("../../store/claudeTabMoves", () => ({ requestClaudeTabMoves: world.move }));
vi.mock("../../store/orgAccountQuestion", () => ({ okToUseAccount: world.ok }));
vi.mock("../../store/terminalTargets", () => ({ sendToTerminal: world.send }));

import { clockLabel, DAY } from "../../sendLater/time";
import { useSendLater, type ScheduledPrompt } from "../../store/sendLater";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import type { ProjectInfo } from "../../types";
import { BoardCardFailure } from "./BoardCardFailure";

const project = { name: "saas-app", isRemote: false } as ProjectInfo;
const target: TerminalTargetInfo = { id: "t1", label: "Billing flow", emoji: "", historyKey: "h1", agent: "claude" };
const LIMIT = "You've hit your 5-hour limit · resets 3pm";
const scheduled = {
  id: "s1",
  projectName: "saas-app",
  historyKey: "h1",
  kind: "limit",
  state: "scheduled",
  text: "continue",
} as ScheduledPrompt;
const used = (usedPercent: number): LimitReset => ({
  at: AT_THREE + 30_000,
  resetsAt: AT_THREE,
  usedPercent,
  agent: "Claude",
  window: "5-hour",
});

let host: HTMLDivElement;
let root: Root;

const render = (text: string, on = target) =>
  act(() => root.render(<BoardCardFailure project={project} target={on} text={text} />));
const buttons = () => [...host.querySelectorAll("button")];
const labels = () => buttons().map((b) => b.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.assign(world, { limit: null, offer: null, shell: false });
  for (const fn of [world.send, world.schedule, world.cancel, world.move]) fn.mockReset();
  world.send.mockReturnValue(true);
  useSendLater.setState({ items: [] });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("a card with a problem", () => {
  it("says what went wrong and tries again", () => {
    render("API Error: overloaded");
    expect(host.textContent).toContain("API Error: overloaded");
    expect(labels()).toEqual(["Try again"]);
    act(() => buttons()[0].click());
    expect(world.send).toHaveBeenCalledWith("saas-app", "t1", "continue");
    expect(buttons()[0].disabled).toBe(true);
  });

  it("types nothing into a tab whose agent has quit to its shell", () => {
    world.shell = true;
    render("API Error: overloaded");
    act(() => buttons()[0].click());
    expect(world.send).not.toHaveBeenCalled();
    render("API Error: overloaded", { ...target, ended: true });
    expect(labels()).toEqual([]);
  });

  it("offers to continue when the limit resets, or now on another account", async () => {
    world.ok.mockResolvedValue(true);
    world.limit = used(100);
    world.offer = { account: "max2", label: "Max 2" };
    render(LIMIT);
    expect(labels()).toEqual([`Continue at ${clockLabel(AT_THREE)}`, "Continue on Max 2"]);
    act(() => buttons()[0].click());
    expect(world.schedule.mock.calls[0][0]).toMatchObject({
      projectName: "saas-app",
      historyKey: "h1",
      agent: "claude",
      text: "continue",
      dueAt: AT_THREE + 30_000,
      kind: "limit",
    });
    await act(async () => buttons()[1].click());
    expect(world.ok).toHaveBeenCalledWith(["saas-app"], "max2", "tab");
    expect(world.move).toHaveBeenCalledWith("saas-app", ["t1"], "max2");
  });

  it("stays put when the person won't use that account", async () => {
    world.ok.mockResolvedValue(false);
    world.limit = null;
    world.offer = { account: "max2", label: "Max 2" };
    render(LIMIT);
    await act(async () => buttons()[0].click());
    expect(world.move).not.toHaveBeenCalled();
  });

  it("says when it will continue, and lets that be canceled", () => {
    const item = { ...scheduled, dueAt: AT_THREE };
    world.limit = used(100);
    useSendLater.setState({ items: [item] });
    render(LIMIT);
    expect(host.textContent).toContain(`Continues at ${clockLabel(AT_THREE)}`);
    expect(labels()).toEqual(["Cancel"]);
    act(() => buttons()[0].click());
    expect(world.cancel).toHaveBeenCalledWith(item);
  });

  it("offers the ways on again once what was scheduled missed its time", () => {
    useSendLater.setState({ items: [{ ...scheduled, dueAt: NOW - 60_000, state: "missed" }] });
    render(LIMIT);
    expect(labels()).toEqual(["Try again"]);
  });

  it("names tomorrow as the reset's day", () => {
    world.limit = { ...used(100), at: AT_THREE + DAY };
    render(LIMIT);
    expect(labels()).toEqual([`Continue tomorrow ${clockLabel(AT_THREE)}`]);
  });

  it("doesn't promise a reset time from a limit with room left", () => {
    world.limit = used(40);
    render(LIMIT);
    expect(labels()).toEqual(["Try again"]);
  });
});
