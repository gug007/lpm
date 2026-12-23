// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const feed = vi.hoisted(() => ({ items: [] as unknown[], pace: null as { active: boolean; live: boolean } | null }));
const openBoardChat = vi.hoisted(() => vi.fn());
vi.mock("../../boardChat", () => ({ openBoardChat }));
vi.mock("../../hooks/useMiniViewScreen", () => ({ useMiniViewScreen: () => ({ lines: [], alive: false }) }));
vi.mock("./boardReads", () => ({ scheduleBoardRead: async () => {} }));
vi.mock("../../conversation/useConversationFeed", () => ({
  useConversationFeed: (_p: string, _s: unknown, pace: { active: boolean; live: boolean }) => {
    feed.pace = pace;
    return { list: { items: feed.items, loaded: true } };
  },
}));

import type { AgentState } from "../../agentStatus";
import type { BoardCard } from "../../boardModel";
import { openedToReply } from "../../store/composerDrafts";
import { BoardCardSavedChat } from "./BoardCardSavedChat";

const cardIn = (state: AgentState) =>
  ({
    key: "web:a",
    group: state,
    project: { name: "web" },
    agent: { key: "codex_web-1", state, provider: "Codex", terminalId: "web-1" },
  }) as unknown as BoardCard;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  openBoardChat.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (state: AgentState, items: unknown[], preview = true) => {
  feed.items = items;
  act(() =>
    root.render(
      <BoardCardSavedChat card={cardIn(state)} session={{ provider: "codex", sessionId: "x" }} visible preview={preview} />,
    ),
  );
};
const buttons = () => [...host.querySelectorAll("button")];
const asking = { id: "t", kind: "tool", what: "other", verb: "Asking", subject: "Which region?", state: "running" };
const closing = { id: "a", kind: "text", text: "Done. Should I push?" };

describe("BoardCardSavedChat", () => {
  it("shows a finished agent's last answer, with nothing to reply to", () => {
    show("done", [closing]);
    expect(host.textContent).toBe("Done. Should I push?");
    expect(buttons()).toHaveLength(0);
  });

  it("shows the question a waiting agent put, and opens its chat to reply", () => {
    show("needs-you", [asking]);
    expect(host.textContent).toContain("Which region?ReplyOpen chat");
    act(() => buttons()[1].click());
    expect(openBoardChat).toHaveBeenCalledTimes(1);
    expect(openedToReply("web-1")).toBe(false);
    act(() => buttons()[0].click());
    expect(openBoardChat).toHaveBeenCalledTimes(2);
    expect(openedToReply("web-1")).toBe(true);
  });

  it("says a question once: in the chat, or under a hidden preview", () => {
    show("needs-you", [closing]);
    expect(host.textContent).toBe("Done. Should I push?ReplyOpen chat");
    show("needs-you", [closing], false);
    expect(host.textContent).toBe("Should I push?ReplyOpen chat");
  });

  it("reads under a hidden preview only for a question", () => {
    show("needs-you", [], false);
    expect(feed.pace).toMatchObject({ active: true, live: true });
    show("done", [], false);
    expect(feed.pace).toMatchObject({ active: false, live: false });
  });
});
