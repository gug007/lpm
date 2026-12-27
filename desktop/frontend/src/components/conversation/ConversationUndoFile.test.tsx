// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createStore } from "zustand";
import type { ChangedFile } from "../../conversation/rows";
import { ConversationChangedFiles } from "./ConversationChangedFiles";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";

const commands = vi.hoisted(() => ({
  AgentCheckpointPlan: vi.fn(),
  AgentCheckpointFilePlan: vi.fn(),
  AgentCheckpointRestore: vi.fn(async () => ({})),
  AgentCheckpointFileRestore: vi.fn(async () => ({ undo: "safe1" })),
  AgentConversationDetail: vi.fn(),
}));
vi.mock("../../../bridge/commands", () => commands);
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../syntaxTokens", () => ({ useRowTokens: () => new Map() }));
const toast = vi.hoisted(() => ({ loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast }));

const edit = vi.fn();
const scope = {
  projectName: "app",
  terminalId: "term",
  relative: (path: string) => path.replace("/work/", ""),
  edit,
} as unknown as ConversationScope;
const files: ChangedFile[] = [
  { path: "/work/src/a.ts", name: "a.ts", added: 1 },
  { path: "/work/b.ts", name: "b.ts", added: 2, created: true, undone: true },
];
const undo = { checkpoint: "c1", prompt: "Fix it" };
let container: HTMLDivElement;
let root: Root;

const button = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const inDialog = (text: string) => [...document.body.querySelectorAll("button")].find((b) => b.textContent === text);
const click = (at?: HTMLElement | null) => act(async () => at!.click());

function show(live = false) {
  const state = createStore(() => ({ live }) as ConversationState);
  act(() =>
    root.render(
      <ConversationStateContext.Provider value={state}>
        <ConversationScopeContext.Provider value={scope}>
          <ConversationChangedFiles id="files" files={files} undo={undo} />
        </ConversationScopeContext.Provider>
      </ConversationStateContext.Provider>,
    ),
  );
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  vi.clearAllMocks();
  commands.AgentCheckpointFilePlan.mockResolvedValue({
    files: 1,
    list: [{ path: "src/a.ts", added: 1, removed: 0 }],
    applies: true,
    later: 0,
    headMoved: false,
    others: false,
    covered: true,
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("asks, then undoes that file alone, with a way back and a word for the agent", async () => {
  show();
  await click(button("Undo src/a.ts"));
  expect(commands.AgentCheckpointFilePlan).toHaveBeenCalledWith("app", "term", "c1", "/work/src/a.ts");
  expect(document.body.textContent).toContain("a.ts goes back to how it was before “Fix it”.");
  expect(commands.AgentCheckpointFileRestore).not.toHaveBeenCalled();
  await click(inDialog("Undo file"));
  expect(commands.AgentCheckpointFileRestore).toHaveBeenCalledWith("app", "term", "c1", "/work/src/a.ts");
  expect(commands.AgentCheckpointRestore).not.toHaveBeenCalled();
  const [said, { actions }] = toast.success.mock.calls[0];
  expect(said).toBe("a.ts undone");
  actions[0].onClick();
  expect(commands.AgentCheckpointRestore).toHaveBeenCalledWith("app", "term", "safe1", true);
  actions[1].onClick();
  expect(edit).toHaveBeenCalledWith("I undid the changes to src/a.ts from the turn starting “Fix it”.");
});

it("says why a file changed again since stays as it is", async () => {
  commands.AgentCheckpointFilePlan.mockRejectedValue("This file was changed again since.");
  show();
  await click(button("Undo src/a.ts"));
  expect(toast.error).toHaveBeenCalledWith("This file was changed again since.");
  expect(inDialog("Undo file")).toBeUndefined();
});

it("marks a file already undone and offers no second undo of it", () => {
  show();
  expect(button("Undo b.ts")).toBeNull();
  expect(container.textContent).toContain("Undone");
  expect(container.textContent).not.toContain("New");
});

it("waits while the agent works", async () => {
  show(true);
  expect(button("Undo src/a.ts")?.getAttribute("aria-disabled")).toBe("true");
  await click(button("Undo src/a.ts"));
  expect(commands.AgentCheckpointFilePlan).not.toHaveBeenCalled();
});

it("isn't offered for a turn lpm didn't save the files before", () => {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationChangedFiles id="files" files={files} />
      </ConversationScopeContext.Provider>,
    ),
  );
  expect(button("Undo src/a.ts")).toBeNull();
});
