// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./BoardCardReply", () => ({ BoardCardReply: () => null }));
vi.mock("./BoardCardMeta", () => ({ BoardCardMeta: () => null }));
vi.mock("./BoardCardChat", () => ({ BoardCardChat: () => null }));
vi.mock("../../hooks/useMiniViewScreen", () => ({ useMiniViewScreen: () => ({ lines: [], alive: false }) }));
vi.mock("../../windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ view: "board", projects: [] })) };
});

import type { BoardCard as Card } from "../../boardModel";
import { useBoard } from "../../store/board";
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

const note = () => [...host.querySelectorAll("div")].find((d) => d.textContent === "Its tab is closed")!;

describe("a card whose tab is closed", () => {
  it("keeps the height of a preview, so its row lines up", () => {
    useBoard.setState({ rows: 22, hidden: [], overrides: {} });
    act(() => root.render(<BoardCard card={closed} projectLabel="web" />));
    expect(note().style.height).toBe(`${previewHeight(22)}px`);
  });
});

describe("a card whose agent needs the user", () => {
  it("pulses the bell and holds the title still", () => {
    const waiting: Card = { ...closed, group: "needs-you", agent: { ...closed.agent, state: "needs-you" } };
    act(() => root.render(<BoardCard card={waiting} projectLabel="web" />));
    const pulsing = [...host.querySelectorAll(".sidebar-waiting")];
    expect(pulsing).toHaveLength(1);
    expect(pulsing[0].querySelector("svg")).not.toBeNull();
    expect(pulsing[0].textContent).toBe("");
  });
});
