// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mergeSessionRows, type SessionRow } from "../agentSessions";
import type { TerminalViewHandle } from "../components/TerminalView";
import type { ProjectTerminalState } from "../terminals";

const h = vi.hoisted(() => ({ state: {} as ProjectTerminalState, changed: () => {} }));

vi.mock("../terminals", async (original) => ({
  ...(await original<typeof import("../terminals")>()),
  getProjectTerminals: () => h.state,
  saveProjectTerminals: async (_name: string, next: ProjectTerminalState) => {
    h.state = next;
  },
  subscribeTerminalsChanged: (listener: () => void) => {
    h.changed = listener;
    return () => {};
  },
}));

import { GLOBAL_TERMINALS_KEY } from "../terminals";
import type { TerminalInstance } from "../paneTree";
import { registerPendingClose, takePendingClose } from "../pendingClose";
import { useResumeSession } from "./useResumeSession";

const row = { key: "claude:a", label: "Claude", title: "Fix the shell", resumeCmd: "claude --resume a", updatedAt: 5 } as SessionRow;
const entry = { label: "Claude", resumeCmd: "claude --resume a", closedAt: 5 };

const view = {
  liveAgentSessions: vi.fn(() => new Map([["b", "__global__-2"]])),
  resumeFromHistory: vi.fn(),
  focusTerminalById: vi.fn(),
};
const showTerminal = vi.fn();
let root: Root;
let sessions: ReturnType<typeof useResumeSession>;

function Harness({ tabs = 1 }: { tabs?: number }) {
  const terminalRef = useRef(view as unknown as TerminalViewHandle);
  sessions = useResumeSession(GLOBAL_TERMINALS_KEY, terminalRef, tabs, showTerminal);
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.state = { detailView: "terminal", history: [entry] };
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});
afterEach(() => act(() => root.unmount()));

it("lists what the closed tabs left, and the conversations already on screen", () => {
  expect(sessions.list).toBeNull();
  act(() => sessions.open());
  expect(sessions.list).toMatchObject({ projectName: GLOBAL_TERMINALS_KEY, history: [entry] });
  expect(sessions.list!.openSessions.get("b")).toBe("__global__-2");
});

it("goes by the tabs there are when one comes back while the list is open", () => {
  act(() => root.render(<Harness tabs={2} />));
  expect(sessions.list).toBeNull();
  act(() => sessions.open());
  view.liveAgentSessions.mockReturnValueOnce(new Map([["a", "back"]]));
  act(() => root.render(<Harness tabs={3} />));
  expect([...sessions.list!.openSessions]).toEqual([["a", "back"]]);
});

it("resumes a pick in a new tab and closes the list", () => {
  act(() => sessions.open());
  act(() => sessions.list!.onResume(row));
  expect(sessions.list).toBeNull();
  expect(showTerminal).toHaveBeenCalled();
  expect(view.resumeFromHistory).toHaveBeenCalledWith(
    expect.objectContaining({ resumeCmd: "claude --resume a", sessionTitle: "Fix the shell", closedAt: 5 }),
  );
});

it("goes to the tab of a conversation that is still open", () => {
  act(() => sessions.open());
  act(() => sessions.list!.onFocusTerminal("__global__-2"));
  expect(sessions.list).toBeNull();
  expect(view.focusTerminalById).toHaveBeenCalledWith("__global__-2");
});

it("hides a row for good, and brings the hidden ones back", async () => {
  act(() => sessions.open());
  await act(() => sessions.list!.onHide(row));
  expect([...sessions.hidden]).toEqual(["claude:a"]);
  await act(() => sessions.list!.onRestoreHidden());
  expect(sessions.hidden.size).toBe(0);
});

it("brings back a closed tab that saved no transcript", async () => {
  const listed = () =>
    mergeSessionRows({ history: sessions.history, sessions: [], open: new Map(), search: "", hidden: sessions.hidden });
  act(() => sessions.open());
  const [closed] = listed();
  await act(() => sessions.list!.onHide(closed));
  expect(listed()).toEqual([]);
  await act(() => sessions.list!.onRestoreHidden());
  expect(listed()).toEqual([closed]);
});

it("hears of a session filed after its tab closed", () => {
  h.state = { ...h.state, history: [entry, { ...entry, resumeCmd: "codex resume c" }] };
  act(() => h.changed());
  expect(sessions.history).toHaveLength(2);
});

it("lists a closing tab by its own name while Undo can still bring it back", () => {
  const tab = { id: "t", label: "Checkout work", sessionTitleSource: "manual", resumeCmd: "claude --resume d" };
  act(() =>
    registerPendingClose({
      tab: tab as TerminalInstance,
      paneId: "p",
      tabIdx: 0,
      projectName: GLOBAL_TERMINALS_KEY,
      toastId: "x",
      finalized: false,
      undo: () => {},
    }),
  );
  expect(sessions.history.map((held) => held.label)).toEqual(["Checkout work", "Claude"]);
  act(() => void takePendingClose("t"));
  expect(sessions.history).toEqual([entry]);
});
