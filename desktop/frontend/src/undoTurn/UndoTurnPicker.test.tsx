// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UndoTurnPicker } from "./UndoTurnPicker";

const commands = vi.hoisted(() => ({
  AgentCheckpoints: vi.fn(),
  AgentCheckpointPlan: vi.fn(),
  AgentCheckpointFilePlan: vi.fn(),
  AgentCheckpointFileRestore: vi.fn(),
  AgentCheckpointRestore: vi.fn(),
}));
vi.mock("../../bridge/commands", () => commands);
const toast = vi.hoisted(() => ({ loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() }));
vi.mock("../notifications/toast", () => ({ toast }));

const plan = { files: 3, applies: true, later: 0, headMoved: false, others: false, covered: true };
let root: Root;
const onClose = vi.fn();

const draw = async () => {
  act(() => root.render(<UndoTurnPicker projectName="app" terminalId="term" onClose={onClose} />));
  await act(async () => {});
};
const button = (text: string) => Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent?.includes(text));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
  commands.AgentCheckpointPlan.mockResolvedValue(plan);
  commands.AgentCheckpointRestore.mockResolvedValue({ undo: "safe1" });
});

afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("UndoTurnPicker", () => {
  it("lists the tab's turns by when they started and the files they changed", async () => {
    commands.AgentCheckpoints.mockResolvedValue([
      { id: "c2", at: Date.now() - 5 * 60_000, files: 3 },
      { id: "c1", at: Date.now() - 2 * 3600_000, files: 1 },
    ]);
    await draw();
    expect(commands.AgentCheckpoints).toHaveBeenCalledWith("app", "term");
    expect(button("Started 5m ago")?.textContent).toBe("Started 5m ago3 files");
    expect(button("Started 2h ago")?.textContent).toBe("Started 2h ago1 file");
  });

  it("says when there's nothing to undo", async () => {
    commands.AgentCheckpoints.mockResolvedValue([]);
    await draw();
    expect(document.body.textContent).toContain("lpm has no turns of this agent to undo.");
  });

  it("asks before undoing the turn picked", async () => {
    commands.AgentCheckpoints.mockResolvedValue([{ id: "c2", at: Date.now() - 60_000, files: 3 }]);
    await draw();
    act(() => button("Started")!.click());
    await act(async () => {});
    expect(commands.AgentCheckpointPlan).toHaveBeenCalledWith("app", "term", "c2", null);
    expect(document.body.textContent).toContain("3 files go back to how they were before this turn.");
    act(() => button("Undo turn")!.click());
    await act(async () => {});
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c2", false);
    expect(onClose).toHaveBeenCalled();
  });
});
