// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { ConversationItem } from "../../conversation/types";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";

const LEAVING: AgentDialog = {
  question: "",
  details: ["Exiting worktree session", "You have 1 uncommitted file."],
  options: [
    { key: "1", label: "Keep worktree", description: "Stays at ~/shop", selected: true, typed: false },
    { key: "2", label: "Remove worktree", description: "All changes will be lost.", selected: false, typed: false },
  ],
};
const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, rows: [] as string[], typed: [] as string[] }));

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../terminal-io", async (original) => ({
  ...(await original<object>()),
  sendTerminalInput: async (_id: string, data: string) => void screen.typed.push(data),
}));
vi.mock("../../agentDialogScreen", () => ({
  readAgentDialog: () => screen.dialog,
  useAgentDialog: () => screen.dialog,
}));
vi.mock("../../conversation/agentScreen", async (original) => ({
  ...(await original<object>()),
  screenRows: () => screen.rows,
  screenCols: () => 80,
}));
vi.mock("../../conversation/useConversationFeed", () => ({
  useConversationFeed: () => ({
    list: { items: [{ id: "a", at: 1, kind: "text", text: "The note is written." } as ConversationItem], more: false, loaded: true },
    live: false,
    loadingEarlier: false,
    loadEarlier: () => {},
  }),
}));

const { notifyPaneOutput } = await import("../terminal/paneOutput");
const { notePromptSent } = await import("../../conversation/pending");
const { TabConversation } = await import("./TabConversation");

let container: HTMLDivElement;
let root: Root;

const draw = (status: PaneAgentStatus | null = null) =>
  root.render(
    <TabConversation
      paneId="pane"
      terminalId="term"
      historyKey="tab"
      projectName="app"
      projectLabel="app"
      cwd="/app"
      sshRoot=""
      session={{ provider: "claude", sessionId: "s" }}
      launchCmd="claude"
      startCmd="claude"
      status={status}
      visible
      focused
      onReviewChanges={() => {}}
      label="Claude"
      canFork
      canForkCopy
      onFork={() => {}}
      onForkCopy={() => {}}
    />,
  );

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  screen.dialog = null;
  screen.typed = [];
  screen.rows = ["─".repeat(40), "❯ ", "─".repeat(40)];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => draw());
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

it("shows what a command sent from the chat asks, to answer there", async () => {
  await act(async () => notePromptSent("term", "/exit"));
  screen.dialog = LEAVING;
  screen.rows = ["  Exiting worktree session", "  ❯ 1. Keep worktree", "    2. Remove worktree"];
  await act(async () => {
    notifyPaneOutput("term");
    await vi.advanceTimersByTimeAsync(3000);
  });
  const card = container.querySelector('section[aria-label="Claude\'s question"]');
  expect(card?.textContent).toContain("Remove worktree");
});

// Claude waits at its own input after a reply that ends on a question.
const waits = (since: number) => act(async () => draw({ state: "needs-you", since }));
const SETTINGS = ["▔".repeat(80), "  Settings  Status   Config   Usage", "", "  ↑/↓ to navigate · esc to close"];

it("leaves open the panel of a command sent while Claude waits", async () => {
  await waits(Date.now() - 60_000);
  await act(async () => notePromptSent("term", "/config"));
  screen.rows = SETTINGS;
  await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
  expect(screen.typed).toEqual([]);
});

it("closes one that was open before Claude asked", async () => {
  await act(async () => notePromptSent("term", "/config"));
  screen.rows = SETTINGS;
  await act(async () => void (await vi.advanceTimersByTimeAsync(5000)));
  await waits(Date.now());
  await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
  expect(screen.typed).toEqual(["\x1b"]);
});
