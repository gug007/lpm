import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ tabsOf: vi.fn(), move: vi.fn(), sessions: {} as Record<string, string> }));
vi.mock("../boardCardSession", () => ({
  savedTabSession: (_project: string, id: string) => (h.sessions[id] ? { provider: "claude", sessionId: h.sessions[id] } : null),
}));
vi.mock("../store/claudeTabMoving", () => ({ claudeTabsOf: h.tabsOf, moveClaudeTabs: h.move }));

import { tabNames } from "../hooks/useTabNames";
import { useTerminalTitles } from "../store/terminalTitles";
import { answerHere } from "./claudeTabsHere";

const OPEN = { projectName: "web", selected: "web-4", tabs: [{ id: "web-4", from: "default" }, { id: "web-5", from: "work" }] };
const CLOSED = { projectName: "web-1", selected: null, tabs: [{ id: "s1", from: "default", closed: true }], names: { s1: "Notes" } };
const BARE = { projectName: "web-2", selected: null, tabs: [] };

beforeEach(() => {
  vi.clearAllMocks();
  h.sessions = {};
  h.tabsOf.mockResolvedValue([OPEN, CLOSED, BARE]);
  h.move.mockResolvedValue({ moved: 1, failed: [] });
  useTerminalTitles.setState({ byProject: { web: { "web-3": "mysql -u root", "web-4": "Fix login", "web-5": "Claude" } } });
});

it("leaves every other command to Tauri", () => {
  expect(answerHere("list_projects", {})).toBeNull();
  expect(answerHere("toString", {})).toBeNull();
});

describe("a paired computer asking about the Claude tabs here", () => {
  it("is told those of the projects that have any, by name, open or not", async () => {
    expect(await answerHere("project_claude_tabs", { projects: ["web"] })).toEqual([
      { ...OPEN, names: { "web-3": "", "web-4": "Fix login", "web-5": "Claude" } },
      CLOSED,
    ]);
    expect(h.tabsOf).toHaveBeenCalledWith(["web"]);
  });

  it("is told where tabs of one name sit in the strip, without the names of the others", async () => {
    useTerminalTitles.setState({ byProject: { web: { "web-3": "mysql -u root", "web-4": "Claude", "web-5": "Claude" } } });
    const [{ names }] = (await answerHere("project_claude_tabs", { projects: ["web"] })) as [{ names: Record<string, string> }];
    expect(tabNames(names, ["web-4", "web-5"])).toEqual(["Claude · tab 2", "Claude · tab 3"]);
    expect(JSON.stringify(names)).not.toContain("mysql");
  });

  it("has the ticked ones moved that are still there", async () => {
    h.move.mockResolvedValue({ moved: 0, failed: ["disk full"] });
    const asked = { projects: ["web"], ids: ["web-4", "s1", "gone"], account: "work" };
    expect(await answerHere("move_project_claude_tabs", asked)).toEqual({ found: 2, failed: ["disk full"] });
    expect(h.move).toHaveBeenCalledWith(
      [expect.objectContaining({ projectName: "web", tabs: [{ id: "web-4", from: "default" }] }), expect.objectContaining({ projectName: "web-1", tabs: CLOSED.tabs })],
      "work",
    );
  });

  it("moves one listed by its conversation that was opened since, as the running tab it is by now", async () => {
    h.sessions = { "web-4": "s7" };
    expect(await answerHere("move_project_claude_tabs", { projects: ["web"], ids: ["s7"], account: "work" })).toEqual({ found: 1, failed: [] });
    expect(h.move).toHaveBeenCalledWith([expect.objectContaining({ tabs: [{ id: "web-4", from: "default" }] })], "work");
  });

  it("doesn't go on to a third computer", async () => {
    await answerHere("project_claude_tabs", { projects: ["peer-abcdef12-web", "web"] });
    expect(h.tabsOf).toHaveBeenLastCalledWith(["web"]);
    await answerHere("move_project_claude_tabs", { projects: ["peer-abcdef12-web"], ids: ["web-4"], account: "work" });
    expect(h.tabsOf).toHaveBeenLastCalledWith([]);
  });

  it("moves nothing without an account, or for what isn't a list", async () => {
    await expect(answerHere("move_project_claude_tabs", { projects: ["web"], ids: ["web-4"] })).rejects.toThrow("no Claude account");
    await answerHere("move_project_claude_tabs", { projects: "web", ids: "web-4", account: "work" });
    expect(h.tabsOf).toHaveBeenLastCalledWith([]);
    expect(h.move).toHaveBeenLastCalledWith([], "work");
  });
});
