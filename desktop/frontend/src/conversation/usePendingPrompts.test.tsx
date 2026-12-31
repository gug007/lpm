// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noteAgentStarting, noteAgentTyped, notePastesMarked } from "../agentStarting";
import { noteDelivering } from "../components/terminal/deliveries";
import type { ConversationList } from "./list";
import { notePromptReturned, notePromptSent, type PendingPrompt } from "./pending";
import type { ConversationItem } from "./types";
import { usePendingPrompts } from "./usePendingPrompts";

vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./useCommandPanel", () => ({ useCommandPanel: () => {} }));

const reply: ConversationItem = { id: "t", kind: "text", text: "The video is done" };
const compacted: ConversationItem = { id: "c", kind: "notice", text: "Conversation compacted", notice: "compacted" };
const asked: ConversationItem = { id: "p", kind: "prompt", text: "/lesson-publish" };
const ran: ConversationItem = { id: "r", kind: "text", text: "Uploading" };

let pending: PendingPrompt[] = [];
let root: Root;

let chats = 0;
let sessionId = "";
let provider = "claude";

function Probe({ items, live }: { items: ConversationItem[]; live: boolean }) {
  const list: ConversationList = { items, more: false, loaded: true };
  const feed = { list, caughtUp: true, look: async () => null };
  pending = usePendingPrompts("t1", feed, { live, active: true, panels: null, provider, sessionId }).pending;
  return null;
}

const show = (items: ConversationItem[], live: boolean) => act(() => root.render(<Probe items={items} live={live} />));

function leave() {
  act(() => root.unmount());
  pending = [];
  root = createRoot(document.createElement("div"));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  sessionId = `s${chats++}`;
  provider = "claude";
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("usePendingPrompts", () => {
  it("gives a prompt its time from when Claude took its Enter", () => {
    show([], false);
    act(() => {
      noteDelivering("t1", true);
      notePromptSent("t1", "Fix the cart");
    });
    act(() => vi.advanceTimersByTime(25_000));
    expect(pending[0].failed).toBeUndefined();

    act(() => noteDelivering("t1", false));
    act(() => vi.advanceTimersByTime(11_000));
    expect(pending[0].failed).toBeUndefined();
    act(() => vi.advanceTimersByTime(2_000));
    expect(pending[0].failed).toBe(true);
  });

  it("gives a prompt sent while the agent starts its time from when the agent is up", () => {
    act(() => noteAgentStarting("t1", "claude --session-id a"));
    show([], false);
    act(() => notePromptSent("t1", "Fix the cart"));
    act(() => vi.advanceTimersByTime(15_000));
    expect(pending[0].failed).toBeUndefined();

    act(() => {
      noteAgentTyped("t1");
      notePastesMarked("t1");
    });
    act(() => vi.advanceTimersByTime(11_000));
    expect(pending[0].failed).toBeUndefined();
    act(() => vi.advanceTimersByTime(2_000));
    expect(pending[0].failed).toBe(true);
  });

  it("lets go of a prompt that went back to the message box, once", () => {
    show([], false);
    act(() => {
      notePromptSent("t1", "Fix the cart");
      notePromptSent("t1", "And the prices");
      notePromptSent("t1", "Fix the cart");
    });
    act(() => notePromptReturned("t1", "Fix the cart"));
    expect(pending.map((p) => p.text)).toEqual(["Fix the cart", "And the prices"]);
  });

  it("doesn't call a command Codex runs at once queued, as it does a prompt", () => {
    provider = "codex";
    show([asked], true);
    act(() => notePromptSent("t1", "/status"));
    act(() => notePromptSent("t1", "Fix the cart"));
    expect(pending.map((p) => p.queued)).toEqual([false, true]);
  });

  it("finds a prompt the parser put ahead of the compaction it sent after", () => {
    show([reply, compacted], false);
    act(() => notePromptSent("t1", "/lesson-publish"));
    expect(pending.map((p) => p.text)).toEqual(["/lesson-publish"]);

    show([reply, asked, compacted], true);
    show([reply, asked, compacted, ran], true);
    show([reply, asked, compacted, ran], false);
    act(() => vi.advanceTimersByTime(20_000));
    expect(pending).toEqual([]);
  });

  it("says a prompt that never showed up didn't reach the agent", () => {
    show([reply], false);
    act(() => notePromptSent("t1", "hello"));
    act(() => vi.advanceTimersByTime(20_000));
    expect(pending.map((p) => [p.text, p.failed])).toEqual([["hello", true]]);
  });

  it("gives a shell command all the time it takes", () => {
    show([reply], false);
    act(() => notePromptSent("t1", "!npm test"));
    act(() => vi.advanceTimersByTime(60_000));
    expect(pending.map((p) => [p.shell, p.failed])).toEqual([[true, undefined]]);

    show([reply, { id: "p", kind: "prompt", text: "! npm test" }], false);
    expect(pending).toEqual([]);
  });

  it("still holds one that failed when the chat is opened again", () => {
    show([reply], false);
    act(() => notePromptSent("t1", "hello"));
    act(() => vi.advanceTimersByTime(20_000));
    leave();
    show([reply], false);
    expect(pending.map((p) => [p.text, p.failed])).toEqual([["hello", true]]);
  });

  it("settles one that landed while the chat was closed", () => {
    show([reply], false);
    act(() => notePromptSent("t1", "/lesson-publish"));
    leave();
    show([reply, asked, ran], false);
    expect(pending).toEqual([]);
  });
});
