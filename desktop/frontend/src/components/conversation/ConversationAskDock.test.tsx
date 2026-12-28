// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import { ConversationAskDock } from "./ConversationAskDock";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, read: vi.fn() }));
vi.mock("../../agentDialogScreen", () => ({
  useAgentDialog: () => {
    screen.read();
    return screen.dialog;
  },
}));
vi.mock("../../conversation/useAgentScreenTail", () => ({ useAgentScreenTail: () => ["› Ask Claude to do anything"] }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" }, send: () => true } as unknown as ConversationScope;
const push = { question: "Should I push it?", options: ["Yes", "No"] };
const migrate: AgentDialog = {
  question: "Run the migration?",
  details: [],
  options: [{ key: "1", label: "Yes", description: "", selected: true, typed: false }],
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  screen.dialog = null;
  screen.read.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(props: Partial<ComponentProps<typeof ConversationAskDock>>) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAskDock
          terminalId="t"
          agent="Claude"
          items={[]}
          reads={false}
          late={false}
          since={null}
          question={null}
          zoom={1}
          away={false}
          onAsking={() => {}}
          onShowTerminal={() => {}}
          {...props}
        />
      </ConversationScopeContext.Provider>,
    ),
  );
}

describe("ConversationAskDock", () => {
  it("takes no room with nothing asked, or nothing to pick from", () => {
    show({});
    expect(container.innerHTML).toBe("");
    show({ question: { question: "Which port?", options: [] } });
    expect(container.innerHTML).toBe("");
  });

  it("offers a finished reply's answers without reading the terminal", () => {
    show({ question: push });
    expect(container.textContent).toContain("Push it?");
    expect(screen.read).not.toHaveBeenCalled();
  });

  it("puts the terminal's question first, and only it", () => {
    screen.dialog = migrate;
    show({ reads: true, late: true, question: push });
    expect(container.textContent).toContain("Run the migration?");
    expect(container.textContent).not.toContain("Push it?");
  });

  it("leaves the terminal alone once an answer is on its way", () => {
    show({ reads: true });
    expect(container.textContent).toContain("Claude needs you");
    show({ reads: true, late: true });
    expect(container.textContent).toBe("");
  });

  it("folds a reply's question to a line and back, also once the agent waits on it", () => {
    const labelled = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!;
    show({ question: push });
    act(() => labelled("Fold the question").click());
    expect(container.textContent).toBe("Push it?");
    show({ question: push, reads: true, since: Date.now() });
    expect(container.textContent).toContain("Push it?");
    expect(container.textContent).toContain("waiting");
    expect(container.textContent).not.toContain("Yes");
    act(() => labelled("Show Claude's question: Push it?").click());
    expect(container.textContent).toContain("Yes");
  });

  it("asks the next question unfolded", () => {
    show({ question: push });
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Fold the question"]')!.click());
    show({ question: { question: "Should I open a PR?", options: ["Yes", "No"] } });
    expect(container.textContent).toContain("Yes");
  });

  it("gives way to a helper's own chat", () => {
    show({ question: push, away: true });
    expect(container.innerHTML).toBe("");
  });

  it("shows what the agent asks over a helper's own chat", () => {
    screen.dialog = migrate;
    show({ reads: true, question: push, away: true });
    expect(container.textContent).toContain("Run the migration?");
    expect(container.textContent).not.toContain("Push it?");
  });
});
