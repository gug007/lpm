// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposerValue } from "../../composerValue";
import type { PromptItem } from "../../conversation/types";
import { ConversationPrompt } from "./ConversationPrompt";
import { ConversationScopeContext, type ConversationScope, type PromptEdit } from "./conversationScope";
import { ConversationKeptContext } from "./useKept";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

const item: PromptItem = { id: "p1", kind: "prompt", text: "make the icon smaller", at: Date.UTC(2026, 11, 3, 20, 49) };

let container: HTMLDivElement;
let root: Root;
let opened: PromptEdit[];
let scope: ConversationScope;
let kept: Map<string, boolean>;

// Stands in for the tab's composer: a field holding what it was opened with.
function composer(edit: PromptEdit) {
  opened.push(edit);
  return (
    <div contentEditable suppressContentEditableWarning role="textbox" aria-label="Edit prompt">
      {edit.seed.text}
    </div>
  );
}

function draw() {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationKeptContext.Provider value={kept}>
          <ConversationPrompt item={item} />
        </ConversationKeptContext.Provider>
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
  kept = new Map();
  scope = {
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
});
