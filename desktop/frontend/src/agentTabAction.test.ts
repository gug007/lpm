import { beforeEach, expect, it, vi } from "vitest";

const trigger = vi.hoisted(() => vi.fn());
const stopAgentTab = vi.hoisted(() => vi.fn());
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ triggerRemoteTerminalOp: trigger }) } }));
vi.mock("./store/tabShares", () => ({ useTabShares: { getState: () => ({}) } }));
vi.mock("./agentTabClose", () => ({ closeAgentTab: vi.fn() }));
vi.mock("./hooks/useAgentStop", () => ({ stopAgentTab }));

import { runAgentTabAction } from "./agentTabAction";
import type { SidebarAgentRow } from "./sidebarAgents";
import { useTabRename } from "./store/tabRename";
import { useTerminalTargets } from "./store/terminalTargets";
import { useTTSStore } from "./store/tts";

const row = (over: Partial<SidebarAgentRow> = {}): SidebarAgentRow => ({
  key: "claude_code_a",
  state: "working",
  title: "Claude 2",
  provider: "Claude Code",
  terminalId: "web-1",
  since: null,
  shared: [],
  holdsError: false,
  keys: ["claude_code_a"],
  ...over,
});
const at = { x: 0, y: 0 };

beforeEach(() => {
  trigger.mockClear();
  stopAgentTab.mockClear();
  useTabRename.getState().close();
});

it("asks for a new name starting from the one on the row", () => {
  useTerminalTargets.getState().setProjectTargets("web", [{ id: "web-1", label: "Claude 2", emoji: "🚀", historyKey: "k" }]);
  runAgentTabAction("web", row(), "rename", at);
  expect(useTabRename.getState().tab).toEqual({ project: "web", terminalId: "web-1", name: "Claude 2", emoji: "🚀" });
  expect(trigger).not.toHaveBeenCalled();
});

it("names a fork without its mark, and leaves an icon it can't see alone", () => {
  runAgentTabAction("api", row({ terminalId: "api-1", title: "Fix login · fork 2", fork: 2 }), "rename", at);
  expect(useTabRename.getState().tab).toMatchObject({ name: "Fix login", emoji: undefined });
});

it("stops the agent the row names", () => {
  runAgentTabAction("web", row({ key: "opencode_x" }), "stop", at);
  expect(stopAgentTab).toHaveBeenCalledWith("web-1", "opencode");
});

it("does nothing for a row whose tab is gone", () => {
  runAgentTabAction("web", row({ terminalId: null }), "rename", at);
  expect(useTabRename.getState().tab).toBeNull();
});

it("reads the tab's last answer, and stops one being read", () => {
  const stopReading = vi.fn();
  useTTSStore.setState({ stopReading, status: "idle", origin: null });
  runAgentTabAction("web", row(), "readAnswer", at);
  expect(trigger).toHaveBeenCalledWith("web", "readAnswer", "web-1", "", []);
  expect(stopReading).not.toHaveBeenCalled();

  useTTSStore.setState({ status: "playing", origin: { projectName: "web", terminalId: "web-1", label: "" } });
  runAgentTabAction("web", row(), "readAnswer", at);
  expect(stopReading).toHaveBeenCalledOnce();
  expect(trigger).toHaveBeenCalledOnce();
  useTTSStore.setState({ status: "idle", origin: null });
});
