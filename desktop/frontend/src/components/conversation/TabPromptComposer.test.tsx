// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposerValue } from "../../composerValue";
import { forwardedTo } from "../../conversation/agentsTray";
import type { PromptEdit } from "./conversationScope";

const calls = vi.hoisted(() => ({
  sent: [] as unknown[],
  atOnce: [] as boolean[],
  drafts: 0,
  recorded: [] as unknown[],
  queued: [] as { kind: string; text: string }[],
  delivers: true,
  uploadFails: false,
}));
const system = vi.hoisted(() => ({ isMac: true }));

vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  get isMac() {
    return system.isMac;
  },
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useAgentModelSwitch", () => ({
  heldBySwitch: () => false,
  useAgentModelSwitch: () => ({ applying: false, refresh: () => ({ model: "", effort: "" }), apply: () => {} }),
}));
vi.mock("../../store/terminalTargets", () => ({
  provideDeliverToPane: () => {},
  sendToTerminal: (_project: string, _terminal: string, input: unknown, now = false) => {
    calls.sent.push(input);
    calls.atOnce.push(now);
    return calls.delivers;
  },
}));
vi.mock("../../composerPayload", () => ({
  buildTerminalPayload: async (_id: string, text: string) => {
    if (calls.uploadFails) throw new Error("scp: Connection closed");
    return text;
  },
  toastUploadFailed: () => null,
}));
vi.mock("../../store/messageHistory", () => ({
  recordMessage: (entry: unknown) => calls.recorded.push(entry),
  saveDraft: async () => {
    calls.drafts++;
    return { id: "d1", before: null };
  },
}));
vi.mock("../../store/sendLater", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../store/sendLater")>()),
  schedulePrompt: async (prompt: { kind: string; text: string }) => {
    calls.queued.push(prompt);
    return { id: "q1", ...prompt };
  },
}));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../ComposerModelButton", () => ({ ComposerModelButton: () => null }));
vi.mock("../SendSplitButton", () => ({
  SendSplitButton: (props: { sendWhenDone?: { run: () => void } }) =>
    props.sendWhenDone && (
      <button type="button" aria-label="Send when done" onClick={props.sendWhenDone.run} />
    ),
}));
vi.mock("../InputComposer", () => ({
  InputComposer: (props: { defaultValue: ComposerValue; onSubmit: () => void; footer: ReactNode }) => (
    <>
      <button type="button" onClick={props.onSubmit}>
        {props.defaultValue.text}
      </button>
      <div contentEditable suppressContentEditableWarning />
      {props.footer}
    </>
  ),
}));

import { TabPromptComposer, type PromptComposerTab } from "./TabPromptComposer";

let container: HTMLDivElement;
let root: Root;
let away: boolean;
const onDone = vi.fn();

const tab: PromptComposerTab = {
  terminalId: "term",
  historyKey: "tab",
  projectName: "app",
  cwd: "/app",
  label: () => "Claude",
  session: () => ({ provider: "claude", sessionId: "s" }),
  agentAway: () => away,
};

function open(text: string, before?: PromptEdit["before"]) {
  const edit: PromptEdit = { seed: { text, images: [], pending: false }, fresh: true, onChange: () => {}, onDone, before };
  act(() => root.render(<TabPromptComposer edit={edit} tab={tab} />));
}

async function sendPrompt(text: string, before?: PromptEdit["before"]) {
  open(text, before);
  await act(async () => container.querySelector("button")!.click());
}

const whenDone = () => container.querySelector<HTMLButtonElement>('[aria-label="Send when done"]');
const press = (mods: KeyboardEventInit) =>
  act(async () => {
    const keys = { key: "Enter", bubbles: true, cancelable: true, ...mods };
    container.querySelector("[contenteditable]")!.dispatchEvent(new KeyboardEvent("keydown", keys));
  });
const pressWhenDone = () => press({ altKey: true, shiftKey: true });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  system.isMac = true;
  calls.sent = [];
  calls.atOnce = [];
  calls.drafts = 0;
  calls.recorded = [];
  calls.queued = [];
  calls.delivers = true;
  calls.uploadFails = false;
  away = false;
  onDone.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("TabPromptComposer", () => {
  it("sends the edited prompt to the tab, into a turn as the input's Send does, and keeps it in its history", async () => {
    await sendPrompt("make the icon 14 px");
    expect(calls.sent).toEqual(["make the icon 14 px"]);
    expect(calls.recorded).toEqual([expect.objectContaining({ text: "make the icon 14 px", terminalId: "tab" })]);
    expect(calls.queued).toEqual([]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("passes an edited message on again, and keeps what was written in the history", async () => {
    await sendPrompt(forwardedTo("reviewer", "check the footer"));
    expect(calls.sent).toEqual([forwardedTo("reviewer", "check the footer")]);
    expect(calls.recorded).toEqual([expect.objectContaining({ text: "check the footer" })]);
  });

  it("stays open when the prompt couldn't go", async () => {
    calls.delivers = false;
    await sendPrompt("make the icon 14 px");
    expect(calls.recorded).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("stays open and sends nothing when an image couldn't be uploaded", async () => {
    calls.uploadFails = true;
    await sendPrompt("make the icon 14 px");
    expect(calls.sent).toEqual([]);
    expect(calls.recorded).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("keeps the prompt out of a shell its agent left, and stays open", async () => {
    away = true;
    await sendPrompt("make the icon 14 px");
    expect(calls.sent).toEqual([]);
    expect(calls.recorded).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("goes back to before the prompt it replaces, then sends", async () => {
    const before = vi.fn(async () => {
      expect(calls.sent).toEqual([]);
      return true;
    });
    await sendPrompt("make the icon 14 px", before);
    expect(before).toHaveBeenCalledOnce();
    expect(calls.sent).toEqual(["make the icon 14 px"]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("stays open and unsent when it couldn't go back", async () => {
    await sendPrompt("make the icon 14 px", async () => false);
    expect(calls.sent).toEqual([]);
    expect(calls.recorded).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("doesn't queue one that takes a sent prompt's place, from the menu or its shortcut", async () => {
    const before = vi.fn(async () => true);
    open("make the icon 14 px", before);
    expect(whenDone()).toBeNull();
    await pressWhenDone();
    expect(calls.queued).toEqual([]);
    expect(calls.sent).toEqual([]);
    expect(before).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it.each([
    ["the menu", () => act(async () => whenDone()!.click())],
    ["its shortcut", pressWhenDone],
  ])("queues one that goes in as a new prompt, from %s", async (_from, queue) => {
    open("make the icon 14 px");
    await queue();
    expect(calls.queued.map((prompt) => prompt.text)).toEqual(["make the icon 14 px"]);
    expect(calls.sent).toEqual([]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("sends for Claude to read right away on ⌃↵ on macOS", async () => {
    open("make the icon 14 px");
    await press({ ctrlKey: true });
    expect(calls.sent).toEqual(["make the icon 14 px"]);
    expect(calls.atOnce).toEqual([true]);
    expect(calls.drafts).toBe(0);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it.each([
    ["⌘↵ on macOS", true, { metaKey: true }],
    ["Ctrl+Enter elsewhere", false, { ctrlKey: true }],
  ])("keeps a draft on %s", async (_keys, isMac, mods) => {
    system.isMac = isMac;
    open("make the icon 14 px");
    await press(mods);
    expect(calls.sent).toEqual([]);
    expect(calls.drafts).toBe(1);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("sends nothing blank", async () => {
    await sendPrompt("   ");
    expect(calls.sent).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });
});
