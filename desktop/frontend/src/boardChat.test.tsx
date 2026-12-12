// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("./store/openedArchive", () => ({ listedProjects: (projects: unknown) => projects }));
vi.mock("./hooks/useAgentsByProject", () => ({ useAgentsByProject: () => new Map() }));
vi.mock("./store/app", async () => {
  const { create } = await import("zustand");
  return {
    useAppStore: create<Record<string, unknown>>((set) => ({
      view: "projects",
      selected: null,
      projects: [],
      sidebarOrder: [],
      groups: [],
      detached: new Set(),
      setView: (view: string) => set({ view }),
      selectProject: (selected: string) => set({ selected, view: "projects" }),
      focusProjectTerminal: (selected: string) => set({ selected, view: "projects" }),
    })),
  };
});

import { openBoardChat, showBoard, toggleBoard } from "./boardChat";
import type { BoardCard } from "./boardModel";
import { useBoardCards } from "./hooks/useBoardCards";
import { useAppStore } from "./store/app";
import { useBoard } from "./store/board";
import type { ProjectInfo } from "./types";

const project = (name: string, parentName = "") => ({ name, parentName }) as ProjectInfo;
const app = project("saas-app");
const copy = project("saas-app-2", "saas-app");
const docs = project("docs-site");

const card = { key: "docs", project: docs, agent: { terminalId: "t1" } } as BoardCard;

let root: Root;
let board: ReturnType<typeof useBoardCards>;

function Probe() {
  board = useBoardCards();
  return null;
}

const select = (selected: string | null) => act(() => useAppStore.setState({ selected, view: "projects" }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useAppStore.setState({ view: "projects", selected: null, projects: [app, copy, docs] });
  useBoard.setState({ home: null, chat: null, scope: "project" });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});

afterEach(() => act(() => root.unmount()));

describe("the project the board can be narrowed to", () => {
  it("stays the one the board opened from when another project's card is opened", async () => {
    select("saas-app-2");
    act(toggleBoard);
    expect(board.family?.name).toBe("saas-app");

    await act(() => openBoardChat(card));
    expect(useAppStore.getState().selected).toBe("docs-site");
    expect(board.family?.name).toBe("saas-app");

    act(showBoard);
    expect(useBoard.getState().chat).toBeNull();
    expect(board.family?.name).toBe("saas-app");
  });

  it("keeps covering every project when the board opened from none", async () => {
    act(toggleBoard);
    await act(() => openBoardChat(card));
    expect(board.family).toBeNull();
    expect(board.scope).toBe("all");
  });

  it("follows the project on screen the next time the board opens", () => {
    select("saas-app");
    act(toggleBoard);
    act(toggleBoard);
    select("docs-site");
    act(toggleBoard);
    expect(board.family?.name).toBe("docs-site");
  });

  it("follows a rename made while the board is open", () => {
    select("saas-app");
    act(toggleBoard);
    act(() => useAppStore.setState({ selected: "shop", projects: [project("shop"), docs] }));
    expect(board.family?.name).toBe("shop");
  });
});

describe("opening a card's chat", () => {
  it("is back on the board before anything can draw without it", () => {
    act(() => {
      toggleBoard();
      void openBoardChat(card);
      expect(useAppStore.getState()).toMatchObject({ view: "board", selected: "docs-site" });
      expect(useBoard.getState().chat?.key).toBe("docs");
    });
  });
});
