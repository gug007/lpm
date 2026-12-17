// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationList } from "./list";
import { notePromptSent, type PendingPrompt } from "./pending";
import type { ConversationItem } from "./types";
import { usePendingPrompts } from "./usePendingPrompts";

vi.mock("./useCommandPanel", () => ({ useCommandPanel: () => {} }));

const reply: ConversationItem = { id: "t", kind: "text", text: "The video is done" };
const compacted: ConversationItem = { id: "c", kind: "notice", text: "Conversation compacted", notice: "compacted" };
const asked: ConversationItem = { id: "p", kind: "prompt", text: "/lesson-publish" };
const ran: ConversationItem = { id: "r", kind: "text", text: "Uploading" };

let pending: PendingPrompt[] = [];
let root: Root;

let chats = 0;
let sessionId = "";

function Probe({ items, live }: { items: ConversationItem[]; live: boolean }) {
  const list: ConversationList = { items, more: false, loaded: true };
  pending = usePendingPrompts("t1", list, { live, active: true, panels: null, provider: "claude", sessionId }).pending;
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
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("usePendingPrompts", () => {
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
