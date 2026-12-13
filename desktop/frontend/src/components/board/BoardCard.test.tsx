// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./BoardCardReply", () => ({ BoardCardReply: () => null }));
vi.mock("./BoardCardLines", () => ({ BoardCardLines: () => null }));
vi.mock("./BoardCardChat", () => ({ BoardCardChat: () => null }));
vi.mock("../../hooks/useMiniViewScreen", () => ({ useMiniViewScreen: () => ({ lines: [], alive: false }) }));
vi.mock("../../windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ view: "board", projects: [] })) };
});

import { cardView, normalizeCardLayout } from "../../boardCardLayout";
import type { AgentCard as Card } from "../../boardModel";
import { normalizeRowLayout } from "../../sidebarRowLayout";
import { useBoard } from "../../store/board";
import type { ProjectInfo } from "../../types";
import { BoardCard } from "./BoardCard";
import { previewHeight } from "./BoardCardPreview";

const project = { name: "web", session: "web", root: "/tmp/web", running: false, services: [], allServices: [], actions: [] } as unknown as ProjectInfo;

const closed: Card = {
  key: "web",
  project,
  more: 0,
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
