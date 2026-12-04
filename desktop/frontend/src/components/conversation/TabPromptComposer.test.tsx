// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposerValue } from "../../composerValue";
import type { PromptEdit } from "./conversationScope";

const calls = vi.hoisted(() => ({
  sent: [] as unknown[],
  recorded: [] as unknown[],
  queued: [] as { kind: string; text: string }[],
  delivers: true,
  sender: true,
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../hooks/useAgentModelSwitch", () => ({
  heldBySwitch: () => false,
  useAgentModelSwitch: () => ({ applying: false, refresh: () => ({ model: "", effort: "" }), apply: () => {} }),
}));
vi.mock("../../store/terminalTargets", () => ({
  sendToTerminal: (_project: string, _terminal: string, input: unknown) => {
    calls.sent.push(input);
    return calls.delivers;
  },
}));
vi.mock("../../composerPayload", () => ({ buildTerminalPayload: async (_id: string, text: string) => text }));
vi.mock("../../store/messageHistory", () => ({
  recordMessage: (entry: unknown) => calls.recorded.push(entry),
  saveDraft: async () => "d1",
}));
vi.mock("../../store/sendLater", () => ({
  useSendLater: (pick: (s: { sender: boolean }) => boolean) => pick({ sender: calls.sender }),
  schedulePrompt: async (prompt: { kind: string; text: string }) => {
    calls.queued.push(prompt);
    return { id: "q1", ...prompt };
  },
}));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../ComposerModelButton", () => ({ ComposerModelButton: () => null }));
vi.mock("../SendSplitButton", () => ({ SendSplitButton: () => null }));
vi.mock("../InputComposer", () => ({
  InputComposer: (props: { defaultValue: ComposerValue; onSubmit: () => void }) => (
    <button type="button" onClick={props.onSubmit}>
      {props.defaultValue.text}
    </button>
  ),
}));

import { TabPromptComposer, type PromptComposerTab } from "./TabPromptComposer";

let container: HTMLDivElement;
let root: Root;
let working: boolean;
let away: boolean;
const onDone = vi.fn();

const tab: PromptComposerTab = {
  terminalId: "term",
  historyKey: "tab",
  projectName: "app",
  cwd: "/app",
  label: () => "Claude",
  session: () => ({ provider: "claude", sessionId: "s" }),
  working: () => working,
  agentAway: () => away,
};

async function sendPrompt(text: string) {
  const edit: PromptEdit = { seed: { text, images: [], pending: false }, fresh: true, onChange: () => {}, onDone };
  act(() => root.render(<TabPromptComposer edit={edit} tab={tab} />));
  await act(async () => container.querySelector("button")!.click());
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  calls.sent = [];
  calls.recorded = [];
  calls.queued = [];
  calls.delivers = true;
  calls.sender = true;
  working = false;
  away = false;
  onDone.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("TabPromptComposer", () => {
  it("sends the edited prompt to the tab and keeps it in its history", async () => {
    await sendPrompt("make the icon 14 px");
    expect(calls.sent).toEqual(["make the icon 14 px"]);
    expect(calls.recorded).toEqual([expect.objectContaining({ text: "make the icon 14 px", terminalId: "tab" })]);
    expect(calls.queued).toEqual([]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("waits in the tray while the agent works, as the input's Send does", async () => {
    working = true;
    await sendPrompt("make the icon 14 px");
    expect(calls.sent).toEqual([]);
    expect(calls.queued).toEqual([expect.objectContaining({ kind: "done", text: "make the icon 14 px" })]);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("stays open when the prompt couldn't go", async () => {
    calls.delivers = false;
    await sendPrompt("make the icon 14 px");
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

  it("sends nothing blank", async () => {
    await sendPrompt("   ");
    expect(calls.sent).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });
});
