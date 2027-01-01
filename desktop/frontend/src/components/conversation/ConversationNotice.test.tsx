// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LimitStop } from "../../claudeLimitStop";
import type { AgentHeld } from "../../conversation/agentHeld";
import type { StopRecap } from "../../conversation/stopRecap";
import type { NoticeItem, PromptItem } from "../../conversation/types";
import { useTerminalTargets } from "../../store/terminalTargets";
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
const limitStop = vi.hoisted(() => ({ current: null as LimitStop | null }));
vi.mock("../../hooks/useLimitStop", () => ({ useLimitStop: () => ({ stop: limitStop.current, dismiss: () => {} }) }));
const continues = vi.hoisted(() => ({ current: null as { says: string; cancel: () => void } | null }));
vi.mock("../../hooks/useLimitContinue", () => ({ useLimitContinue: () => continues.current }));
const continueAtReset = vi.hoisted(() => vi.fn());
vi.mock("../../sendLater/limitContinue", async (original) => ({
  ...(await original<typeof import("../../sendLater/limitContinue")>()),
  continueAtReset,
}));
vi.mock("../terminal/LimitAwakeNote", () => ({ LimitAwakeNote: () => null }));
vi.mock("../terminal/LimitContinueAll", () => ({ LimitContinueAll: () => null }));
vi.mock("../terminal/TabClaudeAccountList", () => ({ TabClaudeAccountList: () => null }));

const held = vi.hoisted(() => ({ current: null as AgentHeld | null }));
vi.mock("../../conversation/useAgentHeld", () => ({
  useAgentHeld: (_terminalId: string | undefined, watching: boolean) => (watching ? held.current : null),
}));
const typed = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: typed }));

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

