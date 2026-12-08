// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setComposerWriting } from "../../store/composerWriting";
import { ConversationAnswer } from "./ConversationAnswer";
import { ConversationScopeContext, type ConversationScope, type ConversationState } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn(), EventsOn: () => () => {} }));

const edit = vi.fn();
const scope = {
  scroller: { current: null },
  isFile: async () => false,
  resolve: (path: string) => path,
  origin: () => ({}),
  edit,
  terminalId: "term",
  session: { provider: "claude", sessionId: "s" },
} as unknown as ConversationScope;

const REPLY =
  "Done.\n\n**Next steps**\n\n- Add the `next_attempt_at` migration\n- Write the dead-letter table: support needs it\n- Backfill\n- Delete the old worker";

let host: HTMLDivElement;
let root: Root;

const show = (state: Partial<ConversationState>, text = REPLY) =>
  act(async () => {
    const value: ConversationState = { live: false, revealed: false, stopped: new Map(), ...state };
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateProvider value={value}>
          <ConversationAnswer id="a" text={text} reply latest />
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    );
  });

const group = () => host.querySelector<HTMLElement>('[aria-label="Suggested next steps"]');
const buttons = () => [...(group()?.querySelectorAll("button") ?? [])];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  edit.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  setComposerWriting("term", false);
});

describe("the next steps under the newest reply", () => {
  it("are the first three it ends on, in few words, each put whole in the composer", async () => {
    await show({ nextSteps: "a" });
    expect(buttons().map((b) => b.textContent)).toEqual([
      "Add the next_attempt_at migration",
      "Write the dead-letter table",
      "Backfill",
    ]);
    act(() => buttons()[1].click());
    expect(edit).toHaveBeenCalledWith("Write the dead-letter table: support needs it");
  });

  it("show only while the conversation offers them, and only for a reply that has some", async () => {
    await show({ nextSteps: "other" });
    expect(group()).toBeNull();
    await show({ nextSteps: "a" });
    expect(buttons()).toHaveLength(3);
    await show({ nextSteps: undefined });
    expect(group()).toBeNull();
    await show({ nextSteps: "a" }, "Changed:\n\n- auth.ts\n- session.ts");
    expect(group()).toBeNull();
  });

  it("make way for what the reader writes, keeping their room", async () => {
    await show({ nextSteps: "a" });
    act(() => setComposerWriting("term", true));
    expect(group()!.className).toContain("invisible");
    act(() => setComposerWriting("term", false));
    expect(group()!.className).not.toContain("invisible");
  });
});
