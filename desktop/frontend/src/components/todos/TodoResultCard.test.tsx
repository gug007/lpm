// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetFiles, hasUnsavedFiles } from "../files/fileDrafts";
import type { DirtyBuffer } from "../files/fileDrafts";
import type { Todo } from "../../todos";

const pane = vi.hoisted(() => ({ edits: new Map<string, DirtyBuffer>(), tabIds: [] as string[] }));

// Stands in for the All changes stack: it takes back what its tab held, and
// holds its edits again as it unmounts.
vi.mock("../files/FilesPane", async () => {
  const { useEffect } = await import("react");
  const { heldStack, holdStack } = await import("../files/fileDrafts");
  return {
    FilesPane: ({ tabId, onDirtyChange }: { tabId: string; onDirtyChange?: (n: number) => void }) => {
      pane.tabIds.push(tabId);
      useEffect(() => {
        const edits = new Map([...heldStack(tabId).drafts, ...pane.edits]);
        holdStack(tabId, { drafts: new Map(), dirty: new Set(edits.keys()) });
        onDirtyChange?.(edits.size);
        return () => holdStack(tabId, { drafts: edits, dirty: new Set(edits.keys()) });
      }, [tabId, onDirtyChange]);
      return <p data-testid="pane">diff</p>;
    },
  };
});

vi.mock("./useTodoResult", () => ({
  useTodoResult: () => ({
    place: { name: "app-2", root: "/w/app-2" },
    answer: null,
    files: [{ path: "src/app.ts", added: 3, removed: 1 }],
    run: null,
    reloadFiles: () => {},
  }),
}));
vi.mock("../../todoRun", () => ({ runTodoAgain: () => Promise.resolve(), setTodoStatus: () => Promise.resolve() }));
vi.mock("../../todoChat", () => ({ openTodoChat: () => {} }));
vi.mock("../../hooks/useTodoChat", () => ({ useTodoChat: () => null }));
vi.mock("./TodoPrPill", () => ({ TodoPrPill: () => null }));
vi.mock("./TodoFollowUp", () => ({ TodoFollowUp: () => null }));
vi.mock("./TodoRunOutcome", () => ({ TodoRunOutcome: () => null }));
vi.mock("./TodoOpenPr", () => ({ TodoOpenPr: () => null }));
vi.mock("./TodoResultAnswer", () => ({ TodoResultAnswer: () => null }));
vi.mock("./TodoResultFiles", () => ({ TodoResultFiles: () => null }));

const { TodoResultCard } = await import("./TodoResultCard");

const todo: Todo = {
  id: "t1",
  project: "app",
  text: "Fix the header",
  status: "review",
  agent: "claude",
  tab: "",
  session: "",
  ended: "finished",
  createdAt: 0,
  updatedAt: 0,
  runAt: 0,
  beganAt: 0,
  endedAt: 0,
  workedMs: 0,
  doneAt: 0,
  rank: 0,
  nextOn: "",
  cameUp: "",
};

const done: (() => void)[] = [];
afterEach(() => {
  done.splice(0).forEach((undo) => undo());
  new Set(pane.tabIds).forEach(forgetFiles);
  pane.tabIds = [];
  pane.edits = new Map();
});

async function card() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const r = createRoot(el);
  await act(async () => r.render(<TodoResultCard todo={todo} projectLabel={(n) => n} visible />));
  done.push(() => {
    act(() => r.unmount());
    el.remove();
  });
}

function escape() {
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

function button(name: string) {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent === name);
  if (!b) throw new Error(`no ${name} button`);
  act(() => b.click());
}

const reviewOpen = () => !!document.querySelector("[data-testid=pane]");

describe("TodoResultCard's review", () => {
  it("throws discarded edits away for good, so reopening shows none", async () => {
    pane.edits = new Map([["src/app.ts", { baseline: "a", draft: "b" }]]);
    await card();
    button("Review changes");
    escape();
    button("Discard & close");
    expect(reviewOpen()).toBe(false);
    expect(hasUnsavedFiles(pane.tabIds[0])).toBe(false);

    pane.edits = new Map();
    button("Review changes");
    expect(reviewOpen()).toBe(true);
    escape();
    expect(document.body.textContent).not.toContain("Discard unsaved edits?");
    expect(reviewOpen()).toBe(false);
  });
});
