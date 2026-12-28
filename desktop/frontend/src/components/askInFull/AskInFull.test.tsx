// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";

const screen = vi.hoisted(() => ({
  dialog: null as unknown,
  answer: vi.fn(async () => "sent" as const),
  write: vi.fn(async () => "sent" as const),
  act: vi.fn(async () => "sent" as const),
  poll: vi.fn(async () => ({ ok: true, reset: true, items: [] as unknown[] })),
  view: vi.fn(),
}));
vi.mock("../../agentDialogScreen", () => ({
  settledAgentDialog: async (_terminalId: string, shown: AgentDialog) => shown,
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  writeAgentDialog: screen.write,
  actOnAgentDialog: screen.act,
}));
vi.mock("../../../bridge/commands", () => ({
  AgentConversationPoll: screen.poll,
  AgentConversationClose: vi.fn(async () => {}),
  AgentConversationDetail: vi.fn(async () => ({
    ok: true,
    parts: [{ label: "Command", text: "make train EPOCHS=3", style: "code" }],
  })),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("../../conversation/agentTabView", async (original) => ({
  ...(await original<typeof import("../../conversation/agentTabView")>()),
  setAgentTabView: screen.view,
}));

import { AgentConversationClose as close, AgentConversationDetail as detail } from "../../../bridge/commands";
import { keepAskDraft } from "../../askDrafts";
import { prefixName } from "../../peer/markers";
import { useTerminalTargets } from "../../store/terminalTargets";
import { SidebarAgentAskCard } from "../SidebarAgentAskCard";

const option = (key: string, label: string, over: Partial<AgentDialogOption> = {}): AgentDialogOption => ({
  key,
  label,
  description: "",
  selected: key === "1",
  typed: false,
  ...over,
});
const ASK: AgentDialog = {
  question: "What should happen to old invoices?",
  details: [],
  options: [
    option("1", "Soft delete", { description: "Hides them, and support can bring them back." }),
    option("2", "Purge after 30 days"),
    option("3", "Type something.", { typed: true, input: true, text: "" }),
    option("4", "Chat about this", { typed: true, chat: true }),
  ],
};

let container: HTMLElement;
let root: Root;
const onOpen = vi.fn();
const onPick = vi.fn();
const onWrite = vi.fn();

async function show(dialog: AgentDialog = ASK, projectName = "web") {
  screen.dialog = dialog;
  await act(async () =>
    root.render(
      <aside>
        <SidebarAgentAskCard
          projectName={projectName}
          agent={{ key: "claude_code_a", terminalId: "%7", title: "Clean up", since: null }}
          dialog={dialog}
          lead=""
          waiting={false}
          stuck={false}
          onPick={onPick}
          onWrite={onWrite}
          onOpen={onOpen}
        />
      </aside>,
    ),
  );
}

const icon = () => container.querySelector<HTMLButtonElement>('[aria-label="Open the question in full"]')!;
const panel = () => document.querySelector<HTMLElement>("body > .menu-pop");
const card = () => panel()?.querySelector<HTMLElement>("section") ?? null;
const inPanel = (text: string) =>
  [...(panel()?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent?.includes(text) || b.getAttribute("aria-label") === text,
  )!;
const click = (el: HTMLElement) => act(async () => el.click());
const press = (el: Element, key: string) =>
  act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const mouseDown = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));

const point = (type: "pointerover" | "pointerout") =>
  act(async () => void icon().dispatchEvent(new PointerEvent(type, { bubbles: true, relatedTarget: document.body })));

async function open() {
  await click(icon());
  await vi.waitFor(() => expect(panel()).not.toBeNull());
}

// Loaded when first opened, which here takes longer than a test waits.
beforeAll(async () => void (await import("./AskInFull")), 30_000);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useTerminalTargets.setState({
    byProject: {
      web: [{ id: "%7", label: "Clean up", emoji: "", historyKey: "h", chat: { provider: "claude", sessionId: "s" } }],
    },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  keepAskDraft(`%7\0${ASK.question}\u00003`, "");
});

describe("AskInFull", () => {
  it("opens the question as the chat shows it, and the icon closes it again", async () => {
    await show();
    expect(icon().getAttribute("aria-expanded")).toBe("false");
    await open();
    expect(icon().getAttribute("aria-expanded")).toBe("true");
    expect(card()!.getAttribute("aria-label")).toBe("Claude's question");
    expect(card()!.textContent).toContain("Claude is asking");
    expect(card()!.textContent).toContain("Something else");
    expect(card()!.textContent).not.toContain("Answer in terminal");
    expect(document.activeElement).toBe(card());
    await click(icon());
    expect(panel()).toBeNull();
  });

  it("answers from there and closes", async () => {
    await show();
    await open();
    await click(inPanel("Purge after 30 days"));
    expect(screen.answer).toHaveBeenCalledWith("%7", ASK, ASK.options[1]);
    expect(panel()).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("stays open while a form moves on to its next question", async () => {
    const tabs = [
      { label: "Layout", done: false, current: true },
      { label: "Submit", done: false, current: false },
    ];
    await show({ ...ASK, tabs });
    await open();
    await click(inPanel("Soft delete"));
    expect(screen.answer).toHaveBeenCalledOnce();
    expect(panel()).not.toBeNull();
    expect(card()!.textContent).toContain("close");
    expect(card()!.textContent).not.toContain("cancel");
  });

  it("writes an answer in the card, going on from what the sidebar's field holds", async () => {
    keepAskDraft(`%7\0${ASK.question}\u00003`, "Move them");
    await show();
    await open();
    const field = panel()!.querySelector("input")!;
    expect(field.value).toBe("Move them");
    expect(document.activeElement).toBe(field);
    await press(field, "Enter");
    expect(screen.write).toHaveBeenCalledWith("%7", ASK, ASK.options[2], "Move them", false);
    expect(panel()).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("closes on Esc without cancelling the question, but not on one typed elsewhere", async () => {
    const terminal = document.createElement("textarea");
    document.body.appendChild(terminal);
    await show();
    await open();
    await press(terminal, "Escape");
    expect(panel()).not.toBeNull();
    await press(card()!, "Escape");
    expect(panel()).toBeNull();
    expect(screen.act).not.toHaveBeenCalled();
  });

  it("closes on a click elsewhere, not on its own card, and hands the keyboard back", async () => {
    const box = document.createElement("textarea");
    document.body.appendChild(box);
    box.focus();
    await show();
    await open();
    await mouseDown(container.querySelector('[role="group"]')!);
    expect(panel()).not.toBeNull();
    await mouseDown(document.body);
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(box);
  });

  it("goes on to the agent's chat, also for “Chat about this”", async () => {
    await show();
    await open();
    await click(inPanel("Open chat"));
    expect(screen.view).toHaveBeenCalledWith("conversation");
    expect(onOpen).toHaveBeenCalledOnce();
    expect(panel()).toBeNull();
    await open();
    await click(inPanel("Chat about this"));
    expect(screen.answer).toHaveBeenCalledWith("%7", ASK, ASK.options[3]);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("offers the tab alone where there's no chat to read", async () => {
    useTerminalTargets.setState({ byProject: { web: [{ id: "%7", label: "", emoji: "", historyKey: "h", chat: null }] } });
    await show();
    await open();
    await click(inPanel("Open tab"));
    expect(screen.view).not.toHaveBeenCalled();
    expect(screen.poll).not.toHaveBeenCalled();
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("shows the command waiting on a yes, read from the conversation", async () => {
    const step = { id: "c", kind: "tool", state: "running", verb: "Running", what: "run", command: "make train EPOCHS=3", subject: "make train" };
    screen.poll.mockResolvedValueOnce({ ok: true, reset: true, items: [{ id: "p", kind: "prompt", text: "Train" }, step] });
    await show({
      question: "Do you want to proceed?",
      details: ["Bash command", "make train EPOCHS=3"],
      options: [option("1", "Yes"), option("2", "No")],
    });
    await open();
    await vi.waitFor(() => expect(card()!.textContent).toContain("Claude wants to run a command"));
  });

  describe("of a command its conversation has", () => {
    const step = { id: "d", kind: "tool", state: "running", verb: "Running", what: "run", command: "make deploy", subject: "make deploy" };
    const frame = { ok: true, reset: true, items: [{ id: "p", kind: "prompt", text: "Deploy" }, step] };
    const RUN: AgentDialog = {
      question: "Do you want to proceed?",
      details: ["Bash command", "make deploy"],
      options: [option("1", "Yes"), option("2", "No")],
    };

    it("opens once the command is read, not with the screen's words first", async () => {
      let answer = (_frame: typeof frame) => {};
      screen.poll.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await show(RUN);
      await click(icon());
      expect(icon().getAttribute("aria-expanded")).toBe("true");
      expect(panel()).toBeNull();
      await act(async () => answer(frame));
      await vi.waitFor(() => expect(panel()).not.toBeNull());
      expect(card()!.textContent).toContain("Claude wants to run a command");
      expect(card()!.textContent).toContain("make train EPOCHS=3");
      expect(card()!.textContent).not.toContain("Do you want to proceed?");
      expect(document.activeElement).toBe(card());
    });

    it("reads it once as the pointer comes to the icon, and then opens at once", async () => {
      // One no test before has read.
      screen.poll.mockResolvedValueOnce({ ...frame, items: [frame.items[0], { ...step, id: "e" }] });
      await show(RUN);
      await point("pointerover");
      await vi.waitFor(() => expect(detail).toHaveBeenCalled());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 600)));
      expect(screen.poll).toHaveBeenCalledOnce();
      expect(panel()).toBeNull();
      act(() => icon().click());
      expect(card()!.textContent).toContain("Claude wants to run a command");
      expect(document.activeElement).toBe(card());
      await point("pointerout");
      expect(panel()).not.toBeNull();
    });

    it("lets go of what it read once the pointer leaves the icon", async () => {
      await show(RUN);
      await point("pointerover");
      await vi.waitFor(() => expect(screen.poll).toHaveBeenCalled());
      expect(close).not.toHaveBeenCalled();
      await point("pointerout");
      expect(close).toHaveBeenCalledOnce();
      expect(panel()).toBeNull();
    });

    it("opens with the screen's words when that takes too long", async () => {
      screen.poll.mockReturnValueOnce(new Promise(() => {}));
      await show(RUN);
      await click(icon());
      expect(panel()).toBeNull();
      await vi.waitFor(() => expect(panel()).not.toBeNull());
      expect(card()!.textContent).toContain("Do you want to proceed?");
    });
  });

  it("is placed by how tall it is at the width it's shown at", async () => {
    const height = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.style.width ? 320 : 700;
      });
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 600, 260, 100));
    await show();
    await open();
    expect(panel()!.style.top).toBe(`${window.innerHeight - 8 - 320}px`);
    height.mockRestore();
    box.mockRestore();
  });

  it("has a paired computer's agent answered on that computer", async () => {
    await show(ASK, prefixName("a1b2c3d4", "web"));
    await open();
    await press(card()!, "2");
    expect(onPick).toHaveBeenCalledWith(ASK.options[1]);
    expect(screen.answer).not.toHaveBeenCalled();
    expect(panel()).toBeNull();
    await open();
    await click(inPanel("Something else"));
    const field = panel()!.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Archive them");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(field, "Enter");
    expect(onWrite).toHaveBeenCalledWith(ASK.options[2], "Archive them");
    expect(panel()).toBeNull();
  });
});
