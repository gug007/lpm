// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
  invoke: vi.fn(),
  reply: vi.fn(),
  here: vi.fn(),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, cb: (event: { payload: unknown }) => void) => {
    h.listeners.set(name, cb);
    return () => {};
  },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: h.invoke }));
vi.mock("../../bridge/commands", () => ({ PeerDispatchReply: h.reply }));
vi.mock("../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock("./projectTabs", () => ({ withProjectTabs: (list: unknown) => list }));
vi.mock("./claudeTabsHere", () => ({ answerHere: h.here }));

import { usePeerDispatcher } from "./usePeerDispatcher";

let host: HTMLDivElement;
let root: Root;
function Dispatcher() {
  usePeerDispatcher();
  return null;
}
const ask = (cmd: string, args: unknown) =>
  act(async () => h.listeners.get("peer-invoke")!({ payload: { reqId: 7, cmd, args } }));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  h.here.mockReturnValue(null);
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(<Dispatcher />));
});
afterEach(() => act(() => root.unmount()));

it("has the page answer what only it knows, without asking Tauri", async () => {
  h.here.mockResolvedValue([{ projectName: "web" }]);
  await ask("project_claude_tabs", { projects: ["web"] });
  expect(h.here).toHaveBeenCalledWith("project_claude_tabs", { projects: ["web"] });
  expect(h.invoke).not.toHaveBeenCalled();
  expect(h.reply).toHaveBeenCalledWith(7, true, [{ projectName: "web" }]);
});

it("says why the page couldn't", async () => {
  h.here.mockRejectedValue(new Error("no Claude account given"));
  await ask("move_project_claude_tabs", {});
  expect(h.reply).toHaveBeenCalledWith(7, false, "Error: no Claude account given");
});

it("runs every other command, and passes on that this lpm doesn't have one", async () => {
  h.invoke.mockRejectedValue("Command from_a_newer_lpm not found");
  await ask("from_a_newer_lpm", { a: 1 });
  expect(h.invoke).toHaveBeenCalledWith("from_a_newer_lpm", { a: 1 });
  expect(h.reply).toHaveBeenCalledWith(7, false, "Command from_a_newer_lpm not found");
});
