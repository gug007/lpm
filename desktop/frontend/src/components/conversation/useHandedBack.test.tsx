// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "../../conversation/types";

const rewound = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../../../bridge/commands", () => ({ AgentConversationRewound: rewound }));
vi.mock("../../conversation/agentScreen", () => ({ screenRows: () => [], heldInput: () => null, sleep: () => Promise.resolve(), until: () => null }));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: vi.fn() }));

const { noteHandedBack } = await import("../../conversation/takeBack");
const { useHandedBack } = await import("./useHandedBack");

const session = { provider: "claude" as const, sessionId: "s1" };
const prompt = (id: string, text: string): ConversationItem => ({ id, kind: "prompt", text });
const reply = (id: string): ConversationItem => ({ id, kind: "text", text: "Done." }) as ConversationItem;
const earlier = [prompt("p1", "hello"), reply("r1")];

let root: Root;

function Harness({ items }: { items: ConversationItem[] }) {
  useHandedBack("t1", items, "app", session);
  return null;
}

const draw = (items: ConversationItem[]) => act(() => root.render(<Harness items={items} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
});

afterEach(() => {
  act(() => root.unmount());
  rewound.mockClear();
});

describe("useHandedBack", () => {
  it("takes the prompt Claude handed back out of the chat", () => {
    draw([...earlier, prompt("p2", "what is this")]);
    act(() => noteHandedBack("t1", "[Image #1] what is this"));
    expect(rewound).toHaveBeenCalledWith("app", "claude", "s1", "p2");
  });

  it("waits for the prompt to reach the chat", () => {
    draw(earlier);
    act(() => noteHandedBack("t1", "fix the typo"));
    expect(rewound).not.toHaveBeenCalled();
    draw([...earlier, prompt("p2", "fix the typo")]);
    expect(rewound).toHaveBeenCalledWith("app", "claude", "s1", "p2");
  });

  it("leaves an answered prompt, another one and one sent again since alone", () => {
    draw([...earlier, prompt("p2", "fix the typo"), reply("r2")]);
    act(() => noteHandedBack("t1", "fix the typo"));
    draw([...earlier, prompt("p2", "fix the typo"), reply("r2"), prompt("p3", "something else")]);
    act(() => noteHandedBack("t1", null));
    draw([...earlier, prompt("p2", "fix the typo"), reply("r2"), prompt("p3", "something else"), prompt("p4", "fix the typo")]);
    act(() => noteHandedBack("t2", "fix the typo"));
    expect(rewound).not.toHaveBeenCalled();
  });
});
