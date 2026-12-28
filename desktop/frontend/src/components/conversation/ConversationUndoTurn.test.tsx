// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { TurnUndo } from "../../undoTurn/undoTurn";
import { ConversationUndoTurn } from "./ConversationUndoTurn";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";

const commands = vi.hoisted(() => ({
  AgentCheckpointPlan: vi.fn(),
  AgentCheckpointRestore: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => commands);
const toast = vi.hoisted(() => ({
  loading: vi.fn(() => "t1"),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("../../notifications/toast", () => ({ toast }));

const undo = { checkpoint: "c1", prompt: "Fix the header" };
const plan = { files: 1, applies: true, later: 0, headMoved: false, others: false, covered: true };

let container: HTMLDivElement;
let root: Root;
let scope: ConversationScope;

function draw(live: boolean, terminalId: string | null = "term", turn: TurnUndo = undo) {
  const state = createStore<ConversationState>(() => ({ live, revealed: false, stopped: new Map() }));
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ ...scope, terminalId: terminalId ?? undefined }}>
        <ConversationStateContext.Provider value={state}>
          <ConversationUndoTurn undo={turn} />
        </ConversationStateContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const button = (label: string) =>
  Array.from(document.body.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === label || b.textContent === label,
  );
const flush = () => act(async () => {});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  scope = { projectName: "app", session: { provider: "codex", sessionId: "s1" }, edit: vi.fn() } as unknown as ConversationScope;
  commands.AgentCheckpointPlan.mockResolvedValue(plan);
  commands.AgentCheckpointRestore.mockResolvedValue({ undo: "safe1" });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("ConversationUndoTurn", () => {
  it("isn't there without the tab's terminal", () => {
    draw(false, null);
    expect(button("Undo this turn")).toBeUndefined();
  });

  it("is held while the agent works, saying to wait", () => {
    draw(true);
    const undoButton = button("Undo this turn")!;
    expect(undoButton.getAttribute("aria-disabled")).toBe("true");
    act(() => undoButton.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe("Wait for the agent to finish");
    act(() => undoButton.click());
    expect(commands.AgentCheckpointPlan).not.toHaveBeenCalled();
  });

  it("asks first, then undoes the turn and offers Undo", async () => {
    draw(false);
    act(() => button("Undo this turn")!.click());
    await flush();
    expect(commands.AgentCheckpointPlan).toHaveBeenCalledWith("app", "term", "c1", null);
    expect(document.body.textContent).toContain("Undo this turn?");
    expect(document.body.textContent).toContain("1 file goes back to how it was before “Fix the header”.");
    act(() => button("Undo turn")!.click());
    await flush();
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", false);
    const [label, options] = toast.success.mock.calls[0] as unknown as [string, { actions: { label: string; onClick: () => void }[] }];
    expect(label).toBe("Turn undone");
    expect(options.actions.map((a) => a.label)).toEqual(["Undo", "Tell the agent"]);
    options.actions[0].onClick();
    await flush();
    expect(commands.AgentCheckpointRestore).toHaveBeenLastCalledWith("app", "term", "safe1", true);
    options.actions[1].onClick();
    expect(scope.edit).toHaveBeenCalledWith("I undid the changes from the turn starting “Fix the header”.");
  });

  it("asks about the files the turn edited, and says which one stays", async () => {
    commands.AgentCheckpointPlan.mockResolvedValue({ ...plan, covered: false, uncovered: [".env"] });
    draw(false, "term", { ...undo, paths: ["/app/.env", "/app/a.ts"] });
    act(() => button("Undo this turn")!.click());
    await flush();
    expect(commands.AgentCheckpointPlan).toHaveBeenCalledWith("app", "term", "c1", ["/app/.env", "/app/a.ts"]);
    expect(document.body.textContent).toContain("lpm has no copy of .env, so it stays as it is.");
  });

  it("rewinds every file when the turn's changes won't come off alone", async () => {
    commands.AgentCheckpointPlan.mockResolvedValue({ ...plan, applies: false, later: 1 });
    draw(false);
    act(() => button("Undo this turn")!.click());
    await flush();
    expect(document.body.textContent).toContain("Rewind files to before this turn?");
    expect(document.body.textContent).toContain("1 later turn changed files too. Its changes go as well.");
    act(() => button("Rewind files")!.click());
    await flush();
    expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "c1", true);
  });

  it("does nothing when the question is turned down", async () => {
    draw(false);
    act(() => button("Undo this turn")!.click());
    await flush();
    act(() => button("Cancel")!.click());
    await flush();
    expect(commands.AgentCheckpointRestore).not.toHaveBeenCalled();
  });
});
