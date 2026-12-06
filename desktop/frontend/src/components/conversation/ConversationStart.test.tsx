// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import { ConversationStart } from "./ConversationStart";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null }));
vi.mock("../../agentDialogScreen", () => ({ useAgentDialog: (id: string | null) => (id ? screen.dialog : null) }));
vi.mock("./ConversationAsk", () => ({
  ConversationAsk: ({ agent, since }: { agent: string; since: number | null }) => (
    <section aria-label={`${agent}'s question`}>{String(since)}</section>
  ),
}));
vi.mock("./ConversationKeys", () => ({ ConversationKeys: () => <p>Ready when you are</p> }));

const trust: AgentDialog = {
  question: "Accessing workspace:",
  details: ["/work/shop"],
  options: [
    { key: "1", label: "No, exit", description: "", selected: true, typed: false },
    { key: "2", label: "Yes, I trust this folder", description: "", selected: false, typed: false },
  ],
  unnumbered: true,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (active = true) =>
  act(() => root.render(<ConversationStart terminalId="t" agent="claude" active={active} onShowTerminal={() => {}} />));

describe("ConversationStart", () => {
  it("shows the keys, or the question the agent asks before it starts", () => {
    screen.dialog = null;
    show();
    expect(container.textContent).toBe("Ready when you are");
    screen.dialog = trust;
    show();
    expect(container.querySelector('section[aria-label="Claude\'s question"]')?.textContent).toBe("null");
  });

  it("doesn't read the screen of a chat that isn't shown", () => {
    screen.dialog = trust;
    show(false);
    expect(container.textContent).toBe("Ready when you are");
  });
});