function show(item: NoticeItem, state: Partial<ConversationState> = {}, value = scope, recap?: StopRecap) {
  const shown: ConversationState = { live: false, revealed: false, newest: item.id, stopped: new Map(), ...state };
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={value}>
        <ConversationStateProvider value={shown}>
          <ConversationNotice item={item} recap={recap} />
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

  it("says Claude goes on by itself while it waits for a plan's limit to reset", () => {
    const waiting: ConversationScope = { ...scope, projectName: "p", terminalId: "t" };
    const item: NoticeItem = { id: "w", kind: "notice", text: "You've hit your 5-hour limit · resets 4am", notice: "error" };
    held.current = { kind: "limit", when: "at 4am" };
    show(item, {}, waiting);
    expect(container.textContent).toContain("Claude will continue by itself at 4am");
    expect(container.textContent).not.toContain("failed");
    act(() => button("Don't continue")!.click());
    expect(typed).toHaveBeenCalledWith("t", "\x1b");

    limitOffer.current = { account: "a", label: "Claude 2" };
    show(item, {}, { ...waiting, accounts: { terminalId: "t", move: vi.fn() } });
    expect(button("Continue on Claude 2")).toBeDefined();
    expect(button("Don't continue")).toBeDefined();
    limitOffer.current = null;

    // Something came after it, or Claude no longer waits.
    show(item, { newest: "later" }, waiting);
    expect(container.textContent).toContain("Session limit reached");
    held.current = null;
    show(item, {}, waiting);
    expect(button("Try again")).toBeDefined();

    show({ ...item, resumed: true }, { newest: "later" }, waiting);
    expect(container.textContent).toContain("Claude went on by itself once the limit reset");
    expect(container.querySelector("button")).toBeNull();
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

  it("says which limit stopped the turn, in amber, and when it resets", () => {
    const text = "You've hit your session limit · resets 4am (Europe/Paris)";
    show({ id: "l", at: Date.now(), kind: "notice", text, notice: "error" }, { newest: "later" });
    expect(container.textContent).toMatch(/^Session limit reachedResets .*, in .*\d[hm]\. Claude stopped before it was done\.$/);
    expect(container.innerHTML).not.toContain("accent-red");
    show({ id: "l", at: Date.now(), kind: "notice", text: "You've hit your weekly limit", notice: "error" }, { newest: "later" });
    expect(container.textContent).toBe("Weekly limit reachedYou've hit your weekly limit");
  });

  it("offers to continue at the reset beside another account, and says once it's set", () => {
    const target = { id: "t", label: "Claude", emoji: "", historyKey: "h", agent: "claude" };
    useTerminalTargets.setState({ byProject: { p: [target] } });
    const limited: ConversationScope = { ...scope, projectName: "p", terminalId: "t", accounts: { terminalId: "t", move: vi.fn() } };
    const said = (resets: string): NoticeItem => ({ id: "l", at: Date.now(), kind: "notice", text: `You've hit your session limit${resets}`, notice: "error" });
    limitOffer.current = { account: "a", label: "Claude 2" };
    const later = new Date(Date.now() + 2 * 3_600_000);
    later.setMinutes(0, 0, 0);
    const clock = `${later.getHours() % 12 || 12}${later.getHours() < 12 ? "am" : "pm"}`;
    const waits = () => [...container.querySelectorAll("button")].find((b) => /^Continue (at|tomorrow)/.test(b.textContent ?? ""));

    show(said(` · resets ${clock}`), {}, limited);
    act(() => waits()!.click());
    expect(continueAtReset).toHaveBeenCalledWith("p", target, later.getTime() + 30_000);

    const cancel = vi.fn();
    continues.current = { says: "Continues at 3:00 PM", cancel };
    show({ ...said(` · resets ${clock}`) }, {}, limited);
    expect(waits()).toBeUndefined();
    expect(container.textContent).toContain("Continues at 3:00 PM");
    act(() => button("Cancel")!.click());
    expect(cancel).toHaveBeenCalled();
    continues.current = null;

    show(said(""), {}, limited);
    expect(waits()).toBeUndefined();
    limitStop.current = { kind: "limit", account: "default", accountLabel: "Work", resetsAt: later.getTime() / 1000 };
    show({ ...said("") }, {}, { ...limited, accounts: undefined });
    expect(waits()).toBeDefined();
    limitStop.current = null;
    limitOffer.current = null;
    useTerminalTargets.setState({ byProject: {} });
  });

  it("offers a Codex chat at its limit another agent than Codex", () => {
    const continueIn = vi.fn();
    const item: NoticeItem = { id: "l", kind: "notice", text: "You've hit your usage limit", notice: "error" };
    show(item, {}, { ...scope, session: { provider: "codex", sessionId: "s" }, projectName: "p", terminalId: "t", continueIn });
    expect(button("Continue in Codex")).toBeUndefined();
    act(() => button("Continue in Claude Code")!.click());
    expect(continueIn).toHaveBeenCalledWith("claude");
  });

  it("offers the other agents where no account has room, and not otherwise", () => {
    const continueIn = vi.fn();
    const limited: ConversationScope = { ...scope, projectName: "p", terminalId: "t", continueIn };
    const item: NoticeItem = { id: "l", kind: "notice", text: "You've hit your session limit", notice: "error" };
    show(item, {}, limited);
    act(() => button("Continue in Codex")!.click());
    expect(continueIn).toHaveBeenCalledWith("codex");
    expect(button("Other agent")).toBeDefined();
    expect(button("Try again")).toBeDefined();

    const accounts = { terminalId: "t", move: vi.fn() };
    show(item, {}, { ...limited, accounts });
    expect(button("Continue in Codex")).toBeDefined();
    limitOffer.current = { account: "a", label: "Claude 2" };
    show({ ...item }, {}, { ...limited, accounts });
    expect(button("Continue in Codex")).toBeUndefined();
    limitOffer.current = null;

    show({ ...item, text: "API Error: 500" }, {}, limited);
    expect(button("Continue in Codex")).toBeUndefined();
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

  it("recaps where a stopped turn had got to, offering to go on or undo its edits", () => {
    const item: NoticeItem = { id: "n", kind: "notice", text: "Interrupted", notice: "interrupted" };
    const prompt: PromptItem = { id: "p", kind: "prompt", text: "Fix the race" };
    const rewind = vi.fn();
    const recap: StopRecap = {
      notice: item,
      prompt,
      todos: { done: 2, total: 4 },
      next: "Add a test for the lock",
      files: [
        { path: "/a/session.ts", name: "session.ts", added: 12, removed: 3 },
        { path: "/a/auth.ts", name: "auth.ts", added: 2 },
      ],
    };
    show(item, { stopped: new Map([["n", 64]]), rewind }, scope, recap);
    const text = container.textContent ?? "";
    expect(text).toContain("You stopped Claude after 1m 4s");
    expect(text).toContain("2 of 4 to-dos done");
    expect(text).toContain("Edited 2 files+14−3session.ts, auth.ts");
    expect(text).toContain("Next wasAdd a test for the lock");
    act(() => button("Continue")!.click());
    expect(send).toHaveBeenCalledWith("continue");
    act(() => button("Undo edits…")!.click());
    expect(rewind).toHaveBeenCalledWith(prompt);
    show(item, { newest: "later", rewind }, scope, recap);
    expect(button("Continue")).toBeUndefined();
    expect(button("Undo edits…")).toBeUndefined();
    show(item, {}, scope, { ...recap, files: undefined });
    expect(button("Undo edits…")).toBeUndefined();
  });
});
