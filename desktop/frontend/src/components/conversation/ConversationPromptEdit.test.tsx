// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { ComposerValue } from "../../composerValue";
import type { PromptItem } from "../../conversation/types";
import { ConversationPrompt } from "./ConversationPrompt";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
  type PromptEdit,
} from "./conversationScope";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const commands = vi.hoisted(() => ({
  AgentConversationDetail: vi.fn(),
  AgentConversationImage: vi.fn(),
  SaveClipboardImage: vi.fn(async (b64: string) => `/tmp/${b64}.png`),
}));
vi.mock("../../../bridge/commands", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../bridge/commands")>()),
  ...commands,
}));
const toastError = vi.hoisted(() => vi.fn());
vi.mock("../../notifications/toast", () => ({ toast: { error: toastError } }));

const item: PromptItem = { id: "p1", kind: "prompt", text: "make the icon smaller", at: Date.UTC(2026, 11, 3, 20, 49) };

let container: HTMLDivElement;
let root: Root;
let opened: PromptEdit[];
let scope: ConversationScope;
let kept: KeptFolds;

// Stands in for the tab's composer: a field holding what it was opened with.
function composer(edit: PromptEdit) {
  opened.push(edit);
  return (
    <div contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit prompt">
      {edit.seed.text}
    </div>
  );
}

function draw(prompt = item, resend?: ConversationState["resend"]) {
  const state = createStore<ConversationState>(() => ({ live: false, revealed: false, stopped: new Map(), resend }));
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateContext.Provider value={state}>
          <ConversationKeptContext.Provider value={kept}>
            <ConversationPrompt item={prompt} />
          </ConversationKeptContext.Provider>
        </ConversationStateContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const field = () => container.querySelector<HTMLElement>('[aria-label="Edit prompt"]');
const button = (label: string) =>
  Array.from(container.querySelectorAll("button")).find(
    (b) => b.getAttribute("aria-label") === label || b.textContent === label,
  )!;
const click = (el: HTMLElement) => act(() => el.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  opened = [];
  kept = new KeptFolds();
  commands.AgentConversationImage.mockImplementation(async (_p: string, _a: string, _s: string, id: string, index: number) => ({
    mime: "image/png",
    data: `${id}-${index}`,
  }));
  toastError.mockClear();
  scope = {
    projectName: "app",
    session: { provider: "claude", sessionId: "s1" },
    scroller: { current: null },
    drafts: new Map<string, ComposerValue>(),
    composer,
    edit: vi.fn(),
  } as unknown as ConversationScope;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("ConversationPrompt editing", () => {
  it("opens the composer where the bubble was, holding the prompt", () => {
    draw();
    click(button("Edit and resend"));
    expect(field()?.textContent).toBe("make the icon smaller");
    expect(opened.at(-1)?.fresh).toBe(true);
    expect(container.textContent).toContain("Editing your");
    expect(container.textContent).toContain("esc to cancel");
    expect(scope.edit).not.toHaveBeenCalled();
  });

  it("sends the edit as a new prompt where the agent can't rewind", () => {
    draw();
    click(button("Edit and resend"));
    expect(opened.at(-1)?.before).toBeUndefined();
    expect(container.textContent).not.toContain("rewinds");
  });

  it("rewinds to before the prompt it takes the place of, where the agent can", async () => {
    const resend = vi.fn(async () => true);
    draw(item, resend);
    click(button("Edit and resend"));
    expect(container.textContent).toContain("prompt · sending rewinds to here · esc to cancel");
    expect(await opened.at(-1)?.before?.()).toBe(true);
    expect(resend).toHaveBeenCalledWith(item);
  });

  describe("a prompt the list holds only the start of", () => {
    const start: PromptItem = { ...item, text: "Count the log: 10:00 sav…", cut: true };

    it("opens with all it says", async () => {
      commands.AgentConversationDetail.mockResolvedValue({ ok: true, item: "p1", parts: [{ style: "markdown", text: "Count the log: 10:00 saved, 10:01 the end" }] });
      draw({ ...start, id: "long" });
      expect(field()).toBeNull();
      click(button("Edit and resend"));
      await act(async () => {});
      expect(opened.at(-1)?.seed.text).toBe("Count the log: 10:00 saved, 10:01 the end");
    });

    it("stays a bubble when the rest can't be read, and says so", async () => {
      commands.AgentConversationDetail.mockRejectedValue(new Error("offline"));
      draw({ ...start, id: "lost" });
      click(button("Edit and resend"));
      await act(async () => {});
      expect(field()).toBeNull();
      expect(toastError).toHaveBeenCalledWith("Couldn't read the whole prompt", expect.anything());
    });
  });

  it("puts the bubble back on Esc or Cancel", () => {
    draw();
    click(button("Edit and resend"));
    act(() => {
      field()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(field()).toBeNull();
    expect(container.textContent).toContain("make the icon smaller");

    click(button("Edit and resend"));
    click(button("Cancel"));
    expect(field()).toBeNull();
  });

  it("keeps what was typed when the row is drawn again, and forgets it once done", () => {
    draw();
    click(button("Edit and resend"));
    act(() => opened.at(-1)!.onChange({ text: "make the icon 14 px", images: [], pending: false }));
    act(() => root.unmount());
    root = createRoot(container);
    draw();
    expect(field()?.textContent).toBe("make the icon 14 px");
    expect(opened.at(-1)?.fresh).toBe(false);

    act(() => opened.at(-1)!.onDone());
    expect(field()).toBeNull();
    expect(scope.drafts.size).toBe(0);
  });

  it("opens with the prompt's pictures as chips ahead of its words, to keep or remove", async () => {
    draw({ ...item, id: "p2", images: 2 });
    await act(async () => click(button("Edit and resend")));
    expect(opened.at(-1)?.seed).toEqual({
      text: "[Image #1] [Image #2] make the icon smaller",
      images: [
        { token: 1, path: "/tmp/p2-0.png" },
        { token: 2, path: "/tmp/p2-1.png" },
      ],
      pending: false,
    });
    expect(container.querySelectorAll('button[aria-label^="Image "]')).toHaveLength(0);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("leaves out a picture it can't read, and says so", async () => {
    commands.AgentConversationImage.mockImplementation(async (_p: string, _a: string, _s: string, id: string, index: number) => {
      if (index === 0) throw new Error("Too large to show here.");
      return { mime: "image/jpeg", data: `${id}-${index}` };
    });
    draw({ ...item, id: "p3", images: 2 });
    await act(async () => click(button("Edit and resend")));
    expect(opened.at(-1)?.seed.images).toEqual([{ token: 1, path: "/tmp/p3-1.png" }]);
    expect(commands.SaveClipboardImage).toHaveBeenLastCalledWith("p3-1", "image/jpeg");
    expect(toastError).toHaveBeenCalledWith("Couldn't add the image");
  });
});
