// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ send: vi.fn<(project: string, id: string, text: string) => boolean>() }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("../agentAway", () => ({ heldFromShell: () => false }));
vi.mock("../conversation/heldFromPanel", () => ({ heldFromPanel: () => false }));
vi.mock("../hooks/useLimitReset", () => ({
  useLimitReset: () => ({ at: Date.now() + 3_630_000, usedPercent: 100, agent: "Claude", window: "5-hour" }),
}));
vi.mock("../hooks/useLimitSwitchOffer", () => ({ useLimitSwitchOffer: () => null }));
vi.mock("../store/app", () => ({ useAppStore: (pick: (s: { projects: never[] }) => unknown) => pick({ projects: [] }) }));
vi.mock("../store/terminalTargets", async (actual) => ({
  ...(await actual<typeof import("../store/terminalTargets")>()),
  sendToTerminal: world.send,
}));

import { useAgentProblems } from "../store/agentProblems";
import { useTerminalTargets } from "../store/terminalTargets";
import { SidebarAgentProblem } from "./SidebarAgentProblem";

let host: HTMLDivElement;
let root: Root;
const render = () => act(() => root.render(<SidebarAgentProblem projectName="web" terminalId="%1" lead="pl-2.5" />));
const labels = () => [...host.querySelectorAll("button")].map((b) => b.textContent);
const target = { id: "%1", label: "Upgrade SDK", emoji: "", historyKey: "h1", agent: "claude" };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  world.send.mockReset();
  world.send.mockReturnValue(true);
  useAgentProblems.setState({ byTerminal: {} });
  useTerminalTargets.setState({ byProject: { web: [target] } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("waits for the reason, then says it with a way to try again", () => {
  render();
  expect(host.textContent).toBe("");
  act(() => useAgentProblems.getState().note("%1", { text: "API Error: 529 Overloaded." }));
  expect(host.querySelector(".line-clamp-4")!.textContent).toBe("API Error: 529 Overloaded.");
  expect(labels()).toEqual(["Try again"]);
  act(() => host.querySelector("button")!.click());
  expect(world.send).toHaveBeenCalledWith("web", "%1", "continue");
});

it("offers Try again without a reason, and the reason alone for a tab it can't tell anything", () => {
  useAgentProblems.getState().note("%1", { text: null });
  render();
  expect(host.textContent).toContain("The turn stopped on an error");
  expect(labels()).toEqual(["Try again"]);
  act(() => useTerminalTargets.setState({ byProject: {} }));
  expect(host.textContent).toBe("");
  act(() => useAgentProblems.getState().note("%1", { text: "API Error" }));
  expect(host.textContent).toBe("API Error");
});

it("offers to go on at the reset when the plan ran out", () => {
  useAgentProblems
    .getState()
    .note("%1", { text: null, limit: { headline: "Claude hit its 5-hour limit", resetsAt: Date.now() + 3_600_000 } });
  render();
  expect(host.textContent).toContain("Claude hit its 5-hour limit");
  expect(labels()[0]).toMatch(/^Continue /);
});
