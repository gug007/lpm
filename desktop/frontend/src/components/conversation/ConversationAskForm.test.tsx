// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  answer: vi.fn(async () => "sent" as const),
  act: vi.fn(async () => "sent" as const),
}));
vi.mock("../../agentDialogScreen", () => ({
  settledAgentDialog: async (_terminalId: string, shown: AgentDialog) => shown,
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  actOnAgentDialog: screen.act,
}));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" } } as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  screen.answer.mockClear();
  screen.act.mockClear();
  vi.mocked(focusComposer).mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(dialog: AgentDialog) {
  screen.dialog = dialog;
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const tabs = (current: number) =>
  ["Layout", "Channels", "Submit"].map((label, i) => ({ label, done: i === 2, current: i === current }));

const layout: AgentDialog = {
  question: "Where should the channel list go?",
  details: [],
  options: [
    { key: "1", label: "Left sidebar", description: "", selected: true, typed: false },
    { key: "2", label: "Tabs along the top", description: "", selected: false, typed: false, chosen: true },
  ],
  previews: true,
  tabs: tabs(0),
  preview: ["┌──────┬──────┐", "│ #web │ Hi   │"],
  note: "keep it compact",
};

const review: AgentDialog = {
  question: "Review your answers",
  details: ["Where should the channel list go? → Left sidebar"],
  options: [
    { key: "1", label: "Submit answers", description: "", selected: true, typed: false },
    { key: "2", label: "Cancel", description: "", selected: false, typed: false },
  ],
  tabs: tabs(2),
};

const card = () => container.querySelector("section")!;
const press = (key: string, target: Element = card()) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
const byLabel = (label: string) => container.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;

describe("ConversationAsk's question form", () => {
  it("shows a tab per question, the preview beside the options, the note and the keys", () => {
    show(layout);
    const shown = [...container.querySelectorAll('[role="tab"]')];
    expect(shown.map((tab) => tab.textContent)).toEqual(["Layout", "Channels", "Submit"]);
    expect(shown.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(byLabel("Preview").textContent).toBe("┌──────┬──────┐\n│ #web │ Hi   │");
    expect(container.textContent).toContain("Note · keep it compact");
    expect(byLabel("Your answer")).toBeTruthy();
    expect(container.textContent).toContain("switch question");
    expect(container.textContent).toContain("cancel");
  });

  it("moves to a tab clicked, and stays up while the form moves on", async () => {
    show(layout);
    await act(async () => (container.querySelectorAll('[role="tab"]')[1] as HTMLElement).click());
    expect(screen.act).toHaveBeenCalledWith("t", layout, { kind: "tab", to: 1 });
    await act(async () => container.querySelector<HTMLElement>('[aria-keyshortcuts="2"]')!.click());
    expect(screen.answer).toHaveBeenCalledWith("t", layout, layout.options[1]);
    expect(container.textContent).not.toBe("Sent");
  });

  it("takes the terminal's keys once focused", async () => {
    show(layout);
    await press("Tab");
    expect(screen.act).toHaveBeenLastCalledWith("t", layout, { kind: "step", by: 1 });
    await press("ArrowLeft");
    expect(screen.act).toHaveBeenLastCalledWith("t", layout, { kind: "step", by: -1 });
    await press("ArrowDown");
    expect(screen.act).toHaveBeenLastCalledWith("t", layout, { kind: "move", by: 1 });
    await press("2");
    expect(screen.answer).toHaveBeenLastCalledWith("t", layout, layout.options[1]);
    await press("Escape");
    expect(screen.act).toHaveBeenLastCalledWith("t", layout, { kind: "cancel" });
    expect(container.textContent).toBe("Sent");
    expect(focusComposer).toHaveBeenCalledWith("t");
  });

  it("writes the note with n, ↵ keeping it", async () => {
    show(layout);
    await press("n");
    const field = container.querySelector("input")!;
    expect(field.value).toBe("keep it compact");
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(field, "roomy");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Enter", field);
    expect(screen.act).toHaveBeenLastCalledWith("t", layout, { kind: "note", text: "roomy" });
    expect(container.querySelector("input")).toBeNull();
  });

  describe("with questions answered", () => {
    const WARNS = "Esc again drops your 2 answers";
    const answered: AgentDialog = {
      ...layout,
      tabs: ["Layout", "Order", "History", "Submit"].map((label, at) => ({ label, done: at !== 2, current: at === 2 })),
    };
    const click = (button: Element) =>
      act(async () => {
        button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    const labelled = (name: string) => container.querySelector(`button[aria-label="${name}"]`)!;

    beforeEach(() => show(answered));
    afterEach(() => vi.useRealTimers());

    it("asks for a second Esc before it drops them", async () => {
      await press("Escape");
      expect(screen.act).not.toHaveBeenCalled();
      expect(container.textContent).toContain(WARNS);
      expect(container.textContent).not.toContain("switch question");
      await press("Escape");
      expect(screen.act).toHaveBeenLastCalledWith("t", answered, { kind: "cancel" });
    });

    it("goes back to the keys on any other key, a click or after three seconds", async () => {
      await press("Escape");
      await press("ArrowRight");
      expect(container.textContent).not.toContain(WARNS);
      await press("Escape");
      await act(async () => void document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
      expect(container.textContent).not.toContain(WARNS);
      vi.useFakeTimers();
      await press("Escape");
      expect(container.textContent).toContain(WARNS);
      act(() => void vi.advanceTimersByTime(3000));
      expect(container.textContent).not.toContain(WARNS);
      expect(screen.act).not.toHaveBeenCalledWith("t", answered, { kind: "cancel" });
    });

    it("asks too when the hint is clicked, and a click on what it says cancels", async () => {
      await click(labelled("Cancel the questions"));
      expect(screen.act).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(container.querySelector("section"));
      await click([...container.querySelectorAll("button")].find((b) => b.textContent === WARNS)!);
      expect(screen.act).toHaveBeenLastCalledWith("t", answered, { kind: "cancel" });
    });
  });

  it("leaves the note as it was on Esc, without cancelling the form", async () => {
    show(layout);
    await press("n");
    await press("Escape", container.querySelector("input")!);
    expect(container.querySelector("input")).toBeNull();
    expect(screen.act).not.toHaveBeenCalled();
  });

  it("ends with Submit's answer, back in the message box", async () => {
    show(review);
    expect(container.textContent).toContain("Where should the channel list go? → Left sidebar");
    await press("Enter");
    expect(screen.answer).toHaveBeenCalledWith("t", review, review.options[0]);
    expect(container.textContent).toBe("Sent");
    expect(focusComposer).toHaveBeenCalledWith("t");
  });
});
