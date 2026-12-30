// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
const dead = vi.hoisted(() => new Set<string>());
vi.mock("../../components/InteractivePane", () => ({ isInteractivePaneSessionDead: (id: string) => dead.has(id) }));
vi.mock("../../pendingClose", () => ({ pendingClosesForProject: () => [] }));

import { makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { useContinueChat } from "./useContinueChat";

const entry = { label: "Claude", resumeCmd: "claude --resume s-1", closedAt: 0 };
const resume = vi.fn(async () => "t-9");
const focus = vi.fn();
const seed = vi.fn();

let settle: () => void;
let tree: PaneNode | null = null;

function use(): ReturnType<typeof useContinueChat> {
  let go!: ReturnType<typeof useContinueChat>;
  const settled = new Promise<void>((resolve) => (settle = resolve));
  function Host() {
    const treeRef = useRef<PaneNode | null>(null);
    Object.defineProperty(treeRef, "current", { get: () => tree });
    const restoreSettled = useRef(settled);
    go = useContinueChat({ treeRef, restoreSettled, focusTerminal: focus, resumeFromHistory: resume, scheduleSeedInject: seed });
    return null;
  }
  act(() => createRoot(document.createElement("div")).render(<Host />));
  return go;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  dead.clear();
  tree = null;
});

it("waits for the saved tabs, then asks in the one that has the chat", async () => {
  const going = use()(entry, false, "Again");
  await Promise.resolve();
  expect(resume).not.toHaveBeenCalled();
  tree = makePaneLeaf("p", [makeTerminal("t-1", "Shell"), makeTerminal("t-2", "Claude", { resumeCmd: "claude --resume s-1" })], 0);
  settle();
  expect(await going).toBe("t-2");
  expect(focus).toHaveBeenCalledWith("p", 1);
  expect(seed).toHaveBeenCalledWith("t-2", "Again", undefined);
  expect(resume).not.toHaveBeenCalled();
});

it("brings the chat back in a new tab when none has it running", async () => {
  tree = makePaneLeaf("p", [makeTerminal("t-2", "Claude", { resumeCmd: "claude --resume s-1" })], 0);
  dead.add("t-2");
  const going = use()(entry, true, "Again");
  settle();
  expect(await going).toBe("t-9");
  expect(resume).toHaveBeenCalledWith(entry, true, "Again");
});
