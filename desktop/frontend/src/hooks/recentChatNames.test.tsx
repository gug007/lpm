// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const SESSION = vi.hoisted(() => ({ provider: "claude", sessionId: "a", title: "Say hi", updatedAt: 5 }));
vi.mock("../../bridge/commands", () => ({
  ListAgentSessions: vi.fn(async () => ({ sessions: [SESSION], hasMore: false })),
  LoadTerminals: vi.fn(),
  SaveTerminals: vi.fn(async () => {}),
}));

import type { SessionRow } from "../agentSessions";
import type { RecentChats } from "../components/conversation/conversationScope";
import { ConversationRecentChats } from "../components/conversation/ConversationRecentChats";
import { makeTerminal } from "../paneTree";
import { registerPendingClose, takePendingClose } from "../pendingClose";
import { useUnopenedSessions } from "./useUnopenedSessions";

const resume = vi.fn<(row: SessionRow) => void>();
const recent: RecentChats = { resume, tabOf: () => undefined, openCount: () => 0 };
const closed = { label: "Checkout work", actionName: "claude", resumeCmd: "claude --resume a --model opus" };
const container = document.createElement("div");
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  resume.mockClear();
  registerPendingClose({
    tab: makeTerminal("t", closed.label, { ...closed, sessionTitleSource: "manual" }),
    paneId: "p",
    tabIdx: 0,
    projectName: "web",
    toastId: "x",
    finalized: false,
    undo: () => {},
  });
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  takePendingClose("t");
});

it("names a tab Undo still holds as the user did in what + offers", async () => {
  let rows: SessionRow[] = [];
  function Offered() {
    rows = useUnopenedSessions("web", recent, 3);
    return null;
  }
  await act(async () => root.render(<Offered />));
  expect(rows).toEqual([expect.objectContaining({ ...closed, title: "Checkout work", sessionTitleSource: "manual" })]);
});

it("names it so in an empty chat, and picks it up under that name", async () => {
  await act(async () => root.render(<ConversationRecentChats projectName="web" self="other" recent={recent} />));
  const row = container.querySelector("button")!;
  expect(row.textContent).toContain("Checkout work");
  act(() => row.click());
  expect(resume).toHaveBeenCalledWith(expect.objectContaining(closed));
});
