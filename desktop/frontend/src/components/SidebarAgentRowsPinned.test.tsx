// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const app = vi.hoisted(() => ({
  projects: [],
  openSettingsTab: vi.fn(),
  openMachineSettings: vi.fn(),
  setSettingsTab: vi.fn(),
}));
vi.mock("../store/app", () => ({ useAppStore: (select: (s: typeof app) => unknown) => select(app) }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./SidebarAgentAsk", () => ({ SidebarAgentAsk: () => null }));

import { SidebarAgentRows } from "./SidebarAgentRows";
import type { SidebarAgentRow } from "../sidebarAgents";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const agent = (over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key: "pinned:h-1",
  state: "idle",
  title: "Review",
  provider: "Codex",
  shared: [],
  holdsError: false,
  terminalId: "%1",
  since: null,
  keys: [],
  pinned: true,
  quiet: "idle",
  ...over,
});

const render = (agents: SidebarAgentRow[], onAgentAction = vi.fn()) => {
  act(() => {
    root.render(
      <SidebarAgentRows projectName="web" agents={agents} onOpenAgent={vi.fn()} onAgentAction={onAgentAction} />,
    );
  });
  return onAgentAction;
};

const wrapOf = (title: string) =>
  [...container.querySelectorAll<HTMLElement>("[data-agent-row]")].find((el) => el.textContent?.includes(title))!
    .parentElement!;

describe("pinned agent rows", () => {
  it("shows a pin where the mark and clock go once the tab is quiet", () => {
    render([agent(), agent({ key: "k2", title: "Fix auth", state: "working", since: Date.now(), quiet: undefined })]);
    expect(wrapOf("Review").querySelector("[data-pinned-mark]")).not.toBeNull();
    expect(wrapOf("Fix auth").querySelector("[data-pinned-mark]")).toBeNull();
    expect(wrapOf("Review").querySelector("[data-agent-row]")!.getAttribute("title")).toBe(
      "Pinned, nothing running — Codex in web",
    );
  });

  it("says when the agent exited or hasn't started", () => {
    render([agent({ quiet: "ended" }), agent({ key: "k2", title: "Docs", quiet: "closed", terminalId: null })]);
    expect(wrapOf("Review").textContent).toContain("exited");
    expect(wrapOf("Docs").textContent).toContain("not started");
  });

  it("offers Unpin in place of Archive on a quiet pinned row", () => {
    const onAgentAction = render([agent()]);
    const unpin = wrapOf("Review").querySelector<HTMLButtonElement>('button[aria-label="Unpin Review"]');
    expect(wrapOf("Review").querySelector('button[aria-label="Archive Review"]')).toBeNull();
    act(() => unpin!.click());
    expect(onAgentAction).toHaveBeenCalledWith(
      "web",
      expect.objectContaining({ key: "pinned:h-1" }),
      "pin",
      expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }),
    );
  });

  it("keeps Archive on a pinned row with a finish to clear", () => {
    render([agent({ state: "done", quiet: undefined, since: 1_000, until: 61_000 })]);
    expect(wrapOf("Review").querySelector('button[aria-label="Archive Review"]')).not.toBeNull();
    expect(wrapOf("Review").querySelector("[data-pinned-mark]")).toBeNull();
  });

  it("can't unpin a pin whose project isn't open yet", () => {
    render([agent({ terminalId: null, quiet: "closed" })]);
    const archive = wrapOf("Review").querySelector('button[aria-label="Archive Review"]')!;
    expect(archive.getAttribute("aria-disabled")).toBe("true");
    expect(archive.getAttribute("title")).toBe("Open its project to unpin it");
  });
});
