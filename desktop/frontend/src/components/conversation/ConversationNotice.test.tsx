// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NoticeItem } from "../../conversation/types";
import { ConversationNotice } from "./ConversationNotice";
import {
  ConversationScopeContext,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const limitOffer = vi.hoisted(() => ({ current: null as { account: string; label: string } | null }));
vi.mock("../../hooks/useLimitSwitchOffer", () => ({ useLimitSwitchOffer: () => limitOffer.current }));
vi.mock("../terminal/TabClaudeAccountList", () => ({ TabClaudeAccountList: () => null }));

let container: HTMLDivElement;
let root: Root;
const send = vi.fn((_text: string) => true);
const showTerminal = vi.fn();

const scope = {
  send,
  showTerminal,
  session: { provider: "claude", sessionId: "s" },
} as unknown as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  send.mockClear();
  showTerminal.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(item: NoticeItem, state: Partial<ConversationState> = {}, value = scope) {
  const shown: ConversationState = { live: false, revealed: false, newest: item.id, stopped: new Map(), ...state };
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={value}>
        <ConversationStateProvider value={shown}>
          <ConversationNotice item={item} />
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

describe("ConversationNotice", () => {
  it("shows a failed request as a card that offers to try again", () => {
    show({ id: "e", kind: "notice", text: "API Error: 529 Overloaded", notice: "error" });
    expect(container.textContent).toContain("The request failed and the turn stopped");
    expect(container.textContent).toContain("API Error: 529 Overloaded");
    act(() => button("Try again")!.click());
    act(() => button("Show terminal")!.click());
    expect(send).toHaveBeenCalledWith("continue");
    expect(showTerminal).toHaveBeenCalled();
  });

  it("offers to carry a turn a plan's limit stopped on on another account", () => {
    const move = vi.fn();
    const limited: ConversationScope = { ...scope, projectName: "p", accounts: { terminalId: "t", move } };
    const item: NoticeItem = {
      id: "l",
      kind: "notice",
      text: "You've hit your weekly limit · resets 5am (Asia/Yerevan)",
      notice: "error",
    };
    limitOffer.current = { account: "a", label: "Claude 2" };
    show(item, {}, limited);
    expect(button("Try again")).toBeUndefined();
    expect(button("Other account")).toBeDefined();
    act(() => button("Continue on Claude 2")!.click());
    expect(move).toHaveBeenCalledWith("a", "Claude 2");

    limitOffer.current = null;
    show(item, {}, limited);
    act(() => button("Try again")!.click());
    expect(send).toHaveBeenCalledWith("continue");

    show(item);
    expect(button("Other account")).toBeUndefined();
  });

  it("says who was stopped and when, and offers to continue only under the last entry", () => {
    const item: NoticeItem = { id: "n", kind: "notice", text: "Interrupted", notice: "interrupted" };
    show(item, { stopped: new Map([["n", 64]]) });
    expect(container.textContent).toContain("You stopped Claude after 1m 4s");
    expect(button("Continue")).toBeDefined();
    show(item, { newest: "later" });
    expect(button("Continue")).toBeUndefined();
    show(item, { live: true });
    expect(button("Continue")).toBeUndefined();
  });
});
