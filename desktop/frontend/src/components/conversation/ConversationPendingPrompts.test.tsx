// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingPrompt } from "../../conversation/pending";
import type { ConversationScope } from "./conversationScope";

const takeBackQueued = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));
vi.mock("../../conversation/takeBackQueued", () => ({ takeBackQueued }));
vi.mock("../../notifications/toast", () => ({ toast }));
vi.mock("./ConversationPendingPicture", () => ({ ConversationPendingPicture: () => null }));
vi.mock("./ConversationPromptBubble", () => ({ ConversationPromptBubble: ({ text }: { text: string }) => <p>{text}</p> }));

const { ConversationPendingPrompts } = await import("./ConversationPendingPrompts");
const { ConversationScopeContext } = await import("./conversationScope");

const prompt = (id: string, more: Partial<PendingPrompt> = {}): PendingPrompt => ({ id, text: id, at: 0, queued: true, ...more });
const edit = vi.fn();
const onDismiss = vi.fn();
let container: HTMLDivElement;
let root: Root;

const draw = (pending: PendingPrompt[], agent: "claude" | "codex" = "claude") =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={{ session: { provider: agent, sessionId: "s" } } as ConversationScope}>
        <ConversationPendingPrompts terminalId="t1" agent={agent} pending={pending} edit={edit} onDismiss={onDismiss} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
const buttons = () => [...container.querySelectorAll("button")].filter((b) => b.textContent === "Edit");
const press = (at: number) => act(async () => buttons()[at].click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("ConversationPendingPrompts", () => {
  it("puts a waiting message back in the message box with its pictures", async () => {
    takeBackQueued.mockResolvedValue("taken");
    const second = prompt("b", { text: "like this", parts: ["'/tmp/a.png'", " like this"] });
    draw([prompt("sent", { queued: false }), prompt("a"), second]);
    expect(buttons()).toHaveLength(2);
    await press(1);
    expect(takeBackQueued).toHaveBeenCalledWith("t1", [prompt("a"), second], 1);
    expect(onDismiss).toHaveBeenCalledWith("b");
    expect(edit).toHaveBeenCalledWith("[Image #1] like this", { 1: "/tmp/a.png" });
  });

  it("leaves a message Claude has read where it is, and says so", async () => {
    takeBackQueued.mockResolvedValue("read");
    draw([prompt("a")]);
    await press(0);
    expect(toast.info).toHaveBeenCalledWith("Claude has already read that message", expect.anything());
    expect(onDismiss).not.toHaveBeenCalled();
    expect(edit).not.toHaveBeenCalled();
  });

  it("offers it for Claude alone", () => {
    draw([prompt("a")], "codex");
    expect(buttons()).toHaveLength(0);
  });
});
