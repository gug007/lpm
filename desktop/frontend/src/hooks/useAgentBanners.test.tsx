// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { newsOpened, useAgentNews } from "../store/agentNews";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { useAgentBanners } from "./useAgentBanners";

const world = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  focus: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    world.handlers.set(name, handler);
    return () => world.handlers.delete(name);
  },
}));
vi.mock("../store/app", () => ({
  useAppStore: {
    getState: () => ({
      projects: [{ name: "web" }, { name: "api" }],
      detached: new Set(["api"]),
      focusProjectTerminal: world.focus,
    }),
  },
}));

let root: Root;
const click = (project: string, pane: string) => world.handlers.get("agent-banner-opened")!({ project, pane });
function Window({ own }: { own?: string }) {
  useAgentBanners(own);
  return null;
}
const open = (own?: string) => act(() => root.render(<Window own={own} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useAgentNews.setState({ opened: null });
  world.focus.mockClear();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("opens the agent's tab at its news", () => {
  open();
  click("web", "lpm-3");
  expect(world.focus).toHaveBeenLastCalledWith("web", "lpm-3");
  expect(newsOpened(useAgentNews.getState(), "lpm-3")).toBe(true);
  click(GLOBAL_TERMINALS_KEY, "lpm-4");
  expect(world.focus).toHaveBeenLastCalledWith(GLOBAL_TERMINALS_KEY, "lpm-4");
});

it("leaves a project with its own window to that window", () => {
  open();
  click("api", "lpm-3");
  expect(world.focus).not.toHaveBeenCalled();
  open("api");
  click("web", "lpm-1");
  expect(world.focus).not.toHaveBeenCalled();
  click("api", "lpm-3");
  expect(world.focus).toHaveBeenLastCalledWith("api", "lpm-3");
});

it("opens nothing for a project that is gone", () => {
  open();
  click("old", "lpm-3");
  expect(world.focus).not.toHaveBeenCalled();
});
