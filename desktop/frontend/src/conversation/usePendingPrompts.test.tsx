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

function Probe({ items, live }: { items: ConversationItem[]; live: boolean }) {
  const list: ConversationList = { items, more: false, loaded: true };
  pending = usePendingPrompts("t1", list, { live, active: true, panels: null }).pending;
  return null;
}

const show = (items: ConversationItem[], live: boolean) => act(() => root.render(<Probe items={items} live={live} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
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
});
