// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./BoardCardReply", () => ({ BoardCardReply: () => null }));
vi.mock("./BoardCardLines", () => ({ BoardCardLines: () => null }));
vi.mock("./BoardCardChat", () => ({ BoardCardChat: () => null }));
vi.mock("../../hooks/useMiniViewScreen", () => ({ useMiniViewScreen: () => ({ lines: [], alive: false }) }));
const action = vi.hoisted(() => vi.fn());
vi.mock("../../agentTabAction", () => ({ runAgentTabAction: action }));
vi.mock("./BoardLaneActions", () => ({
  BoardLaneActions: ({ conflict }: { conflict: boolean }) => (conflict ? <p>Merge conflict</p> : null),
}));
vi.mock("../../windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ view: "board", projects: [], removingNames: new Set() })) };
});

import { cardView, normalizeCardLayout } from "../../boardCardLayout";
import type { BoardCard as Card } from "../../boardModel";
import { normalizeRowLayout } from "../../sidebarRowLayout";
import { useBoard } from "../../store/board";
import { useOriginStatus } from "../../store/originStatus";
import type { ProjectInfo } from "../../types";
import { BoardCard } from "./BoardCard";
import { previewHeight } from "./BoardCardPreview";

const project = { name: "web", session: "web", root: "/tmp/web", running: false, services: [], allServices: [], actions: [] } as unknown as ProjectInfo;

const closed: Card = {
  key: "web:agent",
  project,
  group: "done",
  agent: {
    key: "web:agent",
    state: "done",
    title: "Fix the checkout bug",
    provider: "Claude Code",
    terminalId: null,
    since: null,
    shared: [],
    holdsError: false,
    keys: ["claude_code_1"],
  },
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const byProject = cardView(normalizeCardLayout(null), normalizeRowLayout(null));
const byTask = cardView(normalizeCardLayout({ title: "task" }), normalizeRowLayout(null));
const title = () => host.querySelector("button")!.textContent;

const note = () => [...host.querySelectorAll("div")].find((d) => d.textContent === "Its tab is closed")!;

describe("a card whose tab is closed", () => {
  it("keeps the height of a preview, so its row lines up", () => {
    useBoard.setState({ rows: 22, hidden: [], overrides: {} });
    act(() => root.render(<BoardCard card={closed} projectLabel="web" view={byProject} scroller={null} />));
    expect(note().style.height).toBe(`${previewHeight(22)}px`);
  });
});

describe("a card whose agent needs the user", () => {
  it("pulses the bell and holds the title still", () => {
    const waiting: Card = { ...closed, group: "needs-you", agent: { ...closed.agent, state: "needs-you" } };
    act(() => root.render(<BoardCard card={waiting} projectLabel="web" view={byProject} scroller={null} />));
    const pulsing = [...host.querySelectorAll(".sidebar-waiting")];
    expect(pulsing).toHaveLength(1);
    expect(pulsing[0].querySelector("svg")).not.toBeNull();
    expect(pulsing[0].textContent).toBe("");
  });
});

describe("a card's title", () => {
  it("leaves the state's colour to the task when it names the project", () => {
    const tone = () => host.querySelector("button")!.className;
    act(() => root.render(<BoardCard card={closed} projectLabel="web" view={byProject} scroller={null} />));
    expect(tone()).toContain("text-[var(--text-primary)]");
    act(() => root.render(<BoardCard card={closed} projectLabel="web" view={byTask} scroller={null} />));
    expect(tone()).toContain("text-[var(--accent-blue)]");
  });

  it("names the project it works in, unless the layout names the task", () => {
    act(() => root.render(<BoardCard card={closed} projectLabel="web" view={byProject} scroller={null} />));
    expect(title()).toBe("web");
    act(() => root.render(<BoardCard card={closed} projectLabel="web" view={byTask} scroller={null} />));
    expect(title()).toBe("Fix the checkout bug");
  });

  it("keeps the end of a long copy's name, where its ticket is", () => {
    const name = "useai-android-sentry-7869411011-UAI-6002";
    act(() => root.render(<BoardCard card={closed} projectLabel={name} view={byProject} scroller={null} />));
    const parts = [...host.querySelector("button")!.querySelectorAll("span span")].map((s) => s.textContent);
    expect(parts.join("")).toBe(name);
    expect(parts.at(-1)).toBe("1-UAI-6002");
  });
});

describe("a finished card stuck on a merge conflict", () => {
  const conflicted = (on: boolean) =>
    useOriginStatus.setState({ entries: { [project.root]: { status: { conflicted: on } } } } as never);
  const render = (card: Card) =>
    act(() =>
      root.render(<BoardCard card={card} projectLabel="web" view={byProject} scroller={null} lane="needs-you" />),
    );

  it("has the lane's border and says why", () => {
    conflicted(true);
    render(closed);
    expect((host.firstElementChild as HTMLElement).className).toContain("border-[var(--accent-amber)]/60");
    expect(host.textContent).toContain("Merge conflict");
  });

  it("leaves the word to an agent that asks", () => {
    conflicted(true);
    render({ ...closed, group: "needs-you", agent: { ...closed.agent, state: "needs-you" } });
    expect(host.textContent).not.toContain("Merge conflict");
  });
});

describe("a card's right-click menu", () => {
  const open: Card = { ...closed, agent: { ...closed.agent, terminalId: "t-1" } };
  const rightClick = (el: Element) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 30 });
    act(() => void el.dispatchEvent(event));
    return event;
  };
  const item = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(".menu-pop button")].find((b) => b.textContent?.startsWith(label));

  it("is the agent's own, out of the card", () => {
    act(() => root.render(<BoardCard card={open} projectLabel="web" view={byProject} scroller={null} />));
    expect(rightClick(host.querySelector("button")!).defaultPrevented).toBe(true);
    expect(host.querySelector(".menu-pop")).toBeNull();
    for (const label of ["Open", "Copy last answer", "Fork session", "Mark as seen", "Archive", "Close tab"])
      expect(item(label), label).toBeTruthy();
    act(() => item("Close tab")!.click());
    expect(action).toHaveBeenCalledWith("web", open.agent, "close", { x: 20, y: 30 });
    expect(document.querySelector(".menu-pop")).toBeNull();
  });
});

describe("a card of a forked session", () => {
  it("wears the fork's number in front of its task, not in its name", () => {
    const fork = { ...closed, agent: { ...closed.agent, title: "Fix the checkout bug · fork 2", fork: 2 } };
    act(() => root.render(<BoardCard card={fork} projectLabel="web" view={byTask} scroller={null} />));
    const mark = host.querySelector('[aria-label="Fork 2"]')!;
    expect(mark.nextElementSibling?.textContent).toBe("Fix the checkout bug");
  });
});
