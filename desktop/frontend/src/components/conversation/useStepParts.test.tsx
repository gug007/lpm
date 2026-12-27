// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationDetail, ToolItem } from "../../conversation/types";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";
import { useStepParts, type PartRest } from "./useStepParts";

const details = vi.hoisted(() => ({ answer: [] as ((detail: ConversationDetail) => void)[] }));

vi.mock("../../../bridge/commands", () => ({
  AgentConversationDetail: () => new Promise((resolve) => details.answer.push(resolve)),
}));

const scope = { projectName: "app", session: { provider: "claude", sessionId: "parts" } } as ConversationScope;
let shown: string | null;
let rest: PartRest;
let root: Root;

function Probe({ item }: { item: ToolItem }) {
  const { parts, rest: restOf } = useStepParts(item);
  rest = restOf(0);
  shown = parts ? parts.map((part) => part.text).join("|") : null;
  return null;
}

const draw = (item: ToolItem) =>
  act(async () =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <Probe item={item} />
      </ConversationScopeContext.Provider>,
    ),
  );

const answer = (text: string, item: string) =>
  act(async () => {
    details.answer.shift()?.({ ok: true, item, parts: [{ style: "code", text }] });
    await Promise.resolve();
  });

const call = (id: string, state: ToolItem["state"]): ToolItem => ({ id, kind: "tool", what: "run", verb: "Ran", state });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  details.answer = [];
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

describe("useStepParts", () => {
  it("keeps what a step showed until what it has once it ends is read", async () => {
    await draw(call("c1", "running"));
    expect(shown).toBeNull();
    await answer("npm test", "c1");
    expect(shown).toBe("npm test");
    await draw(call("c1", "done"));
    expect(shown).toBe("npm test");
    await answer("npm test|23 passed", "c1");
    expect(shown).toBe("npm test|23 passed");
  });

  it("reads the whole of a cut step only when asked, and keeps it", async () => {
    await draw(call("c4", "done"));
    await answer("…tail", "c4");
    let copied = "";
    await act(async () => void rest.read().then((text) => (copied = text)));
    await answer("all of the tail", "c4");
    expect([copied, shown]).toEqual(["all of the tail", "…tail"]);
    await act(async () => void rest.show());
    await answer("all of the tail", "c4");
    expect(shown).toBe("all of the tail");
    await draw(call("c5", "done"));
    await draw(call("c4", "done"));
    expect(shown).toBe("all of the tail");
  });

  it("shows nothing of one step under another", async () => {
    await draw(call("c2", "done"));
    await answer("ls", "c2");
    await draw(call("c3", "done"));
    expect(shown).toBeNull();
  });
});
