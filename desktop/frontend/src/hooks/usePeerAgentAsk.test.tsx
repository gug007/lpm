// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PeerAsk } from "../peerAgentAsk";

const host = vi.hoisted(() => ({
  read: vi.fn<() => Promise<unknown>>(),
  tab: vi.fn<() => Promise<string | null>>(),
  toast: vi.fn(),
}));
vi.mock("../../bridge/commands", () => ({ AgentAskRead: host.read, AgentAskPick: vi.fn(), AgentAskTab: host.tab }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(host.toast, { error: vi.fn() }) }));

import { usePeerAgentAsk } from "./usePeerAgentAsk";

const ASK: PeerAsk = {
  key: "claude_code_a",
  ts: 7,
  takesTabs: true,
  dialog: {
    id: "d1",
    question: "Which channels?",
    details: [],
    options: [{ key: "1", label: "Email", description: "", selected: true, typed: false }],
    tabs: [
      { label: "Channels", done: false, current: true },
      { label: "Submit", done: true, current: false },
    ],
  },
};

let root: Root;
let shown: ReturnType<typeof usePeerAgentAsk>;

function Probe() {
  shown = usePeerAgentAsk("peer:web", "%7", null, () => {});
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

const show = async (ask: PeerAsk) => {
  host.read.mockResolvedValue(ask);
  await act(async () => root.render(<Probe />));
};

it("goes to another of a form's questions on that computer, without waiting on an answer", async () => {
  host.tab.mockResolvedValue(null);
  await show(ASK);
  await act(async () => void (await shown.goTo!(1)));
  expect(host.tab).toHaveBeenCalledWith("peer:web", "%7", "claude_code_a", 7, "d1", 1);
  expect(shown.waiting).toBe(false);
});

it("says when the form moved on first, and reads it again", async () => {
  host.tab.mockResolvedValue("The question changed.");
  await show(ASK);
  await act(async () => void (await shown.goTo!(1)));
  expect(host.toast).toHaveBeenCalledWith("The question changed.");
  expect(host.read).toHaveBeenCalledTimes(2);
});

it("can't on a computer that doesn't take it yet", async () => {
  await show({ ...ASK, takesTabs: undefined });
  expect(shown.dialog?.question).toBe("Which channels?");
  expect(shown.goTo).toBeUndefined();
});
