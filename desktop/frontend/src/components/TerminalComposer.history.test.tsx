// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HistoryPick } from "./TerminalHistoryPopover";

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  record: vi.fn(),
  history: { send: (() => {}) as (...args: Parameters<HistoryPick>) => unknown },
}));
vi.mock("../../bridge/runtime", () => ({
  BrowserOpenURL: () => {},
  EventsEmit: () => {},
  EventsOn: () => () => {},
  OnFileDrop: () => {},
  OnFileDropOff: () => {},
}));
vi.mock("../../bridge/commands", async (importOriginal) => {
  const names = Object.keys(await importOriginal<Record<string, unknown>>());
  return { ...Object.fromEntries(names.map((name) => [name, async () => null])), SendLaterAdd: mocks.add };
});
vi.mock("../store/messageHistory", async (original) => ({ ...(await original<object>()), recordMessage: mocks.record }));
vi.mock("./TerminalHistoryButton", () => ({
  TerminalHistoryButton: ({ onSend }: { onSend: HistoryPick }) => {
    mocks.history.send = onSend;
    return null;
  },
}));

import { registerChatCommands, type ChatCommandResult } from "../conversation/chatCommands";
import { noteSentPrompt } from "../hooks/useAgentStop";
import { setOpenAgent } from "../store/agentTray";
import { mountComposer, TERMINAL } from "./mountComposer";

const FORWARDED = 'Pass this message on to the "reviewer" agent with SendMessage, word for word:\n\nAlso check the footer';
const SESSION = { provider: "claude" as const, sessionId: "s1" };

let box: Awaited<ReturnType<typeof mountComposer>>;
let leave = () => {};
const focusTerminal = vi.fn();
const mount = (text = "") =>
  mountComposer({ launchCmd: "claude", session: SESSION, inChat: true, onFocusTerminal: focusTerminal }, { text }).then((mounted) => (box = mounted));
const sendAgain = (text: string) => act(async () => mocks.history.send(text, {}));
const recorded = () => mocks.record.mock.calls.map(([entry]) => entry.text);

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  box.unmount();
  leave();
  leave = () => {};
});

describe("a message for an agent at work", () => {
  beforeEach(() => {
    setOpenAgent(TERMINAL, { id: "a1", name: "reviewer", working: true });
    leave = () => setOpenAgent(TERMINAL, null);
  });

  it("is kept as it was written, and passed on the same when sent again", async () => {
    await mount("Also check the footer");
    await box.press("Enter");
    expect(box.sent).toEqual([FORWARDED]);
    expect(recorded()).toEqual(["Also check the footer"]);

    document.getSelection()?.collapse(box.editor(), 0);
    await box.press("ArrowUp");
    expect(box.prompt().text).toBe("Also check the footer");
    await box.press("Enter");
    expect(box.sent).toEqual([FORWARDED, FORWARDED]);
  });

  it("is passed on from the history too", async () => {
    await mount();
    await sendAgain("Also check the footer");
    expect(box.sent).toEqual([FORWARDED]);
    expect(recorded()).toEqual(["Also check the footer"]);
  });

  it("is asked for once when a queued one comes back to be changed", async () => {
    await mount(FORWARDED);
    await box.press("Enter", { altKey: true, shiftKey: true });
    expect(mocks.add.mock.calls.map(([prompt]) => prompt.text)).toEqual([FORWARDED]);
  });
});

describe("a sent prompt edited in its place", () => {
  it("is what ↑ brings back first", async () => {
    await mount("turn 2");
    await box.press("Enter");
    act(() => noteSentPrompt(TERMINAL, { text: "turn 5", images: {} }));
    document.getSelection()?.collapse(box.editor(), 0);
    await box.press("ArrowUp");
    expect(box.prompt().text).toBe("turn 5");
    document.getSelection()?.collapse(box.editor(), 0);
    await box.press("ArrowUp");
    expect(box.prompt().text).toBe("turn 2");
  });

  it("comes back as it was written, when an agent at work was to get it", async () => {
    await mount();
    act(() => noteSentPrompt(TERMINAL, { text: FORWARDED, images: {} }));
    await box.press("ArrowUp");
    expect(box.prompt().text).toBe("Also check the footer");
  });
});

describe("a command the chat answers, sent again from the history", () => {
  const answer = (result: ChatCommandResult) => {
    const run = vi.fn(() => result);
    leave = registerChatCommands(TERMINAL, run);
    return run;
  };

  it("is answered in the chat, and the keyboard stays in the prompt box", async () => {
    const run = answer("done");
    await mount();
    await sendAgain("/status");
    expect(run).toHaveBeenCalledWith("status");
    expect(box.sent).toEqual([]);
    expect(recorded()).toEqual(["/status"]);
    expect(focusTerminal).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(box.editor());
  });

  it("goes nowhere while the chat can't answer it", async () => {
    answer("kept");
    await mount();
    await sendAgain("/rewind");
    expect(box.sent).toEqual([]);
    expect(recorded()).toEqual([]);
  });
});
