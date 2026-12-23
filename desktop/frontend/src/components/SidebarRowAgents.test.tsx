// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: () => () => {},
  EventsOnReady: async () => () => {},
}));

import { useCloseGuard } from "../closeGuard";
import { agentNameTone, type SidebarAgentRow } from "../sidebarAgents";
import { useAppStore } from "../store/app";
import { CloseGuardHost } from "./CloseGuardHost";
import { SidebarRowAgents } from "./SidebarRowAgents";

const working: SidebarAgentRow = {
  key: "claude_code_b",
  state: "working",
  title: "Checkout",
  provider: "Claude Code",
  terminalId: "b",
  since: Date.now(),
  shared: [],
  holdsError: false,
  keys: ["claude_code_b"],
};
const agents = [
  { terminalId: "a", title: "Fix login", pinned: false, reports: true, scheduled: false },
  { terminalId: "b", title: "Checkout", pinned: false, reports: true, scheduled: false },
  { terminalId: "c", title: "Notes", pinned: true, reports: true, scheduled: false },
  { terminalId: "d", title: "Old review", pinned: false, reports: true, scheduled: false },
];

let container: HTMLDivElement;
let root: Root;
const onOpen = vi.fn();
const op = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useAppStore.setState({ triggerRemoteTerminalOp: op });
  useCloseGuard.setState({ asking: null });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

const card = () => document.querySelector('[role="dialog"]')!;
const line = (title: string) => card().querySelector<HTMLButtonElement>(`button[title="${title}"]`)!;
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label);

function open(known = true) {
  act(() =>
    root.render(<SidebarRowAgents project="shop" label="Shop" agents={agents} rows={[working]} known={known} onOpen={onOpen} />),
  );
  act(() => button("4 open agents in Shop")!.click());
}

describe("a project's open agents count", () => {
  it("lists every agent, its name wearing what it is doing as in the sidebar", () => {
    open();
    expect(container.textContent).toBe("4");
    expect(line("Fix login — Idle").textContent).toBe("Fix login");
    const name = line("Checkout — Working").querySelector("span")!;
    expect(name.textContent).toBe("Checkout");
    expect(name.className).toContain(agentNameTone(working));
    expect(card().textContent).not.toContain("Working");
    expect(button("Close Notes")).toBeUndefined();
  });

  it("closes the idle ones together, not the working or the pinned one", () => {
    open();
    act(() => button("Close 2 idle agents")!.click());
    expect(op).toHaveBeenCalledWith("shop", "closeIdle", "", "", ["a", "d"]);
    expect(card()).toBeNull();
  });

  it("closes one at once, and asks first about one at work", () => {
    open();
    act(() => button("Close Fix login")!.click());
    expect(op).toHaveBeenCalledWith("shop", "close", "a", "", []);
    act(() => button("Close Checkout")!.click());
    expect(op).toHaveBeenCalledTimes(1);
    expect(useCloseGuard.getState().asking?.agents[0].name).toBe("Checkout");
  });

  it("asks first about one that never reported, and closes it on the answer", () => {
    act(() =>
      root.render(
        <>
          <SidebarRowAgents
            project="shop"
            label="Shop"
            agents={[{ ...agents[0], reports: false }]}
            rows={[]}
            known
            onOpen={onOpen}
          />
          <CloseGuardHost />
        </>,
      ),
    );
    act(() => button("1 open agent in Shop")!.click());
    expect(button("Close idle agent")).toBeUndefined();
    act(() => button("Close Fix login")!.click());
    expect(op).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("This agent may still be working");
    expect(button("Close when done")).toBeUndefined();
    act(() => button("Close now")!.click());
    expect(op).toHaveBeenCalledWith("shop", "close", "a", "", []);
    expect(document.body.textContent).not.toContain("This agent may still be working");
  });

  it("opens an agent's tab", () => {
    open();
    act(() => line("Fix login — Idle").click());
    expect(onOpen).toHaveBeenCalledWith("shop", { terminalId: "a" });
  });

  it("calls none idle while that isn't known", () => {
    open(false);
    expect(line("Fix login").textContent).toBe("Fix login");
    expect(card().textContent).not.toContain("idle");
  });
});
